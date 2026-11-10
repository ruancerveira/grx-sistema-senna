import { admin, fail, writeAudit } from './core';
import type { ProductInput } from "@/lib/validation";

export interface RawProduct {
  id: string;
  name: string;
  cost_price: number | string;
  sale_price: number | string;
  stock: number | string;
  min_stock: number | string | null;
  active: boolean;
  category: "produto" | "bebida";
  created_at: string;
}

export interface RawSale {
  id: string;
  product_id: string;
  barber_id?: string | null;
  quantity: number | string;
  unit_cost: number | string | null;
  unit_price: number | string | null;
  payment_method: string | null;
  fee_amount: number | string | null;
  net_price: number | string | null;
  sold_at: string | null;
  created_at: string | null;
}

export function mapProduct(p: RawProduct) {
  return {
    id: p.id,
    name: p.name,
    costPrice: Number(p.cost_price),
    salePrice: Number(p.sale_price),
    stock: Number(p.stock),
    minStock: Number(p.min_stock ?? 0),
    active: Boolean(p.active),
    category: p.category || "bebida",
    createdAt: p.created_at,
  };
}

export function mapSale(s: RawSale) {
  return {
    id: s.id,
    productId: s.product_id,
    barberId: s.barber_id || "senna",
    quantity: Number(s.quantity),
    unitCost: Number(s.unit_cost ?? 0),
    unitPrice: Number(s.unit_price ?? 0),
    paymentMethod: s.payment_method ?? "balcao",
    feeAmount: s.fee_amount != null ? Number(s.fee_amount) : undefined,
    netPrice: (s.net_price != null && Number(s.net_price) > 0) ? Number(s.net_price) : undefined,
    soldAt: s.sold_at || s.created_at || new Date().toISOString(),
  };
}

export async function insertProduct(actor: string, input: ProductInput): Promise<void> {
  const { error } = await admin().from("products").insert({
    name: input.name,
    cost_price: input.costPrice,
    sale_price: input.salePrice,
    stock: input.stock,
    min_stock: input.minStock,
    active: input.active,
    category: input.category,
  });
  if (error) fail(error, "Falha ao criar produto.");
  await writeAudit(actor, "criar", "produto", null, `Produto "${input.name}" cadastrado.`);
}

export async function patchProduct(actor: string, id: string, input: ProductInput): Promise<void> {
  const { error } = await admin().from("products").update({
    name: input.name,
    cost_price: input.costPrice,
    sale_price: input.salePrice,
    stock: input.stock,
    min_stock: input.minStock,
    active: input.active,
    category: input.category,
  }).eq("id", id);
  if (error) fail(error, "Falha ao atualizar produto.");
  await writeAudit(actor, "editar", "produto", id, `Produto "${input.name}" atualizado.`);
}

export async function removeProduct(actor: string, id: string): Promise<void> {
  const db = admin();
  // Se o produto possuir histórico de vendas, desativa para preservar a integridade referencial contábil (RESTRICT)
  const { data: sales } = await db.from("sales").select("id").eq("product_id", id).limit(1);
  if (sales && sales.length > 0) {
    const { error } = await db.from("products").update({ active: false }).eq("id", id);
    if (error) fail(error, "Falha ao remover produto.");
    await writeAudit(actor, "excluir", "produto", id, "Produto desativado (histórico de vendas preservado).");
    return;
  }
  const { error } = await db.from("products").delete().eq("id", id);
  if (error) fail(error, "Falha ao remover produto.");
  await writeAudit(actor, "excluir", "produto", id, "Produto removido.");
}

export async function sellProduct(
  actor: string,
  id: string,
  qty: number,
  method: string,
  barberId: string = "senna",
): Promise<{ ok: true }> {
  const db = admin();
  const { data: p, error: pErr } = await db
    .from("products")
    .select("name, sale_price, cost_price, stock")
    .eq("id", id)
    .single();

  const product = p as { name: string; sale_price: number; cost_price: number; stock: number } | null;
  if (pErr || !product) fail(pErr || new Error("Produto não encontrado."), "Produto não encontrado.");

  const currentStock = Number(product.stock);
  if (currentStock < qty) {
    fail(new Error("Estoque insuficiente"), `Estoque insuficiente: restam ${currentStock} unidade(s).`);
  }

  const resolvedBarberId = barberId || "senna";
  const { error: rpcErr } = await db.rpc("sell_product_stock", {
    p_id: id,
    p_qty: qty,
    p_cost: Number(product.cost_price),
    p_price: Number(product.sale_price),
    p_method: method || "balcao",
    p_barber_id: resolvedBarberId,
  });

  if (rpcErr) {
    console.warn("[sellProduct] RPC falhou, executando fallback direto:", rpcErr);
    const { error: stockErr } = await db
      .from("products")
      .update({ stock: currentStock - qty })
      .eq("id", id);
    if (stockErr) fail(stockErr, "Falha ao atualizar estoque do produto.");

    const { error: saleErr } = await db.from("sales").insert({
      product_id: id,
      quantity: qty,
      unit_cost: Number(product.cost_price),
      unit_price: Number(product.sale_price),
      sold_at: new Date().toISOString(),
      payment_method: method || "balcao",
      fee_amount: 0,
      net_price: Number(product.sale_price) * qty,
      barber_id: resolvedBarberId,
    });
    if (saleErr) fail(saleErr, "Falha ao registrar venda.");
  }

  const sellerName = resolvedBarberId === "barber-2" ? "Will Senna" : "Caio Miranda";
  await writeAudit(actor, "criar", "venda", id, `Venda de ${qty}x "${product.name}" (${method || "balcao"}) realizada por ${sellerName}.`);
  return { ok: true };
}

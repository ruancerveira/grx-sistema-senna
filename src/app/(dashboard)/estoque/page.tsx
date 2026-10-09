"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  GlassWater,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  ShoppingCart,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SelectField, TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { PaymentMethodModal } from "@/components/agenda/payment-method-modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { useBarberStore } from "@/lib/store";
import type { Product } from "@/lib/types";
import { firstZodError, productSchema, saleSchema, type ProductInput } from "@/lib/validation";
import { currentMonthKey, formatBRL, formatISODate, monthKeyOf } from "@/lib/utils";
import { ToggleValuesButton, CurrencyDisplay, useMaskedBRL } from "@/components/ui/values-visibility";

interface ProductFormState {
  name: string;
  costPrice: string;
  salePrice: string;
  stock: string;
  minStock: string;
  active: boolean;
  category: "produto" | "bebida";
}

function emptyProductForm(): ProductFormState {
  return {
    name: "",
    costPrice: "",
    salePrice: "",
    stock: "",
    minStock: "",
    active: true,
    category: "bebida",
  };
}

export default function InventoryPage(): ReactNode {
  const maskBRL = useMaskedBRL();
  const products = useBarberStore((s) => s.products);
  const sales = useBarberStore((s) => s.sales);
  const barbers = useBarberStore((s) => s.barbers);
  const session = useBarberStore((s) => s.session);
  const createProduct = useBarberStore((s) => s.createProduct);
  const updateProduct = useBarberStore((s) => s.updateProduct);
  const deleteProduct = useBarberStore((s) => s.deleteProduct);
  const sellProduct = useBarberStore((s) => s.sellProduct);
  const restockProduct = useBarberStore((s) => s.restockProduct);

  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [sellingId, setSellingId] = useState<string | null>(null);
  const [paymentModalShopId, setPaymentModalShopId] = useState<string | null>(null);
  const [sellQuantity, setSellQuantity] = useState<string>("1");
  const [sellBarberId, setSellBarberId] = useState<string>("senna");
  const [sellError, setSellError] = useState<string | null>(null);

  const [restockingId, setRestockingId] = useState<string | null>(null);
  const [restockQuantity, setRestockQuantity] = useState<string>("12");
  const [restockCostPrice, setRestockCostPrice] = useState<string>("");
  const [restockError, setRestockError] = useState<string | null>(null);
  const [isRestocking, setIsRestocking] = useState<boolean>(false);

  const [form, setForm] = useState<ProductFormState>(emptyProductForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmittingProduct, setIsSubmittingProduct] = useState<boolean>(false);
  const [isSelling, setIsSelling] = useState<boolean>(false);
  const [isDeletingProduct, setIsDeletingProduct] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const monthKey = currentMonthKey();

  const stockValue = useMemo(
    () => products.reduce((sum, p) => sum + p.costPrice * p.stock, 0),
    [products],
  );

  const potentialProfit = useMemo(
    () => products.reduce((sum, p) => sum + (p.salePrice - p.costPrice) * p.stock, 0),
    [products],
  );

  const monthProfit = useMemo(
    () =>
      sales
        .filter((s) => monthKeyOf(s.soldAt.slice(0, 10)) === monthKey)
        .reduce((sum, s) => sum + (s.unitPrice - s.unitCost) * s.quantity, 0),
    [sales, monthKey],
  );

  const lowStockCount = useMemo(
    () => products.filter((p) => p.active && p.stock <= p.minStock).length,
    [products],
  );

  const sorted = useMemo(
    () => [...products].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [products],
  );

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );

  const recentSales = useMemo(
    () => [...sales].sort((a, b) => b.soldAt.localeCompare(a.soldAt)).slice(0, 20),
    [sales],
  );

  function openCreate(): void {
    setEditingId(null);
    setForm(emptyProductForm());
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(product: Product): void {
    setEditingId(product.id);
    setForm({
      name: product.name,
      costPrice: String(product.costPrice),
      salePrice: String(product.salePrice),
      stock: String(product.stock),
      minStock: String(product.minStock),
      active: product.active,
      category: product.category,
    });
    setFormError(null);
    setModalOpen(true);
  }

  function openSell(product: Product): void {
    setSellingId(product.id);
    setSellQuantity("1");
    const initialBarber =
      session?.role === "barbeiro" && session.barberId ? session.barberId : "senna";
    setSellBarberId(initialBarber);
    setSellError(null);
  }

  function openRestock(product: Product): void {
    setRestockingId(product.id);
    setRestockQuantity("12");
    setRestockCostPrice(String(product.costPrice));
    setRestockError(null);
  }

  async function handleRestock(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (isRestocking || restockingId === null) return;
    setRestockError(null);
    const qty = Number(restockQuantity);
    if (isNaN(qty) || qty <= 0) {
      setRestockError("Informe uma quantidade válida maior que zero.");
      return;
    }
    const customCost = Number(restockCostPrice.replace(",", "."));
    if (isNaN(customCost) || customCost < 0) {
      setRestockError("Informe um preço de custo unitário válido.");
      return;
    }
    setIsRestocking(true);
    const result = await restockProduct(restockingId, qty, customCost);
    setIsRestocking(false);
    if (!result.ok) {
      setRestockError(result.error);
      return;
    }
    const totalReposto = qty * customCost;
    setRestockingId(null);
    setToastMessage(`Estoque reposto (+${qty} un) e despesa de $<CurrencyDisplay value={formatBRL(totalReposto)} /> somada ao ciclo do Senna Shop!`);
    setTimeout(() => setToastMessage(null), 4000);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (isSubmittingProduct) return;
    setFormError(null);
    const payload: unknown = {
      name: form.name,
      costPrice: Number(form.costPrice.replace(",", ".")),
      salePrice: Number(form.salePrice.replace(",", ".")),
      stock: Number(form.stock),
      minStock: Number(form.minStock === "" ? "0" : form.minStock),
      active: form.active,
      category: form.category,
    };
    const parsed = productSchema.safeParse(payload);
    if (!parsed.success) {
      setFormError(firstZodError(parsed.error));
      return;
    }
    setIsSubmittingProduct(true);
    const input: ProductInput = parsed.data;
    const result =
      editingId === null ? await createProduct(input) : await updateProduct(editingId, input);
    setIsSubmittingProduct(false);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setModalOpen(false);
    setToastMessage(editingId === null ? "Produto adicionado ao estoque!" : "Produto atualizado!");
    setTimeout(() => setToastMessage(null), 3500);
  }

  async function handleSell(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (isSelling) return;
    setSellError(null);
    if (sellingId === null) return;
    const parsed = saleSchema.safeParse({
      productId: sellingId,
      quantity: Number(sellQuantity),
      barberId: sellBarberId,
    });
    if (!parsed.success) {
      setSellError(firstZodError(parsed.error));
      return;
    }
    setIsSelling(true);
    const result = await sellProduct(
      parsed.data.productId,
      parsed.data.quantity,
      sellBarberId,
    );
    setIsSelling(false);
    if (!result.ok) {
      setSellError(result.error);
      return;
    }
    setSellingId(null);
    const sellerLabel = sellBarberId === "barber-2" ? "Will Senna" : "Caio Miranda";
    setToastMessage(`Venda registrada com sucesso (${sellerLabel})!`);
    setTimeout(() => setToastMessage(null), 3500);
  }

  async function handleConfirmDeleteProduct(): Promise<void> {
    if (deletingId === null || isDeletingProduct) return;
    setIsDeletingProduct(true);
    setDeleteError(null);
    const result = await deleteProduct(deletingId);
    setIsDeletingProduct(false);
    if (!result.ok) {
      setDeleteError(result.error);
      return;
    }
    setDeletingId(null);
    setToastMessage("Produto removido do estoque.");
    setTimeout(() => setToastMessage(null), 3500);
  }

  const sellingProduct = sellingId !== null ? products.find((p) => p.id === sellingId) : undefined;
  const restockingProduct = restockingId !== null ? products.find((p) => p.id === restockingId) : undefined;
  const deletingProduct = deletingId !== null ? products.find((p) => p.id === deletingId) : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Senna Shop: Estoque"
        description="Preço de custo × preço de venda. Cada venda registrada alimenta o lucro do Financeiro."
        actions={
          <div className="flex items-center gap-2">
            <ToggleValuesButton />
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Novo produto
            </Button>
          </div>
        }
      />

      {toastMessage && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-800/60 bg-emerald-950/40 p-3 text-xs text-emerald-300 shadow-[0_0_15px_-3px_rgba(52,211,153,0.15)]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-emerald-400/80 hover:text-emerald-200 ml-3"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {actionError && (
        <div className="flex items-center justify-between rounded-xl border border-rose-800/60 bg-rose-950/40 p-3 text-xs text-rose-300 shadow-[0_0_15px_-3px_rgba(244,63,94,0.15)]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-rose-400/80 hover:text-rose-200 ml-3"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <motion.div
        initial="hidden"
        animate="visible"
        variants={{ visible: { transition: { staggerChildren: 0.04 } } }}
        className="grid gap-3 sm:gap-4 grid-cols-2 lg:grid-cols-4"
      >
        <StatCard
          label="Valor em estoque"
          value={formatBRL(stockValue)}
          icon={Package}
          hint="Somatório a preço de custo"
        />
        <StatCard
          label="Lucro potencial"
          value={formatBRL(potentialProfit)}
          icon={TrendingUp}
          tone="positive"
          hint="Se todo o estoque for vendido"
        />
        <StatCard
          label="Lucro do mês"
          value={formatBRL(monthProfit)}
          icon={GlassWater}
          tone="positive"
          hint="Vendas registradas neste mês"
        />
        <StatCard
          label="Itens com estoque baixo"
          value={String(lowStockCount)}
          icon={ShoppingCart}
          tone={lowStockCount > 0 ? "negative" : "default"}
          hint={lowStockCount > 0 ? "Reposição recomendada" : "Estoque saudável"}
        />
      </motion.div>

      {sorted.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Nenhum produto cadastrado"
          description="Cadastre as bebidas vendidas na barbearia com preço de custo e de venda."
          action={
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Novo produto
            </Button>
          }
        />
      ) : (
        <>
          {/* VISÃO MOBILE: Cards Táticos Ergonômicos sem Scroll Horizontal */}
          <div className="grid gap-3 md:hidden">
            {sorted.map((product) => {
              const margin = product.salePrice - product.costPrice;
              const marginPct =
                product.costPrice > 0 ? Math.round((margin / product.costPrice) * 100) : 100;
              const low = product.stock <= product.minStock;

              return (
                <Card key={`mob-${product.id}`} className="p-4 space-y-3 border-white/10 bg-[#080b09]">
                  {/* Cabeçalho do Card */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-white truncate">{product.name}</span>
                        {!product.active ? <Badge tone="danger">Inativo</Badge> : null}
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-400">Senna Shop · {product.category === "produto" ? "Produto (Cosmético)" : "Bebida (Bar)"}</p>
                    </div>

                    <Badge tone={low ? "warning" : "success"}>
                      {product.stock} un{low ? " · baixo" : ""}
                    </Badge>
                  </div>

                  {/* Detalhes Financeiros em Grid */}
                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/5 bg-white/[0.02] p-2.5 text-center">
                    <div>
                      <p className="text-[10px] uppercase font-mono tracking-wider text-zinc-500">Custo</p>
                      <p className="text-xs font-semibold text-zinc-300 mt-0.5"><CurrencyDisplay value={formatBRL(product.costPrice)} /></p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase font-mono tracking-wider text-zinc-500">Venda</p>
                      <p className="text-xs font-semibold text-white mt-0.5"><CurrencyDisplay value={formatBRL(product.salePrice)} /></p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase font-mono tracking-wider text-zinc-500">Margem</p>
                      <p className="text-xs font-semibold text-army-300 mt-0.5">
                        <CurrencyDisplay value={formatBRL(margin)} /> <span className="text-[10px] text-zinc-500">({marginPct}%)</span>
                      </p>
                    </div>
                  </div>

                  {/* Ações Rápidas de Toque */}
                  <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/5">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1 h-9 text-xs border-emerald-600/40 text-emerald-300 hover:bg-emerald-950/40"
                      onClick={() => openRestock(product)}
                      title="Repor estoque e lançar despesa de bebida"
                    >
                      <PackagePlus className="h-3.5 w-3.5 mr-1 text-emerald-400" />
                      Repor
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1 h-9 text-xs border-army-600/40 text-army-300 hover:bg-army-950/40"
                      disabled={!product.active || product.stock <= 0}
                      onClick={() => openSell(product)}
                    >
                      <ShoppingCart className="h-3.5 w-3.5 mr-1" />
                      Vender
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-9 px-2 text-zinc-400 hover:text-white"
                      title="Editar"
                      onClick={() => openEdit(product)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-9 px-2 text-red-400 hover:text-red-300 hover:bg-red-950/30"
                      title="Excluir"
                      onClick={() => setDeletingId(product.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* VISÃO DESKTOP / TABLET: Tabela Analítica Completa */}
          <Card className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-zinc-500">
                  <th className="px-4 py-3 font-medium">Produto</th>
                  <th className="px-4 py-3 font-medium">Custo</th>
                  <th className="px-4 py-3 font-medium">Venda</th>
                  <th className="px-4 py-3 font-medium">Margem</th>
                  <th className="px-4 py-3 font-medium">Estoque</th>
                  <th className="px-4 py-3 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {sorted.map((product) => {
                  const margin = product.salePrice - product.costPrice;
                  const marginPct =
                    product.costPrice > 0 ? Math.round((margin / product.costPrice) * 100) : 100;
                  const low = product.stock <= product.minStock;
                  return (
                    <tr key={product.id} className="transition-colors hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-white">{product.name}</span>
                            {!product.active ? <Badge tone="danger">Inativo</Badge> : null}
                          </div>
                          <span className="text-xs text-zinc-500 mt-0.5">{product.category === "produto" ? "Produto (Cosmético)" : "Bebida (Bar)"}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-zinc-400"><CurrencyDisplay value={formatBRL(product.costPrice)} /></td>
                      <td className="px-4 py-3 text-zinc-200"><CurrencyDisplay value={formatBRL(product.salePrice)} /></td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-army-300">
                          <CurrencyDisplay value={formatBRL(margin)} />{" "}
                          <span className="text-xs text-zinc-500">({marginPct}%)</span>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={low ? "warning" : "success"}>
                          {product.stock} un{low ? " · baixo" : ""}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            title="Repor estoque e lançar despesa no Senna Shop"
                            className="border-emerald-700/50 text-emerald-300 hover:bg-emerald-950/50 text-xs"
                            onClick={() => openRestock(product)}
                          >
                            <PackagePlus className="h-3.5 w-3.5 text-emerald-400 mr-1" />
                            Repor
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            title="Registrar venda"
                            disabled={!product.active || product.stock <= 0}
                            onClick={() => openSell(product)}
                          >
                            <ShoppingCart className="h-3.5 w-3.5" />
                            Vender
                          </Button>
                          <Button variant="ghost" size="sm" title="Editar" onClick={() => openEdit(product)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Excluir"
                            onClick={() => setDeletingId(product.id)}
                          >
                            <Trash2 className="h-4 w-4 text-red-400" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </>
      )}

      {/* Histórico Recente de Vendas do Senna Shop com Identificação de Vendedor */}
      {sales.length > 0 && (
        <Card className="p-4 sm:p-5 mt-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-army-400" />
                <h2 className="text-sm font-semibold text-white">Vendas Recentes do Senna Shop</h2>
              </div>
              <p className="text-xs text-zinc-500 mt-0.5">
                Identificação do vendedor e itens faturados no balcão
              </p>
            </div>
            <Badge tone="neutral">{sales.length} venda(s) registrada(s)</Badge>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-zinc-500">
                  <th className="px-3 py-2 font-medium">Data</th>
                  <th className="px-3 py-2 font-medium">Produto</th>
                  <th className="px-3 py-2 font-medium">Qtd</th>
                  <th className="px-3 py-2 font-medium">Total</th>
                  <th className="px-3 py-2 font-medium text-right">Vendido por</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {recentSales.map((sale) => {
                  const prod = productMap.get(sale.productId);
                  const isWill = sale.barberId === "barber-2";
                  const sellerName = isWill ? "Will Senna" : "Caio Miranda";
                  return (
                    <tr key={sale.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-3 py-2.5 text-zinc-400 font-mono">
                        {formatISODate(sale.soldAt.slice(0, 10))}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-white">
                        {prod?.name ?? "Produto"}
                      </td>
                      <td className="px-3 py-2.5 text-zinc-300">
                        {sale.quantity} un
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-white font-mono">
                        <CurrencyDisplay value={formatBRL(sale.unitPrice * sale.quantity)} />
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Badge tone={isWill ? "warning" : "info"}>
                          {sellerName}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={modalOpen}
        title={editingId === null ? "Novo produto" : "Editar produto"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
          <TextField
            label="Nome do produto"
            placeholder="Ex.: Heineken long neck 330ml"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            wrapperClassName="sm:col-span-2"
          />
          <TextField
            label="Preço de custo (R$)"
            type="number"
            min={0}
            step="0.01"
            placeholder="5.50"
            value={form.costPrice}
            onChange={(e) => setForm((f) => ({ ...f, costPrice: e.target.value }))}
          />
          <TextField
            label="Preço de venda (R$)"
            type="number"
            min={0}
            step="0.01"
            placeholder="12.00"
            value={form.salePrice}
            onChange={(e) => setForm((f) => ({ ...f, salePrice: e.target.value }))}
          />
          <TextField
            label="Quantidade em estoque"
            type="number"
            min={0}
            step="0.01"
            placeholder="24"
            value={form.stock}
            onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))}
          />
          <TextField
            label="Estoque mínimo (alerta)"
            type="number"
            min={0}
            step="0.01"
            placeholder="10"
            value={form.minStock}
            onChange={(e) => setForm((f) => ({ ...f, minStock: e.target.value }))}
          />
          <SelectField
            label="Categoria"
            value={form.category}
            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as "produto" | "bebida" }))}
          >
            <option value="bebida">Bebida (Geladeira / Bar)</option>
            <option value="produto">Produto (Cosmético / Venda)</option>
          </SelectField>
          <SelectField
            label="Status"
            value={form.active ? "ativo" : "inativo"}
            onChange={(e) => setForm((f) => ({ ...f, active: e.target.value === "ativo" }))}
          >
            <option value="ativo">Ativo (à venda)</option>
            <option value="inativo">Inativo</option>
          </SelectField>
          {formError ? (
            <p role="alert" className="sm:col-span-2 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
              {formError}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={isSubmittingProduct}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmittingProduct}>
              {isSubmittingProduct
                ? "Salvando..."
                : editingId === null
                ? "Cadastrar produto"
                : "Salvar alterações"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={sellingId !== null}
        title={`Vender: ${sellingProduct?.name ?? ""}`}
        onClose={() => {
          if (!isSelling) setSellingId(null);
        }}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleSell} className="space-y-4" noValidate>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm">
            <div className="flex justify-between text-zinc-400">
              <span>Preço de venda</span>
              <span className="font-medium text-white">
                <CurrencyDisplay value={formatBRL(sellingProduct?.salePrice ?? 0)} />
              </span>
            </div>
            <div className="mt-1 flex justify-between text-zinc-400">
              <span>Lucro por unidade</span>
              <span className="font-medium text-army-300">
                <CurrencyDisplay value={formatBRL((sellingProduct?.salePrice ?? 0) - (sellingProduct?.costPrice ?? 0))} />
              </span>
            </div>
            <div className="mt-1 flex justify-between text-zinc-400">
              <span>Em estoque</span>
              <span className="font-medium text-white">{sellingProduct?.stock ?? 0} un</span>
            </div>
          </div>
          <SelectField
            label="Vendedor"
            value={sellBarberId}
            onChange={(e) => setSellBarberId(e.target.value)}
            disabled={session?.role === "barbeiro" && Boolean(session.barberId)}
          >
            {barbers.length > 0 ? (
              barbers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))
            ) : (
              <>
                <option value="senna">Caio Miranda</option>
                <option value="barber-2">Will Senna</option>
              </>
            )}
          </SelectField>
          <TextField
            label="Quantidade"
            type="number"
            min={0.01}
            max={sellingProduct?.stock ?? 1}
            step="0.01"
            value={sellQuantity}
            onChange={(e) => setSellQuantity(e.target.value)}
          />
          {sellError ? (
            <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
              {sellError}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setSellingId(null)} disabled={isSelling}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSelling}>
              <ShoppingCart className="h-4 w-4" />
              {isSelling ? "Registrando..." : "Confirmar venda"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal de Reposição com Lançamento Automático no Senna Shop */}
      <Modal
        open={restockingId !== null}
        title={`Repor Estoque: ${restockingProduct?.name ?? ""}`}
        onClose={() => {
          if (!isRestocking) {
            setRestockingId(null);
            setRestockError(null);
          }
        }}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRestock} className="space-y-4" noValidate>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm">
            <div className="flex justify-between text-zinc-400">
              <span>Produto</span>
              <span className="font-semibold text-white">{restockingProduct?.name ?? "Produto"}</span>
            </div>
            <div className="mt-1 flex justify-between text-zinc-400">
              <span>Estoque atual</span>
              <span className="font-medium text-white">{restockingProduct?.stock ?? 0} un</span>
            </div>
            <div className="mt-1 flex justify-between text-zinc-400">
              <span>Preço de venda atual</span>
              <span className="font-medium text-zinc-300">
                <CurrencyDisplay value={formatBRL(restockingProduct?.salePrice ?? 0)} />
              </span>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="Quantidade a repor"
              type="number"
              min={1}
              step="1"
              value={restockQuantity}
              onChange={(e) => setRestockQuantity(e.target.value)}
              required
              autoFocus
            />
            <TextField
              label="Custo unitário (R$)"
              type="number"
              min={0}
              step="0.01"
              value={restockCostPrice}
              onChange={(e) => setRestockCostPrice(e.target.value)}
              required
            />
          </div>

          {/* Destaque Financeiro em Tempo Real */}
          {(() => {
            const qty = Number(restockQuantity) || 0;
            const unit = Number(restockCostPrice.replace(",", ".")) || 0;
            const total = qty * unit;
            return (
              <div className="rounded-xl border border-emerald-800/40 bg-emerald-950/20 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between text-emerald-300">
                  <span className="font-medium">Total da despesa de reposição:</span>
                  <span className="text-base font-bold font-mono text-emerald-400">
                    <CurrencyDisplay value={formatBRL(total)} />
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400">
                  💡 Este valor será lançado automaticamente como despesa na categoria{" "}
                  <strong className="text-emerald-300 font-medium">Senna Shop / Bebidas</strong> e{" "}
                  <strong>somado ao ciclo financeiro atual</strong>.
                </p>
              </div>
            );
          })()}

          {restockError ? (
            <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
              {restockError}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="ghost"
              onClick={() => {
                setRestockingId(null);
                setRestockError(null);
              }}
              disabled={isRestocking}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isRestocking} className="bg-emerald-600 hover:bg-emerald-500 text-white">
              <PackagePlus className="h-4 w-4 mr-1.5" />
              {isRestocking ? "Registrando..." : "Confirmar reposição"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={deletingId !== null}
        title="Excluir produto"
        onClose={() => {
          if (!isDeletingProduct) {
            setDeletingId(null);
            setDeleteError(null);
          }
        }}
        maxWidth="max-w-sm"
      >
        <p className="text-sm text-zinc-400">
          Excluir{" "}
          <span className="font-semibold text-white">{deletingProduct?.name ?? "produto"}</span> do
          estoque. As vendas já registradas permanecem no histórico financeiro.
        </p>
        {deleteError ? (
          <p role="alert" className="mt-3 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
            {deleteError}
          </p>
        ) : null}
        <div className="mt-5 flex justify-end gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              setDeletingId(null);
              setDeleteError(null);
            }}
            disabled={isDeletingProduct}
          >
            Cancelar
          </Button>
          <Button
            variant="danger"
            onClick={() => void handleConfirmDeleteProduct()}
            disabled={isDeletingProduct}
          >
            <Trash2 className="h-4 w-4" />
            {isDeletingProduct ? "Excluindo..." : "Excluir produto"}
          </Button>
        </div>
      </Modal>
    </div>
  );
}


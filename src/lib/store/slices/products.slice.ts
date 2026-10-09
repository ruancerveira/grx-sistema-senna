import { StateCreator } from "zustand";
import { type BarberState } from "../index";
import { type Product, type Sale, type StoreResult, type ID } from "@/lib/types";
import { type ProductInput } from "@/lib/validation";
import { uid, nowISO, todayISO } from "@/lib/utils";
import { auditEntry, actorOf, pushAudit } from "../utils";
import { remoteMutate } from "@/lib/store-remote";

export interface ProductsSlice {
  products: Product[];
  sales: Sale[];
  createProduct: (input: ProductInput) => Promise<StoreResult>;
  updateProduct: (id: ID, input: ProductInput) => Promise<StoreResult>;
  deleteProduct: (id: ID) => Promise<StoreResult>;
  sellProduct: (
    productId: ID,
    quantity: number,
    barberId?: string,
    paymentMethod?: string,
  ) => Promise<StoreResult>;
  restockProduct: (
    productId: ID,
    quantity: number,
    customCostPrice?: number,
  ) => Promise<StoreResult>;
}

export const createProductsSlice: StateCreator<
  BarberState,
  [],
  [],
  ProductsSlice
> = (set, get) => ({
  products: [],
  sales: [],

  createProduct: async (input) => {
    const prevProducts = get().products;
    const prevAudit = get().audit;
    const product: Product = { id: uid(), createdAt: nowISO(), ...input };

    set((state) => ({
      products: [product, ...state.products],
      audit: pushAudit(
        state.audit,
        auditEntry(
          actorOf(state.session),
          "criar",
          "produto",
          product.id,
          `Produto "${product.name}" adicionado ao estoque.`
        )
      ),
    }));

    return get().runRemote(
      () => remoteMutate.createProduct(input),
      () => set({ products: prevProducts, audit: prevAudit })
    );
  },

  updateProduct: async (id, input) => {
    const prevProducts = get().products;
    const prevAudit = get().audit;

    set((state) => ({
      products: state.products.map((p) => (p.id === id ? { ...p, ...input } : p)),
      audit: pushAudit(
        state.audit,
        auditEntry(
          actorOf(state.session),
          "editar",
          "produto",
          id,
          `Produto "${input.name}" atualizado.`
        )
      ),
    }));

    return get().runRemote(
      () => remoteMutate.updateProduct(id, input),
      () => set({ products: prevProducts, audit: prevAudit })
    );
  },

  deleteProduct: async (id) => {
    const prevProducts = get().products;
    const prevAudit = get().audit;
    const product = prevProducts.find((p) => p.id === id);

    set((state) => ({
      products: state.products.filter((p) => p.id !== id),
      audit: pushAudit(
        state.audit,
        auditEntry(
          actorOf(state.session),
          "excluir",
          "produto",
          id,
          `Produto "${product?.name ?? id}" removido do estoque.`
        )
      ),
    }));

    return get().runRemote(
      () => remoteMutate.deleteProduct(id),
      () => set({ products: prevProducts, audit: prevAudit })
    );
  },

  sellProduct: async (productId, quantity, barberId, paymentMethod) => {
    const state = get();
    const product = state.products.find((p) => p.id === productId);
    
    if (!product) {
      return { ok: false, error: "Produto não encontrado." };
    }
    if (!product.active) {
      return { ok: false, error: "Produto inativo." };
    }
    if (product.stock < quantity) {
      return {
        ok: false,
        error: `Estoque insuficiente: restam ${product.stock} unidade(s).`,
      };
    }

    const prevProducts = state.products;
    const prevSales = state.sales;
    const prevAudit = state.audit;

    const resolvedBarberId =
      barberId ||
      (state.session?.role === "barbeiro" && state.session.barberId ? state.session.barberId : "senna");

    const sellerName = resolvedBarberId === "barber-2" ? "Will Senna" : "Caio Miranda";

    const sale: Sale = {
      id: uid(),
      productId,
      quantity,
      unitCost: product.costPrice,
      unitPrice: product.salePrice,
      soldAt: nowISO(),
      barberId: resolvedBarberId,
      paymentMethod: paymentMethod || "balcao",
    };

    set((current) => ({
      products: current.products.map((p) =>
        p.id === productId ? { ...p, stock: p.stock - quantity } : p
      ),
      sales: [sale, ...current.sales],
      audit: pushAudit(
        current.audit,
        auditEntry(
          actorOf(current.session),
          "vender",
          "venda",
          sale.id,
          `Venda de ${quantity}x "${product.name}" registrada (${sellerName}).`
        )
      ),
    }));

    return get().runRemote(
      () => remoteMutate.sellProduct(productId, quantity, resolvedBarberId, paymentMethod || "balcao"),
      () => set({ products: prevProducts, sales: prevSales, audit: prevAudit })
    );
  },

  restockProduct: async (productId, quantity, customCostPrice) => {
    const state = get();
    const product = state.products.find((p) => p.id === productId);
    
    if (!product) {
      return { ok: false, error: "Produto não encontrado." };
    }

    const unitCost =
      customCostPrice !== undefined && customCostPrice > 0 ? customCostPrice : product.costPrice;
    const totalAmount = Number((unitCost * quantity).toFixed(2));

    const updateProductResult = await get().updateProduct(productId, {
      name: product.name,
      costPrice: unitCost,
      salePrice: product.salePrice,
      stock: product.stock + quantity,
      minStock: product.minStock,
      active: product.active,
      category: product.category,
    });

    if (!updateProductResult.ok) {
      return updateProductResult;
    }

    const expenseCategory = product.category === "produto" ? "Senna Shop / Produtos" : "Senna Shop / Bebidas";

    const createExpenseResult = await get().createExpense({
      description: `Reposição: ${quantity}x ${product.name}`,
      amount: totalAmount,
      kind: "variavel",
      category: expenseCategory,
      date: todayISO(),
      recurring: false,
    });

    return createExpenseResult;
  },
});

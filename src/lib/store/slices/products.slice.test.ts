import { describe, it, expect, beforeEach, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import { type Product, type Sale } from "@/lib/types";
import { type ProductInput } from "@/lib/validation";

import { createProductsSlice, type ProductsSlice } from "./products.slice";

const mockRunRemote = vi.fn().mockImplementation(async (remote, rollback) => {
  return { ok: true };
});

const mockCreateExpense = vi.fn().mockResolvedValue({ ok: true });

describe("Store - Products Slice", () => {
  let store: any;

  beforeEach(() => {
    vi.clearAllMocks();
    store = createStore<ProductsSlice & { runRemote: any, audit: any, session: any, createExpense: any }>((set, get, api) => ({
      ...createProductsSlice(set as any, get as any, api as any),
      runRemote: mockRunRemote,
      createExpense: mockCreateExpense,
      audit: [],
      session: { id: "123", name: "Tester" }
    }));
  });

  it("should have initial state", () => {
    const state = store.getState();
    expect(state.products).toEqual([]);
    expect(state.sales).toEqual([]);
  });

  it("createProduct updates state and calls runRemote", async () => {
    const input: ProductInput = {
      name: "Cerveja",
      category: "bebida",
      costPrice: 5,
      salePrice: 10,
      stock: 50,
      minStock: 10,
      active: true,
    };

    const result = await store.getState().createProduct(input);

    expect(result.ok).toBe(true);
    const state = store.getState();
    expect(state.products).toHaveLength(1);
    expect(state.products[0]).toMatchObject(input);
    expect(mockRunRemote).toHaveBeenCalledTimes(1);
  });

  it("updateProduct updates state and calls runRemote", async () => {
    store.setState({
      products: [{
        id: "prod-1",
        name: "Cerveja",
        category: "bebida",
        costPrice: 5,
        salePrice: 10,
        stock: 50,
        minStock: 10,
        active: true,
        createdAt: "2026-09-01T00:00:00Z"
      }]
    });

    const result = await store.getState().updateProduct("prod-1", {
      name: "Cerveja",
      category: "bebida",
      costPrice: 5,
      salePrice: 12, // price change
      stock: 50,
      minStock: 10,
      active: true,
    });
    expect(result.ok).toBe(true);

    const state = store.getState();
    expect(state.products[0].salePrice).toBe(12);
    expect(mockRunRemote).toHaveBeenCalledTimes(1);
  });

  it("sellProduct updates stock, adds sale and calls runRemote", async () => {
    store.setState({
      products: [{
        id: "prod-1",
        name: "Cerveja",
        category: "bebida",
        costPrice: 5,
        salePrice: 10,
        stock: 50,
        minStock: 10,
        active: true,
        createdAt: "2026-09-01T00:00:00Z"
      }],
      sales: []
    });

    const result = await store.getState().sellProduct("prod-1", 2);
    expect(result.ok).toBe(true);

    const state = store.getState();
    expect(state.products[0].stock).toBe(48); // 50 - 2
    expect(state.sales).toHaveLength(1);
    expect(state.sales[0].quantity).toBe(2);
    expect(state.sales[0].productId).toBe("prod-1");
    expect(state.sales[0].barberId).toBe("senna"); // fallback Caio Miranda
    expect(mockRunRemote).toHaveBeenCalledTimes(1);
  });

  it("sellProduct atribui corretamente barberId para Will Senna ('barber-2')", async () => {
    store.setState({
      products: [{
        id: "prod-2",
        name: "Pomada Modeladora",
        category: "produto",
        costPrice: 15,
        salePrice: 35,
        stock: 10,
        minStock: 2,
        active: true,
        createdAt: "2026-09-01T00:00:00Z"
      }],
      sales: []
    });

    const result = await store.getState().sellProduct("prod-2", 1, "barber-2");
    expect(result.ok).toBe(true);

    const state = store.getState();
    expect(state.products[0].stock).toBe(9);
    expect(state.sales).toHaveLength(1);
    expect(state.sales[0].barberId).toBe("barber-2");
    expect(state.sales[0].productId).toBe("prod-2");
    expect(mockRunRemote).toHaveBeenCalledTimes(1);
  });

  it("sellProduct returns error if out of stock", async () => {
    store.setState({
      products: [{
        id: "prod-1",
        name: "Cerveja",
        category: "bebida",
        costPrice: 5,
        salePrice: 10,
        stock: 1, // Only 1 left
        minStock: 10,
        active: true,
        createdAt: "2026-09-01T00:00:00Z"
      }]
    });

    const result = await store.getState().sellProduct("prod-1", 2);
    expect(result.ok).toBe(false);
    expect((result as any).error).toMatch(/Estoque insuficiente/);
    expect(mockRunRemote).not.toHaveBeenCalled();
  });

  it("restockProduct updates product stock and calls createExpense", async () => {
    store.setState({
      products: [{
        id: "prod-1",
        name: "Cerveja",
        category: "bebida",
        costPrice: 5,
        salePrice: 10,
        stock: 10,
        minStock: 10,
        active: true,
        createdAt: "2026-09-01T00:00:00Z"
      }]
    });

    const result = await store.getState().restockProduct("prod-1", 10, 6); // Add 10 at cost 6
    expect(result.ok).toBe(true);

    const state = store.getState();
    expect(state.products[0].stock).toBe(20);
    // updateProduct is called internally, which updates state & runRemote
    expect(mockRunRemote).toHaveBeenCalledTimes(1); 
    // And createExpense should be called
    expect(mockCreateExpense).toHaveBeenCalledTimes(1);
    expect(mockCreateExpense).toHaveBeenCalledWith(expect.objectContaining({
      amount: 60, // 10 * 6
      description: "Reposição: 10x Cerveja",
      category: "Senna Shop / Bebidas"
    }));
  });
});

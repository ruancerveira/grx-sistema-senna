import { describe, it, expect, beforeEach, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import { type Expense } from "@/lib/types";
import { type ExpenseInput } from "@/lib/validation";

import { createFinancesSlice, type FinancesSlice } from "./finances.slice";

const mockRunRemote = vi.fn().mockImplementation(async (remote, rollback) => {
  return { ok: true };
});

describe("Store - Finances Slice", () => {
  let store: any;

  beforeEach(() => {
    vi.clearAllMocks();
    store = createStore<FinancesSlice & { runRemote: any, audit: any, session: any }>((set, get, api) => ({
      ...createFinancesSlice(set as any, get as any, api as any),
      runRemote: mockRunRemote,
      audit: [],
      session: { id: "123", name: "Tester" }
    }));
  });

  it("should have initial state", () => {
    const state = store.getState();
    expect(state.expenses).toEqual([]);
  });

  it("createExpense updates state and calls runRemote", async () => {
    const input: ExpenseInput = {
      description: "Conta de Luz",
      amount: 150.50,
      kind: "fixa",
      category: "Contas",
      date: "2026-10-01",
      recurring: true,
    };

    const result = await store.getState().createExpense(input);

    expect(result.ok).toBe(true);
    const state = store.getState();
    expect(state.expenses).toHaveLength(1);
    expect(state.expenses[0]).toMatchObject({
      description: "Conta de Luz",
      amount: 150.50,
      kind: "fixa",
      category: "Contas",
      date: "2026-10-01",
      recurring: true,
    });
    expect(state.expenses[0].id).toBeDefined();
    expect(state.expenses[0].createdAt).toBeDefined();
    expect(mockRunRemote).toHaveBeenCalledTimes(1);
  });

  it("updateExpense updates state and calls runRemote", async () => {
    store.setState({
      expenses: [{
        id: "exp-1",
        description: "Agua",
        amount: 50,
        kind: "fixa",
        category: "Contas",
        date: "2026-10-01",
        recurring: true,
        createdAt: "2026-09-01T00:00:00Z"
      }]
    });

    const result = await store.getState().updateExpense("exp-1", { amount: 60 });
    expect(result.ok).toBe(true);

    const state = store.getState();
    expect(state.expenses[0].amount).toBe(60);
    expect(state.expenses[0].description).toBe("Agua");
    expect(mockRunRemote).toHaveBeenCalledTimes(1);
  });

  it("deleteExpense updates state and calls runRemote", async () => {
    store.setState({
      expenses: [{
        id: "exp-1",
        description: "Agua",
        amount: 50,
        kind: "fixa",
        category: "Contas",
        date: "2026-10-01",
        recurring: true,
        createdAt: "2026-09-01T00:00:00Z"
      }]
    });

    const result = await store.getState().deleteExpense("exp-1");
    expect(result.ok).toBe(true);

    const state = store.getState();
    expect(state.expenses).toHaveLength(0);
    expect(mockRunRemote).toHaveBeenCalledTimes(1);
  });
});

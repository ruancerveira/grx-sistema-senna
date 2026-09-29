import { StateCreator } from "zustand";
import { type BarberState } from "../index";
import { type Expense, type StoreResult, type ID } from "@/lib/types";
import { type ExpenseInput } from "@/lib/validation";
import { uid, nowISO } from "@/lib/utils";
import { auditEntry, actorOf, pushAudit } from "../utils";
import { remoteMutate } from "@/lib/store-remote";

export interface FinancesSlice {
  expenses: Expense[];
  createExpense: (input: ExpenseInput) => Promise<StoreResult>;
  updateExpense: (id: ID, input: ExpenseInput) => Promise<StoreResult>;
  deleteExpense: (id: ID) => Promise<StoreResult>;
}

export const createFinancesSlice: StateCreator<
  BarberState,
  [],
  [],
  FinancesSlice
> = (set, get) => ({
  expenses: [],

  createExpense: async (input) => {
    const prevExpenses = get().expenses;
    const prevAudit = get().audit;
    const expense: Expense = { id: uid(), createdAt: nowISO(), ...input };

    set((state) => ({
      expenses: [expense, ...state.expenses],
      audit: pushAudit(
        state.audit,
        auditEntry(
          actorOf(state.session),
          "criar",
          "despesa",
          expense.id,
          `Despesa "${expense.description}" lançada.`
        )
      ),
    }));

    return get().runRemote(
      () => remoteMutate.createExpense(input),
      () => set({ expenses: prevExpenses, audit: prevAudit })
    );
  },

  updateExpense: async (id, input) => {
    const prevExpenses = get().expenses;
    const prevAudit = get().audit;
    const existing = prevExpenses.find((e) => e.id === id);
    if (!existing) return { ok: false, error: "Despesa não encontrada" };

    const updated: Expense = { ...existing, ...(input as any) };

    set((state) => ({
      expenses: state.expenses.map((e) => (e.id === id ? updated : e)),
      audit: pushAudit(
        state.audit,
        auditEntry(
          actorOf(state.session),
          "editar",
          "despesa",
          id,
          `Despesa "${updated.description}" atualizada.`
        )
      ),
    }));

    return get().runRemote(
      () => remoteMutate.updateExpense(id, input),
      () => set({ expenses: prevExpenses, audit: prevAudit })
    );
  },

  deleteExpense: async (id) => {
    const prevExpenses = get().expenses;
    const prevAudit = get().audit;
    const expense = prevExpenses.find((e) => e.id === id);

    set((state) => ({
      expenses: state.expenses.filter((e) => e.id !== id),
      audit: pushAudit(
        state.audit,
        auditEntry(
          actorOf(state.session),
          "excluir",
          "despesa",
          id,
          `Despesa "${expense?.description ?? id}" removida.`
        )
      ),
    }));

    return get().runRemote(
      () => remoteMutate.deleteExpense(id),
      () => set({ expenses: prevExpenses, audit: prevAudit })
    );
  },
});

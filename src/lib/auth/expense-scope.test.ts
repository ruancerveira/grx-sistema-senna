import { describe, it, expect } from "vitest";
import {
  isExpenseOwnedByBarber,
  isExpenseVisibleToBarber,
  scopeSnapshotForSession,
} from "./state-scope";
import type { Expense } from "@/lib/types";

function expense(partial: Partial<Expense>): Expense {
  return {
    id: partial.id ?? "e1",
    description: partial.description ?? "Aluguel",
    amount: 100,
    kind: "fixa",
    category: partial.category ?? "Barbearia / Aluguel",
    date: "2026-10-01",
    recurring: false,
    barberId: partial.barberId,
    createdAt: "2026-10-01T00:00:00Z",
  };
}

describe("Escopo de despesas por barbeiro", () => {
  it("despesa legada (sem dono, fora do Shop) pertence ao Caio e não ao Will", () => {
    const legacy = expense({ barberId: null });
    expect(isExpenseOwnedByBarber(legacy, "senna")).toBe(true);
    expect(isExpenseOwnedByBarber(legacy, "barber-2")).toBe(false);
    expect(isExpenseVisibleToBarber(legacy, "barber-2")).toBe(false);
  });

  it("despesa com dono explícito só pertence ao dono", () => {
    const willExpense = expense({ barberId: "barber-2" });
    expect(isExpenseOwnedByBarber(willExpense, "barber-2")).toBe(true);
    expect(isExpenseOwnedByBarber(willExpense, "senna")).toBe(false);
    expect(isExpenseVisibleToBarber(willExpense, "senna")).toBe(false);
  });

  it("despesa do Senna Shop é visível aos dois, mas não editável por barbeiro", () => {
    const shop = expense({ category: "Senna Shop / Estoque", barberId: null });
    expect(isExpenseVisibleToBarber(shop, "senna")).toBe(true);
    expect(isExpenseVisibleToBarber(shop, "barber-2")).toBe(true);
    expect(isExpenseOwnedByBarber(shop, "senna")).toBe(false);
    expect(isExpenseOwnedByBarber(shop, "barber-2")).toBe(false);
  });

  it("scopeSnapshotForSession: Will vê as suas + Shop; Caio vê legado + Shop; admin vê tudo", () => {
    const legacy = expense({ id: "legacy", barberId: null });
    const will = expense({ id: "will", barberId: "barber-2" });
    const shop = expense({ id: "shop", category: "Senna Shop / Bebidas" });
    const snapshot = { expenses: [legacy, will, shop] };

    const forWill = scopeSnapshotForSession(snapshot, { role: "barbeiro", barberId: "barber-2" });
    expect(forWill.expenses?.map((e) => e.id).sort()).toEqual(["shop", "will"]);

    const forCaio = scopeSnapshotForSession(snapshot, { role: "barbeiro", barberId: "senna" });
    expect(forCaio.expenses?.map((e) => e.id).sort()).toEqual(["legacy", "shop"]);

    const forAdmin = scopeSnapshotForSession(snapshot, { role: "admin" });
    expect(forAdmin.expenses).toHaveLength(3);
  });
});

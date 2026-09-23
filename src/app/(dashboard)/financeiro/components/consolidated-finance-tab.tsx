"use client";

import { useMemo, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  Pencil,
  Plus,
  Receipt,
  Scissors,
  Store,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import type { Appointment, Client, Expense, Plan, Sale, Subscription } from "@/lib/types";
import { EXPENSE_KIND_LABEL } from "@/lib/types";
import {
  computeMonthlyFinance,
  computeRevenueBreakdown,
  isShopExpense,
  type MonthlyFinance,
} from "@/lib/finance";
import { formatBRL, formatISODate, monthKeyOf } from "@/lib/utils";
import { useMaskedBRL, CurrencyDisplay } from "@/components/ui/values-visibility";

const CONSOLIDATED_PIE_COLORS = ["#94ab62", "#5b7134", "#d2dcb5"] as const;

type ConsolidatedFilter = "todas" | "barbearia" | "senna-shop";

interface ConsolidatedFinanceTabProps {
  readonly monthKey: string;
  readonly appointments: Appointment[];
  readonly sales: Sale[];
  readonly expenses: Expense[];
  readonly clients: Client[];
  readonly plans: Plan[];
  readonly subscriptions?: Subscription[];
  readonly onOpenCreateExpense: (defaultCategory?: string) => void;
  readonly onOpenEditExpense: (expense: Expense) => void;
  readonly onRequestDeleteExpense: (expense: Expense) => void;
}

export function ConsolidatedFinanceTab({
  monthKey,
  appointments,
  sales,
  expenses,
  clients,
  plans,
  subscriptions,
  onOpenCreateExpense,
  onOpenEditExpense,
  onRequestDeleteExpense,
}: ConsolidatedFinanceTabProps): ReactNode {
  const maskBRL = useMaskedBRL();
  const [expenseFilter, setExpenseFilter] = useState<"todas" | "barbearia" | "senna-shop">("todas");

  const sources = useMemo(
    () => ({ appointments, sales, expenses, clients, plans, subscriptions }),
    [appointments, sales, expenses, clients, plans, subscriptions],
  );

  const finance: MonthlyFinance = useMemo(
    () => computeMonthlyFinance(sources, monthKey),
    [sources, monthKey],
  );

  const breakdown = useMemo(() => computeRevenueBreakdown(finance), [finance]);

  const rawMonthExpenses = useMemo(
    () =>
      expenses
        .filter(
          (e) =>
            (e.recurring && monthKeyOf(e.date) <= monthKey) ||
              (!e.recurring && monthKeyOf(e.date) === monthKey),
        )
        .sort((a, b) => b.date.localeCompare(a.date)),
    [expenses, monthKey],
  );

  const filteredExpenses = useMemo(() => {
    if (expenseFilter === "todas") return rawMonthExpenses;
    if (expenseFilter === "senna-shop") return rawMonthExpenses.filter(isShopExpense);
    return rawMonthExpenses.filter((e) => !isShopExpense(e));
  }, [rawMonthExpenses, expenseFilter]);

  return (
    <div className="space-y-6">
      {/* 4 StatCards Consolidado Geral */}
      <motion.div
        initial="hidden"
        animate="visible"
        variants={{ visible: { transition: { staggerChildren: 0.04 } } }}
        className="grid gap-3 sm:gap-4 grid-cols-2 lg:grid-cols-4"
      >
        <StatCard
          label="Receita total"
          value={formatBRL(finance.totalRevenue)}
          icon={Wallet}
          hint={`Cortes (${formatBRL(finance.serviceRevenue)}) + Planos (${formatBRL(finance.planRevenue)}) + Shop (${formatBRL(finance.drinkRevenue)})`}
        />
        <StatCard
          label="Gastos fixos"
          value={formatBRL(finance.fixedExpenses)}
          icon={Receipt}
          hint="Aluguel, contas, assinaturas da empresa"
        />
        <StatCard
          label="Gastos variáveis"
          value={formatBRL(finance.variableExpenses + finance.drinkCost)}
          icon={TrendingDown}
          hint={`Inclui custo das vendas do Shop: ${formatBRL(finance.drinkCost)}`}
        />
        <StatCard
          label="Lucro líquido"
          value={formatBRL(finance.netProfit)}
          icon={TrendingUp}
          tone={finance.netProfit >= 0 ? "positive" : "negative"}
          hint={finance.netProfit >= 0 ? "Mês no positivo" : "Atenção: mês no vermelho"}
        />
      </motion.div>

      {/* Grid de 5 colunas Consolidado */}
      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="p-4 sm:p-5 xl:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-white">Composição da receita</h2>
              <p className="text-xs text-zinc-500">Divisão macro do faturamento do estúdio</p>
            </div>
            <Badge tone="neutral">Consolidado</Badge>
          </div>

          {breakdown.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="Sem receita no mês"
              description="Conclua agendamentos ou registre vendas no Senna Shop para ver a composição."
            />
          ) : (
            <>
              <div className="w-full min-w-0 h-52 relative">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={breakdown}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={54}
                      outerRadius={80}
                      paddingAngle={4}
                      strokeWidth={0}
                    >
                      {breakdown.map((slice, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={CONSOLIDATED_PIE_COLORS[index % CONSOLIDATED_PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-col justify-center gap-3">
                {breakdown.map((slice, i) => {
                  const percent =
                    finance.totalRevenue > 0
                      ? ((slice.value / finance.totalRevenue) * 100).toFixed(1)
                      : "0.0";
                  return (
                    <div
                      key={slice.name}
                      className="flex items-center justify-between text-sm"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{
                            backgroundColor:
                              CONSOLIDATED_PIE_COLORS[i % CONSOLIDATED_PIE_COLORS.length],
                          }}
                        />
                        <span className="text-zinc-300">{slice.name}</span>
                        <span className="text-xs text-zinc-500 hidden sm:inline">({percent}%)</span>
                      </div>
                      <span className="font-medium text-white">
                        <CurrencyDisplay value={formatBRL(slice.value)} />
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </Card>

        <div className="space-y-4 xl:col-span-3">
          <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <Card className="flex flex-col p-3.5 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-zinc-500">
                    Lucro Cortes & Planos
                  </p>
                  <p className="mt-1 sm:mt-2 text-lg sm:text-xl font-semibold text-white truncate font-mono">
                    <CurrencyDisplay value={formatBRL(finance.barberRevenue)} />
                  </p>
                </div>
                <div className="rounded-xl border border-army-800/50 bg-army-950/60 p-2.5 text-army-400">
                  <Scissors className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-auto pt-3">
                <p className="text-[10px] sm:text-xs text-zinc-500 line-clamp-2 leading-snug">
                  {finance.completedCuts} corte(s) concluído(s) · {maskBRL(formatBRL(finance.planRevenue))} em planos.
                </p>
              </div>
            </Card>

            <Card className="flex flex-col p-3.5 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-zinc-500">
                    Lucro Senna Shop
                  </p>
                  <p className="mt-1 sm:mt-2 text-lg sm:text-xl font-semibold text-white truncate font-mono">
                    <CurrencyDisplay value={formatBRL(finance.drinkProfit)} />
                  </p>
                </div>
                <div className="rounded-xl border border-army-800/50 bg-army-950/60 p-2.5 text-army-400">
                  <Store className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-auto pt-3">
                <p className="text-[10px] sm:text-xs text-zinc-500 line-clamp-2 leading-snug">
                  Vendas {maskBRL(formatBRL(finance.drinkRevenue))} − custo {maskBRL(formatBRL(finance.drinkCost))}.
                </p>
              </div>
            </Card>
          </div>

          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">Despesas do mês</h2>
                <p className="text-xs text-zinc-500">
                  Acompanhe e categorize seus gastos operacionais gerais
                </p>
              </div>
              <Button size="sm" onClick={() => onOpenCreateExpense()} className="w-full sm:w-auto">
                <Plus className="h-4 w-4" />
                Lançar despesa
              </Button>
            </div>

            {/* Filtros de Despesas Consolidado com scroll elástico no mobile */}
            <div className="mb-4 flex items-center gap-1.5 rounded-xl border border-white/5 bg-black/30 p-1 w-full sm:w-fit overflow-x-auto scrollbar-none">
              <button
                type="button"
                onClick={() => setExpenseFilter("todas")}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors shrink-0 whitespace-nowrap ${
                  expenseFilter === "todas"
                    ? "bg-army-600 text-white shadow"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Todas ({rawMonthExpenses.length})
              </button>
              <button
                type="button"
                onClick={() => setExpenseFilter("barbearia")}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors shrink-0 whitespace-nowrap ${
                  expenseFilter === "barbearia"
                    ? "bg-army-600 text-white shadow"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Barbearia
              </button>
              <button
                type="button"
                onClick={() => setExpenseFilter("senna-shop")}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors shrink-0 whitespace-nowrap ${
                  expenseFilter === "senna-shop"
                    ? "bg-army-600 text-white shadow"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Senna Shop
              </button>
            </div>

            {filteredExpenses.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title="Nenhuma despesa encontrada"
                description={
                  expenseFilter === "todas"
                    ? "Registre aluguel, contas e insumos para acompanhar o lucro real."
                    : "Nenhuma despesa para a categoria selecionada neste mês."
                }
              />
            ) : (
              <ul className="divide-y divide-white/5 max-h-80 overflow-y-auto pr-1">
                {filteredExpenses.map((expense) => (
                  <li
                    key={expense.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 py-3 transition-colors hover:bg-white/[0.02]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between sm:justify-start gap-2">
                        <p className="truncate text-sm font-medium text-white">
                          {expense.description}
                        </p>
                        <span className="sm:hidden font-semibold text-sm text-red-300 shrink-0 font-mono">
                          −<CurrencyDisplay value={formatBRL(expense.amount)} />
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        {expense.category} · {formatISODate(expense.date)}
                        {expense.recurring ? " · Recorrente todo mês" : ""}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 border-t sm:border-t-0 border-white/5 pt-2 sm:pt-0">
                      <Badge tone={isShopExpense(expense) ? "info" : expense.kind === "fixa" ? "army" : "warning"}>
                        {isShopExpense(expense)
                          ? "Senna Shop"
                          : expense.recurring
                            ? "Recorrente"
                            : EXPENSE_KIND_LABEL[expense.kind]}
                      </Badge>
                      <span className="hidden sm:inline-block w-24 text-right text-sm font-semibold text-red-300 font-mono">
                        −<CurrencyDisplay value={formatBRL(expense.amount)} />
                      </span>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Editar despesa"
                          onClick={() => onOpenEditExpense(expense)}
                          className="h-8 w-8 p-0"
                        >
                          <Pencil className="h-4 w-4 text-zinc-400 hover:text-white" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Excluir despesa"
                          onClick={() => onRequestDeleteExpense(expense)}
                          className="h-8 w-8 p-0"
                        >
                          <Trash2 className="h-4 w-4 text-red-400 hover:text-red-300" />
                        </Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

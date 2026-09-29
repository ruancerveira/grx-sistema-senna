"use client";

import { useMemo, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  ClipboardList,
  Pencil,
  Plus,
  Receipt,
  Scissors,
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
import type { Appointment, Barber, Client, Expense, Plan, Subscription } from "@/lib/types";
import { EXPENSE_KIND_LABEL, PRICE_KIND_LABEL } from "@/lib/types";
import {
  computeBarberMonthlyFinance,
  computeBarberRevenueBreakdown,
  computeMonthlyFinance,
  isShopExpense,
  type BarberMonthlyFinance,
} from "@/lib/finance";
import { formatBRL, formatISODate, formatMonthKey, monthKeyOf } from "@/lib/utils";
import { useMaskedBRL, CurrencyDisplay } from "@/components/ui/values-visibility";

const BARBER_PIE_COLORS = ["#94ab62", "#5b7134"] as const;

type BarberExpenseSubfilter = "todas" | "fixa" | "variavel";

interface BarberFinanceTabProps {
  readonly monthKey: string;
  readonly appointments: Appointment[];
  readonly clients: Client[];
  readonly plans: Plan[];
  readonly expenses: Expense[];
  readonly subscriptions?: Subscription[];
  readonly isBarber?: boolean;
  readonly barbers?: readonly Barber[];
  readonly selectedBarberId?: string;
  readonly onSelectBarber?: (barberId: string) => void;
  readonly onOpenCreateExpense: (defaultCategory?: string) => void;
  readonly onOpenEditExpense: (expense: Expense) => void;
  readonly onRequestDeleteExpense: (expense: Expense) => void;
}

export function BarberFinanceTab({
  monthKey,
  appointments,
  clients,
  plans,
  expenses,
  subscriptions,
  isBarber = false,
  barbers,
  selectedBarberId = "all",
  onSelectBarber,
  onOpenCreateExpense,
  onOpenEditExpense,
  onRequestDeleteExpense,
}: BarberFinanceTabProps): ReactNode {
  const maskBRL = useMaskedBRL();
  const [expenseFilter, setExpenseFilter] = useState<BarberExpenseSubfilter>("todas");

  const sources = useMemo(
    () => ({
      appointments,
      sales: [],
      expenses,
      clients,
      plans,
      subscriptions,
    }),
    [appointments, expenses, clients, plans, subscriptions],
  );

  const barberFinance: BarberMonthlyFinance = useMemo(
    () => computeBarberMonthlyFinance(sources, monthKey),
    [sources, monthKey],
  );

  const monthlyFinance = useMemo(
    () => computeMonthlyFinance(sources, monthKey),
    [sources, monthKey],
  );

  const breakdown = useMemo(
    () => computeBarberRevenueBreakdown(monthlyFinance),
    [monthlyFinance],
  );

  // Despesas exclusivas da Barbearia (exclui itens do Senna Shop)
  const barberExpenses = useMemo(
    () =>
      expenses
        .filter(
          (e) =>
            ((e.recurring && monthKeyOf(e.date) <= monthKey) ||
              (!e.recurring && monthKeyOf(e.date) === monthKey)) &&
            !isShopExpense(e),
        )
        .sort((a, b) => b.date.localeCompare(a.date)),
    [expenses, monthKey],
  );

  const filteredExpenses = useMemo(() => {
    if (expenseFilter === "todas") return barberExpenses;
    return barberExpenses.filter((e) => e.kind === expenseFilter);
  }, [barberExpenses, expenseFilter]);

  // Atendimentos concluídos no mês (usado no extrato do barbeiro)
  const completedAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.status === "concluido" && monthKeyOf(a.date) === monthKey)
        .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)),
    [appointments, monthKey],
  );

  return (
    <div className="space-y-6">
      {/* Seletor de Profissional (Exclusivo para o Gestor) */}
      {!isBarber && barbers && barbers.length > 0 && onSelectBarber && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-white/5 bg-ink-900/60 p-3 sm:px-4 sm:py-3 shadow-sm">
          <div className="flex items-center gap-2">
            <Scissors className="h-4 w-4 text-army-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Profissional:
            </span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            <button
              type="button"
              onClick={() => onSelectBarber("all")}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors shrink-0 whitespace-nowrap ${
                selectedBarberId === "all"
                  ? "bg-army-600 text-white shadow"
                  : "text-zinc-400 hover:text-white hover:bg-white/5"
              }`}
            >
              Todos os Profissionais
            </button>
            {barbers.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onSelectBarber(b.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors shrink-0 whitespace-nowrap ${
                  selectedBarberId === b.id
                    ? "bg-army-600 text-white shadow"
                    : "text-zinc-400 hover:text-white hover:bg-white/5"
                }`}
              >
                {b.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4 StatCards Principais */}
      {isBarber ? (
        <motion.div
          initial="hidden"
          animate="visible"
          variants={{ visible: { transition: { staggerChildren: 0.04 } } }}
          className="grid gap-3 sm:gap-4 grid-cols-2 lg:grid-cols-4"
        >
          <StatCard
            label="Meus Ganhos no Mês"
            value={formatBRL(barberFinance.barberRevenue)}
            icon={Wallet}
            hint={`Cortes (${formatBRL(barberFinance.serviceRevenue)}) + Planos (${formatBRL(barberFinance.planRevenue)})`}
          />
          <StatCard
            label="Cortes Concluídos"
            value={`${barberFinance.completedCuts} cortes`}
            icon={Scissors}
            hint={`${barberFinance.courtesyCount} cortesia(s) · ${maskBRL(formatBRL(barberFinance.discountAmount))} em descontos`}
          />
          <StatCard
            label="Ticket Médio"
            value={formatBRL(
              barberFinance.completedCuts > 0
                ? barberFinance.serviceRevenue / barberFinance.completedCuts
                : 0,
            )}
            icon={TrendingUp}
            hint="Média faturada por atendimento"
          />
          <StatCard
            label="Planos Recorrentes"
            value={formatBRL(barberFinance.planRevenue)}
            icon={ClipboardList}
            hint="Assinaturas ativas no seu perfil"
          />
        </motion.div>
      ) : (
        <motion.div
          initial="hidden"
          animate="visible"
          variants={{ visible: { transition: { staggerChildren: 0.04 } } }}
          className="grid gap-3 sm:gap-4 grid-cols-2 lg:grid-cols-4"
        >
          <StatCard
            label="Receita Cortes & Planos"
            value={formatBRL(barberFinance.barberRevenue)}
            icon={Wallet}
            hint={`Cortes (${formatBRL(barberFinance.serviceRevenue)}) + Planos (${formatBRL(barberFinance.planRevenue)})`}
          />
          <StatCard
            label="Gastos Fixos Barbearia"
            value={formatBRL(barberFinance.fixedExpenses)}
            icon={Receipt}
            hint="Aluguel, contas, energia e assinaturas"
          />
          <StatCard
            label="Gastos Variáveis Barbearia"
            value={formatBRL(barberFinance.variableExpenses)}
            icon={TrendingDown}
            hint="Insumos descartáveis, lâminas e manutenção"
          />
          <StatCard
            label="Lucro Líquido Barbearia"
            value={formatBRL(barberFinance.netProfit)}
            icon={TrendingUp}
            tone={barberFinance.netProfit >= 0 ? "positive" : "negative"}
            hint={
              barberFinance.netProfit >= 0
                ? "Operação no azul"
                : "Atenção: despesas superam faturamento"
            }
          />
        </motion.div>
      )}

      {/* Grid de 5 colunas idêntico ao padrão oficial */}
      <div className="grid gap-4 xl:grid-cols-5">
        {/* Coluna Esquerda: Composição Cortes vs Planos */}
        <Card className="p-4 sm:p-5 xl:col-span-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  {isBarber ? "Composição dos meus ganhos" : "Composição da receita"}
                </h2>
                <p className="text-xs text-zinc-500">Cortes avulsos vs assinaturas de planos</p>
              </div>
              <Badge tone="army">{isBarber ? "Meus Ganhos" : "Barbearia"}</Badge>
            </div>

            {breakdown.length === 0 ? (
              <div className="py-8">
                <EmptyState
                  icon={Scissors}
                  title="Sem faturamento registrado"
                  description="Conclua agendamentos de corte ou registre clientes em planos para compor a receita."
                />
              </div>
            ) : (
              <>
                <div className="w-full min-w-0 h-52 relative">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart>
                      <Tooltip
                        formatter={(value: unknown) => maskBRL(formatBRL(Number(value ?? 0)))}
                        contentStyle={{
                          background: "#0e100f",
                          border: "1px solid rgba(255,255,255,0.1)",
                          borderRadius: "12px",
                          fontSize: "12px",
                        }}
                      />
                      <Pie
                        data={breakdown}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={54}
                        outerRadius={80}
                        paddingAngle={4}
                        stroke="none"
                      >
                        {breakdown.map((slice, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={BARBER_PIE_COLORS[index % BARBER_PIE_COLORS.length]}
                          />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-col justify-center gap-3">
                  {breakdown.map((slice, i) => {
                    const percent =
                      barberFinance.barberRevenue > 0
                        ? ((slice.value / barberFinance.barberRevenue) * 100).toFixed(1)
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
                                BARBER_PIE_COLORS[i % BARBER_PIE_COLORS.length],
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
          </div>

          <div className="mt-4 pt-4 border-t border-white/5 flex items-center justify-between text-xs text-zinc-400">
            <span>{isBarber ? "Total faturado no mês:" : "Total da Barbearia:"}</span>
            <span className="font-semibold text-army-400 text-sm">
              <CurrencyDisplay value={formatBRL(barberFinance.barberRevenue)} />
            </span>
          </div>
        </Card>

        {/* Coluna Direita: Detalhes Operacionais (Barbeiro vs Gestor) */}
        <div className="space-y-4 xl:col-span-3">
          {isBarber ? (
            /* Visão do Barbeiro: Extrato Detalhado de Atendimentos */
            <Card className="p-4 sm:p-5 flex flex-col justify-between">
              <div>
                <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-white">Extrato de atendimentos</h2>
                    <p className="text-xs text-zinc-500">
                      Serviços concluídos em {formatMonthKey(monthKey)}
                    </p>
                  </div>
                  <Badge tone="army">{completedAppointments.length} atendimentos</Badge>
                </div>

                {completedAppointments.length === 0 ? (
                  <div className="py-8">
                    <EmptyState
                      icon={Scissors}
                      title="Nenhum atendimento concluído"
                      description="Seus cortes finalizados neste mês serão listados aqui com valores apurados."
                    />
                  </div>
                ) : (
                  <ul className="divide-y divide-white/5 max-h-[380px] overflow-y-auto pr-1">
                    {completedAppointments.map((apt) => {
                      const client = clients.find((c) => c.id === apt.clientId);
                      const price = apt.netPrice ?? apt.price;
                      return (
                        <li
                          key={apt.id}
                          className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-white/[0.02]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-medium text-white">
                                {client?.name ?? "Cliente"}
                              </p>
                              <Badge
                                tone={
                                  apt.priceKind === "cortesia"
                                    ? "cortesia"
                                    : apt.priceKind === "desconto"
                                      ? "desconto"
                                      : "neutral"
                                }
                              >
                                {PRICE_KIND_LABEL[apt.priceKind]}
                              </Badge>
                            </div>
                            <p className="text-xs text-zinc-500 mt-0.5">
                              {formatISODate(apt.date)} às {apt.time}
                              {client?.phone ? ` · ${client.phone}` : ""}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <span className="font-semibold text-sm text-army-400 font-mono">
                              +<CurrencyDisplay value={formatBRL(price)} />
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="mt-4 pt-4 border-t border-white/5 flex items-center justify-between text-xs text-zinc-400">
                <span>Total apurado em cortes:</span>
                <span className="font-semibold text-army-400 text-sm">
                  <CurrencyDisplay value={formatBRL(barberFinance.serviceRevenue)} />
                </span>
              </div>
            </Card>
          ) : (
            /* Visão do Gestor: Mini Cards Operacionais + Gestão de Despesas */
            <>
              {/* Mini Cards Operacionais */}
              <div className="grid gap-3 sm:gap-4 sm:grid-cols-2">
                <Card interactive className="p-3.5 sm:p-5">
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl border border-army-800/50 bg-army-950/60 p-2 sm:p-2.5 text-army-400 shrink-0">
                      <Scissors className="h-4 w-4 sm:h-5 sm:w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-zinc-500 truncate">
                        Cortes Concluídos
                      </p>
                      <p className="text-lg sm:text-xl font-semibold text-white font-mono truncate">
                        {barberFinance.completedCuts} cortes
                      </p>
                    </div>
                  </div>
                  <p className="mt-2 sm:mt-3 text-[10px] sm:text-xs text-zinc-500 line-clamp-2">
                    {barberFinance.courtesyCount} cortesia(s) · {maskBRL(formatBRL(barberFinance.discountAmount))} em descontos.
                  </p>
                </Card>

                <Card interactive className="p-3.5 sm:p-5">
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl border border-emerald-800/50 bg-emerald-950/60 p-2 sm:p-2.5 text-emerald-400 shrink-0">
                      <ClipboardList className="h-4 w-4 sm:h-5 sm:w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-zinc-500 truncate">
                        Planos Recorrentes
                      </p>
                      <p className="text-lg sm:text-xl font-semibold text-white font-mono truncate">
                        <CurrencyDisplay value={formatBRL(barberFinance.planRevenue)} />
                      </p>
                    </div>
                  </div>
                  <p className="mt-2 sm:mt-3 text-[10px] sm:text-xs text-zinc-500 line-clamp-2">
                    Mensalidades ativas (Mercado Pago + PIX manual).
                  </p>
                </Card>
              </div>

              {/* Despesas da Barbearia */}
              <Card className="p-4 sm:p-5">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-white">Despesas da barbearia</h2>
                    <p className="text-xs text-zinc-500">
                      Acompanhe custos de infraestrutura e insumos operacionais
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => onOpenCreateExpense("Barbearia / Geral")}
                    className="w-full sm:w-auto"
                  >
                    <Plus className="h-4 w-4" />
                    Lançar despesa
                  </Button>
                </div>

                {/* Subfiltros de Despesas da Barbearia */}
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
                    Todas ({barberExpenses.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpenseFilter("fixa")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors shrink-0 whitespace-nowrap ${
                      expenseFilter === "fixa"
                        ? "bg-army-600 text-white shadow"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    Fixas
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpenseFilter("variavel")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors shrink-0 whitespace-nowrap ${
                      expenseFilter === "variavel"
                        ? "bg-army-600 text-white shadow"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    Variáveis
                  </button>
                </div>

                {filteredExpenses.length === 0 ? (
                  <EmptyState
                    icon={Receipt}
                    title="Nenhuma despesa na barbearia"
                    description="Registre aluguel, luz, água ou insumos de bancada."
                  />
                ) : (
                  <ul className="divide-y divide-white/5 max-h-80 overflow-y-auto pr-1">
                    {filteredExpenses.map((expense) => (
                      <li
                        key={expense.id}
                        className="group flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 py-3 transition-colors hover:bg-white/[0.02]"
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
                          <Badge tone={expense.kind === "fixa" ? "army" : "warning"}>
                            {expense.recurring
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
                              className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100"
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
            </>
          )}
        </div>
      </div>
    </div>
  );
}

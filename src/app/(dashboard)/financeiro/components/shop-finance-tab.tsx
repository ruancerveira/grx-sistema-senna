"use client";

import { useMemo, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  Package,
  Pencil,
  Plus,
  Receipt,
  Store,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import type { Expense, Product, Sale } from "@/lib/types";
import { EXPENSE_KIND_LABEL } from "@/lib/types";
import {
  computeShopMonthlyFinance,
  computeShopCycles,
  computeShopProductBreakdown,
  isShopExpense,
  type ShopMonthlyFinance,
} from "@/lib/finance";
import { cn, formatBRL, formatISODate, monthKeyOf } from "@/lib/utils";
import { useMaskedBRL, CurrencyDisplay } from "@/components/ui/values-visibility";

const SHOP_PIE_COLORS = [
  "#94ab62", // Army neon
  "#38bdf8", // Sky blue
  "#f59e0b", // Amber
  "#10b981", // Emerald
  "#a78bfa", // Purple
  "#fb7185", // Rose
  "#64748b", // Slate
] as const;

type ShopExpenseSubfilter = "todas" | "fixa" | "variavel";

interface ShopFinanceTabProps {
  readonly monthKey: string;
  readonly sales: Sale[];
  readonly products: Product[];
  readonly expenses: Expense[];
  readonly onOpenCreateExpense: (defaultCategory?: string) => void;
  readonly onOpenEditExpense: (expense: Expense) => void;
  readonly onRequestDeleteExpense: (expense: Expense) => void;
}

export function ShopFinanceTab({
  monthKey,
  sales,
  products,
  expenses,
  onOpenCreateExpense,
  onOpenEditExpense,
  onRequestDeleteExpense,
}: ShopFinanceTabProps): ReactNode {
  const maskBRL = useMaskedBRL();
  const [filterMode, setFilterMode] = useState<"todas" | "base" | "reposicoes">("todas");
  const [expenseFilter, setExpenseFilter] = useState<ShopExpenseSubfilter>("todas");
  const [salesBarberFilter, setSalesBarberFilter] = useState<"todos" | "senna" | "barber-2">("todos");
  const [selectedCycleId, setSelectedCycleId] = useState<string | null>(null);

  const shopFinance: ShopMonthlyFinance = useMemo(
    () => computeShopMonthlyFinance(sales, products, expenses, monthKey),
    [sales, products, expenses, monthKey],
  );

  const cyclesProdutos = useMemo(() => computeShopCycles(sales, products, expenses, "produto"), [sales, products, expenses]);
  const cyclesBebidas = useMemo(() => computeShopCycles(sales, products, expenses, "bebida"), [sales, products, expenses]);

  const currentCycle = useMemo(() => {
    if (selectedCycleId) {
      const found = shopFinance.allCycles.find((c) => c.id === selectedCycleId);
      if (found) return found;
    }
    return shopFinance.activeCycle;
  }, [shopFinance, selectedCycleId]);

  // Se selecionou um ciclo antigo, tenta achar os ciclos correspondentes de produtos/bebidas que estavam ativos na mesma época
  const currentCycleProdutos = useMemo(() => {
    return cyclesProdutos.find((c) => c.startDate <= currentCycle.startDate && (!c.endDate || c.endDate > currentCycle.startDate)) || cyclesProdutos[0];
  }, [cyclesProdutos, currentCycle]);

  const currentCycleBebidas = useMemo(() => {
    return cyclesBebidas.find((c) => c.startDate <= currentCycle.startDate && (!c.endDate || c.endDate > currentCycle.startDate)) || cyclesBebidas[0];
  }, [cyclesBebidas, currentCycle]);

  const cycleSales = useMemo(
    () => [...currentCycle.sales].sort((a, b) => b.soldAt.localeCompare(a.soldAt)),
    [currentCycle],
  );

  const salesByBarber = useMemo(() => {
    let caioTotal = 0;
    let caioQty = 0;
    let willTotal = 0;
    let willQty = 0;

    for (const sale of currentCycle.sales) {
      const isWill = sale.barberId === "barber-2";
      const total = sale.unitPrice * sale.quantity;
      if (isWill) {
        willTotal += total;
        willQty += sale.quantity;
      } else {
        caioTotal += total;
        caioQty += sale.quantity;
      }
    }

    return {
      caio: { total: caioTotal, qty: caioQty },
      will: { total: willTotal, qty: willQty },
    };
  }, [currentCycle]);

  const filteredCycleSales = useMemo(() => {
    if (salesBarberFilter === "todos") return cycleSales;
    if (salesBarberFilter === "barber-2") {
      return cycleSales.filter((s) => s.barberId === "barber-2");
    }
    return cycleSales.filter((s) => (s.barberId || "senna") !== "barber-2");
  }, [cycleSales, salesBarberFilter]);

  const productBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    const productMap = new Map(products.map((p) => [p.id, p.name]));
    for (const sale of cycleSales) {
      const name = productMap.get(sale.productId) ?? "Outros Produtos";
      const total = sale.unitPrice * sale.quantity;
      map.set(name, (map.get(name) ?? 0) + total);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }))
      .sort((a, b) => b.value - a.value);
  }, [cycleSales, products]);

  // Despesas exclusivas deste ciclo (Marco de Estoque + Reposições adicionais de bebidas)
  const cycleExpenses = useMemo(() => {
    const list: Expense[] = [];
    if (currentCycle.baseExpense) {
      list.push(currentCycle.baseExpense);
    }
    list.push(...currentCycle.additionalExpenses);
    return list.sort(
      (a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
    );
  }, [currentCycle]);

  const filteredExpenses = useMemo(() => {
    if (expenseFilter === "todas") return cycleExpenses;
    return cycleExpenses.filter((e) => e.kind === expenseFilter);
  }, [cycleExpenses, expenseFilter]);

  // Mapeamento de produtos para auditoria de vendas
  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );

  return (
    <div className="space-y-6">
      {/* Banner de Ciclo de Reposição */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-2xl border border-white/10 bg-gradient-to-r from-zinc-950 via-black to-zinc-950 p-4 shadow-lg backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="h-3 w-3 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_12px_rgba(52,211,153,0.8)] shrink-0" />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-bold text-white tracking-tight">
                {currentCycle.name}
              </h2>
              <Badge tone={currentCycle.isActive ? "success" : "neutral"}>
                {currentCycle.isActive ? "Ciclo Ativo" : "Ciclo Encerrado"}
              </Badge>
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">
              Contagem contínua desde {formatISODate(currentCycle.startDate)}. Reposições de bebidas e produtos são somadas aos custos deste lote.
            </p>
          </div>
        </div>

        {shopFinance.allCycles.length > 1 && (
          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <span className="text-xs text-zinc-500 whitespace-nowrap">Ciclos:</span>
            <select
              value={selectedCycleId ?? currentCycle.id}
              onChange={(e) => setSelectedCycleId(e.target.value)}
              className="rounded-lg border border-white/10 bg-zinc-900 px-3 py-1.5 text-xs text-white focus:border-army-500 focus:outline-none"
            >
              {shopFinance.allCycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.isActive ? "(Atual)" : ""}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Barra de Break-Even / Retorno sobre Custo Reposto */}
      <div className="grid gap-4 md:grid-cols-3">
        {/* Ciclo Total */}
        <div className="rounded-xl border border-white/5 bg-black/40 p-3.5 space-y-2">
          <div className="flex flex-col gap-1 text-xs">
            <span className="text-zinc-400 font-medium">
              Ciclo Total (Geral):
            </span>
            <span
              className={cn(
                "font-bold font-mono text-sm",
                currentCycle.recoveryPercent >= 100 ? "text-emerald-400" : "text-amber-400",
              )}
            >
              {currentCycle.recoveryPercent.toFixed(1)}% ({formatBRL(currentCycle.revenue)} fat / {formatBRL(currentCycle.totalCycleCost)} rep)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-zinc-800/80 overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                currentCycle.recoveryPercent >= 100
                  ? "bg-emerald-500 shadow-[0_0_12px_rgba(52,211,153,0.6)]"
                  : "bg-amber-500",
              )}
              style={{ width: `${Math.min(100, currentCycle.recoveryPercent)}%` }}
            />
          </div>
        </div>

        {/* Ciclo Produtos */}
        <div className="rounded-xl border border-white/5 bg-black/40 p-3.5 space-y-2">
          <div className="flex flex-col gap-1 text-xs">
            <span className="text-zinc-400 font-medium">
              Ciclo de Produtos (Cosméticos):
            </span>
            <span
              className={cn(
                "font-bold font-mono text-sm",
                currentCycleProdutos.recoveryPercent >= 100 ? "text-sky-400" : "text-amber-400",
              )}
            >
              {currentCycleProdutos.recoveryPercent.toFixed(1)}% ({formatBRL(currentCycleProdutos.revenue)} fat / {formatBRL(currentCycleProdutos.totalCycleCost)} rep)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-zinc-800/80 overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                currentCycleProdutos.recoveryPercent >= 100
                  ? "bg-sky-500 shadow-[0_0_12px_rgba(56,189,248,0.6)]"
                  : "bg-amber-500",
              )}
              style={{ width: `${Math.min(100, currentCycleProdutos.recoveryPercent)}%` }}
            />
          </div>
        </div>

        {/* Ciclo Bebidas */}
        <div className="rounded-xl border border-white/5 bg-black/40 p-3.5 space-y-2">
          <div className="flex flex-col gap-1 text-xs">
            <span className="text-zinc-400 font-medium">
              Ciclo de Bebidas (Bar):
            </span>
            <span
              className={cn(
                "font-bold font-mono text-sm",
                currentCycleBebidas.recoveryPercent >= 100 ? "text-purple-400" : "text-amber-400",
              )}
            >
              {currentCycleBebidas.recoveryPercent.toFixed(1)}% ({formatBRL(currentCycleBebidas.revenue)} fat / {formatBRL(currentCycleBebidas.totalCycleCost)} rep)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-zinc-800/80 overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                currentCycleBebidas.recoveryPercent >= 100
                  ? "bg-purple-500 shadow-[0_0_12px_rgba(167,139,250,0.6)]"
                  : "bg-amber-500",
              )}
              style={{ width: `${Math.min(100, currentCycleBebidas.recoveryPercent)}%` }}
            />
          </div>
        </div>
      </div>

      {/* 4 StatCards Principais da Loja por Ciclo */}
      <motion.div
        initial="hidden"
        animate="visible"
        variants={{ visible: { transition: { staggerChildren: 0.04 } } }}
        className="grid gap-3 sm:gap-4 grid-cols-2 lg:grid-cols-4"
      >
        <StatCard
          label="Receita do Ciclo"
          value={formatBRL(currentCycle.revenue)}
          icon={Store}
          hint={`${currentCycle.totalUnitsSold} unidade(s) · Ticket médio: ${formatBRL(currentCycle.averageTicket)}`}
        />
        <StatCard
          label="Estoque Base (Marco)"
          value={formatBRL(currentCycle.baseCost)}
          icon={Package}
          hint={currentCycle.baseExpense ? `Marco: ${currentCycle.baseExpense.description}` : "Estoque inicial"}
        />
        <StatCard
          label="Reposições Adicionais"
          value={formatBRL(currentCycle.additionalCost)}
          icon={TrendingDown}
          hint={`${currentCycle.additionalExpenses.length} reposição(ões) adicionadas ao ciclo`}
        />
        <StatCard
          label="Lucro Líquido do Ciclo"
          value={formatBRL(currentCycle.netProfit)}
          icon={TrendingUp}
          tone={currentCycle.netProfit >= 0 ? "positive" : "negative"}
          hint={
            currentCycle.revenue > 0
              ? `Receita (${formatBRL(currentCycle.revenue)}) − Reposto (${formatBRL(currentCycle.totalCycleCost)}) · Margem: ${currentCycle.netMarginPercent.toFixed(1)}%`
              : `Total reposto no ciclo: ${formatBRL(currentCycle.totalCycleCost)}`
          }
        />
      </motion.div>

      {/* Grid de 5 colunas espelhado ao print oficial */}
      <div className="grid gap-4 xl:grid-cols-5">
        {/* Coluna Esquerda: Composição de Vendas por Produto */}
        <Card className="p-4 sm:p-5 xl:col-span-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-semibold text-white">Composição de vendas</h2>
                <p className="text-xs text-zinc-500">Distribuição do faturamento por produto</p>
              </div>
              <Badge tone="army">{productBreakdown.length} produto(s)</Badge>
            </div>

            {productBreakdown.length === 0 ? (
              <div className="py-8">
                <EmptyState
                  icon={Store}
                  title="Nenhuma venda na Loja"
                  description="Registre vendas de bebidas ou produtos na aba Estoque para visualizar a composição."
                />
              </div>
            ) : (
              <>
                <div className="w-full min-w-0 h-52 relative">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart>
                      <Pie
                        data={productBreakdown}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={54}
                        outerRadius={80}
                        paddingAngle={4}
                        strokeWidth={0}
                      >
                        {productBreakdown.map((slice, index) => (
                          <Cell
                            key={slice.name}
                            fill={SHOP_PIE_COLORS[index % SHOP_PIE_COLORS.length]}
                          />
                        ))}
                      </Pie>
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
                        data={productBreakdown}
                        dataKey="value"
                        cx="50%"
                        cy="50%"
                        innerRadius={54}
                        outerRadius={80}
                        paddingAngle={4}
                        stroke="none"
                      >
                        {productBreakdown.map((slice, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={SHOP_PIE_COLORS[index % SHOP_PIE_COLORS.length]}
                          />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-col justify-center gap-3">
                  {productBreakdown.map((slice, i) => {
                    const percent =
                      currentCycle.revenue > 0
                        ? ((slice.value / currentCycle.revenue) * 100).toFixed(1)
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
                              backgroundColor: SHOP_PIE_COLORS[i % SHOP_PIE_COLORS.length],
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
            <span>Total Faturado no Ciclo:</span>
            <span className="font-semibold text-army-400 text-sm">
              <CurrencyDisplay value={formatBRL(currentCycle.revenue)} />
            </span>
          </div>
        </Card>

        {/* Coluna Direita: Indicadores de Lucro, Estoque e Despesas */}
        <div className="space-y-4 xl:col-span-3">
          {/* Mini Cards de Alta Performance */}
          <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <Card className="flex flex-col p-3.5 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-zinc-500">
                    Lucro Bruto (Margem)
                  </p>
                </div>
              </div>
              <p className="mt-2 sm:mt-3 text-xs text-zinc-500 line-clamp-2">
                Markup médio: {shopFinance.grossMarginPercent.toFixed(1)}% sobre as vendas.
              </p>
            </Card>

            <Card interactive className="p-3.5 sm:p-5">
              <div className="flex items-center gap-3">
                <div className="rounded-xl border border-sky-800/50 bg-sky-950/60 p-2 sm:p-2.5 text-sky-400 shrink-0">
                  <Package className="h-4 w-4 sm:h-5 sm:w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] sm:text-xs font-medium uppercase tracking-wider text-zinc-500 truncate">
                    Capital em Estoque
                  </p>
                  <p className="text-lg sm:text-xl font-semibold text-white truncate font-mono">
                    {formatBRL(shopFinance.currentStockCost)}
                  </p>
                </div>
              </div>
              <p className="mt-2 sm:mt-3 text-xs text-zinc-500 line-clamp-2">
                Potencial de venda: {formatBRL(shopFinance.currentStockPotential)}.
              </p>
            </Card>
          </div>

          {/* Despesas do Senna Shop */}
          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">Despesas do Ciclo Atual</h2>
                <p className="text-xs text-zinc-500">
                  Estoque geral marco zero + reposições acumuladas (bebidas e produtos)
                </p>
              </div>
              <Button
                size="sm"
                className="w-full sm:w-auto"
                onClick={() => onOpenCreateExpense("Senna Shop / Bebidas")}
              >
                <Plus className="h-4 w-4" />
                Lançar reposição no Shop
              </Button>
            </div>

            {/* Subfiltros de Despesas do Shop */}
            <div className="mb-4 flex items-center gap-1.5 rounded-xl border border-white/5 bg-black/30 p-1 w-full sm:w-fit overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setExpenseFilter("todas")}
                className={`flex-1 sm:flex-initial rounded-lg px-3 py-1.5 text-xs font-medium transition-colors text-center ${
                  expenseFilter === "todas"
                    ? "bg-army-600 text-white shadow"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Todas ({cycleExpenses.length})
              </button>
              <button
                type="button"
                onClick={() => setExpenseFilter("fixa")}
                className={`flex-1 sm:flex-initial rounded-lg px-3 py-1.5 text-xs font-medium transition-colors text-center ${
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
                className={`flex-1 sm:flex-initial rounded-lg px-3 py-1.5 text-xs font-medium transition-colors text-center ${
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
                title="Nenhuma despesa neste ciclo"
                description="Registre gastos com reposição de estoque, bebidas ou produtos para apurar o ciclo."
              />
            ) : (
              <>
                <ul className="divide-y divide-white/5 max-h-72 overflow-y-auto pr-1">
                  {filteredExpenses.map((expense) => {
                    const isBase = currentCycle.baseExpense?.id === expense.id;
                    return (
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
                              −{formatBRL(expense.amount)}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-500 mt-0.5">
                            {expense.category} · {formatISODate(expense.date)}
                          </p>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 pt-1 sm:pt-0 border-t border-white/[0.04] sm:border-0">
                          {isBase ? (
                            <Badge tone="success">Marco Zero (Estoque)</Badge>
                          ) : (
                            <Badge tone="warning">Reposição (+ Adicionada)</Badge>
                          )}
                          <span className="hidden sm:inline-block w-24 text-right text-sm font-semibold text-red-300 font-mono">
                            −{formatBRL(expense.amount)}
                          </span>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0"
                              title="Editar despesa"
                              onClick={() => onOpenEditExpense(expense)}
                            >
                              <Pencil className="h-4 w-4 text-zinc-400 hover:text-white" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0"
                              title="Excluir despesa"
                              onClick={() => onRequestDeleteExpense(expense)}
                            >
                              <Trash2 className="h-4 w-4 text-red-400 hover:text-red-300" />
                            </Button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-3 pt-3 border-t border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs text-zinc-400">
                  <span>Custo total acumulado do ciclo:</span>
                  <span className="font-semibold text-white font-mono">
                    Base: {formatBRL(currentCycle.baseCost)} + Reposições: {formatBRL(currentCycle.additionalCost)} ={" "}
                    <span className="text-red-300">{formatBRL(currentCycle.totalCycleCost)}</span>
                  </span>
                </div>
              </>
            )}
          </Card>

          {/* Histórico das Vendas do Ciclo */}
          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">Vendas do Ciclo Atual</h2>
                <p className="text-xs text-zinc-500">
                  Transparência de cada item faturado e identificação do vendedor
                </p>
              </div>
              <Badge tone="info">{cycleSales.length} venda(s)</Badge>
            </div>

            {/* Resumo por Vendedor */}
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="rounded-xl border border-white/5 bg-white/[0.02] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-400">Caio Miranda</span>
                  <Badge tone="info">Principal</Badge>
                </div>
                <p className="text-base font-semibold text-white font-mono mt-1">
                  <CurrencyDisplay value={formatBRL(salesByBarber.caio.total)} />
                </p>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  {salesByBarber.caio.qty} produto(s) vendido(s)
                </p>
              </div>

              <div className="rounded-xl border border-white/5 bg-white/[0.02] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-400">Will Senna</span>
                  <Badge tone="warning">Vendedor</Badge>
                </div>
                <p className="text-base font-semibold text-white font-mono mt-1">
                  <CurrencyDisplay value={formatBRL(salesByBarber.will.total)} />
                </p>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  {salesByBarber.will.qty} produto(s) vendido(s)
                </p>
              </div>
            </div>

            {/* Filtros por Vendedor */}
            <div className="mb-4 flex items-center gap-1.5 rounded-xl border border-white/5 bg-black/30 p-1 w-full sm:w-fit overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setSalesBarberFilter("todos")}
                className={`flex-1 sm:flex-initial rounded-lg px-3 py-1.5 text-xs font-medium transition-colors text-center ${
                  salesBarberFilter === "todos"
                    ? "bg-army-600 text-white shadow"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Todos ({cycleSales.length})
              </button>
              <button
                type="button"
                onClick={() => setSalesBarberFilter("senna")}
                className={`flex-1 sm:flex-initial rounded-lg px-3 py-1.5 text-xs font-medium transition-colors text-center ${
                  salesBarberFilter === "senna"
                    ? "bg-army-600 text-white shadow"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Caio Miranda ({cycleSales.filter((s) => (s.barberId || "senna") !== "barber-2").length})
              </button>
              {cycleSales.some((s) => s.barberId === "barber-2") && (
                <button
                  type="button"
                  onClick={() => setSalesBarberFilter("barber-2")}
                  className={`flex-1 sm:flex-initial rounded-lg px-3 py-1.5 text-xs font-medium transition-colors text-center ${
                    salesBarberFilter === "barber-2"
                      ? "bg-army-600 text-white shadow"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Will Senna ({cycleSales.filter((s) => s.barberId === "barber-2").length})
                </button>
              )}
            </div>

            {filteredCycleSales.length === 0 ? (
              <p className="text-xs text-zinc-500 py-2">
                Nenhuma venda registrada para este filtro até o momento.
              </p>
            ) : (
              <div className="max-h-64 overflow-y-auto pr-1">
                <ul className="divide-y divide-white/5 text-xs">
                  {filteredCycleSales.map((sale) => {
                    const prod = productMap.get(sale.productId);
                    const prodName = prod?.name ?? "Produto";
                    const isWill = sale.barberId === "barber-2";
                    const sellerName = isWill ? "Will Senna" : "Caio Miranda";
                    const totalSale = sale.unitPrice * sale.quantity;
                    const profitSale = (sale.unitPrice - sale.unitCost) * sale.quantity;

                    return (
                      <li
                        key={sale.id}
                        className="flex items-center justify-between py-2.5 hover:bg-white/[0.02] gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-medium text-white truncate">
                              {prodName}
                            </p>
                            <Badge tone={isWill ? "warning" : "info"}>
                              {sellerName}
                            </Badge>
                          </div>
                          <p className="text-zinc-500 truncate mt-0.5">
                            {sale.quantity}x a {formatBRL(sale.unitPrice)} ·{" "}
                            {formatISODate(sale.soldAt.slice(0, 10))}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-semibold text-white font-mono">
                            {formatBRL(totalSale)}
                          </p>
                          <p className="text-[10px] text-emerald-400 font-mono">
                            Lucro: +{formatBRL(profitSale)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

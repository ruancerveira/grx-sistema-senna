import type { Appointment, Client, Expense, Plan, Product, Sale, Subscription } from "@/lib/types";
import { formatISODate, formatMonthKey, monthKeyOf, shiftMonthKey } from "@/lib/utils";

/**
 * Camada de cálculo financeiro: funções puras, sem efeitos colaterais.
 * Toda a aba Financeira e a Visão Geral derivam destes cálculos,
 * garantindo isolamento estrito entre Barbearia (Cortes & Planos) e Senna Shop.
 */

export interface MonthlyFinance {
  readonly monthKey: string;
  /** Receita de cortes concluídos no mês (valor cobrado, não a tabela) */
  readonly serviceRevenue: number;
  /** Cortes concluídos no mês */
  readonly completedCuts: number;
  /** Cortes concluídos com cortesia (R$ 0) */
  readonly courtesyCount: number;
  /** Soma (tabela − cobrado) nos cortes com desconto */
  readonly discountAmount: number;
  /** Receita bruta do Senna Shop / produtos no mês */
  readonly drinkRevenue: number;
  /** Custo das mercadorias vendidas do Senna Shop no mês */
  readonly drinkCost: number;
  /** Lucro líquido do Senna Shop (venda - custo) */
  readonly drinkProfit: number;
  /** Receita recorrente de planos (Mercado Pago + clientes cadastrados com plano ativo via PIX) */
  readonly planRevenue: number;
  readonly fixedExpenses: number;
  readonly variableExpenses: number;
  readonly totalExpenses: number;
  /** Receita consolidada geral (Cortes + Planos + Senna Shop) */
  readonly totalRevenue: number;
  /** Lucro líquido consolidado geral */
  readonly netProfit: number;
  /** Receita exclusiva da barbearia (Cortes + Planos) */
  readonly barberRevenue: number;
  /** Lucro líquido exclusivo da barbearia (Cortes + Planos - Despesas Operacionais) */
  readonly barberNetProfit: number;
}

interface FinanceSources {
  readonly appointments: Appointment[];
  readonly sales: Sale[];
  readonly expenses: Expense[];
  readonly clients: Client[];
  readonly plans: Plan[];
  readonly subscriptions?: Subscription[];
}

export function computeMonthlyFinance(sources: FinanceSources, monthKey: string): MonthlyFinance {
  const completedCuts = sources.appointments.filter(
    (a) => a.status === "concluido" && monthKeyOf(a.date) === monthKey,
  );
  const serviceRevenue = completedCuts.reduce((sum, a) => sum + (a.netPrice ?? a.price), 0);
  const courtesyCount = completedCuts.filter(
    (a) => a.priceKind === "cortesia" || a.price <= 0,
  ).length;
  const discountAmount = completedCuts
    .filter((a) => a.priceKind === "desconto")
    .reduce((sum, a) => sum + Math.max(0, a.listPrice - a.price), 0);

  const monthSales = sources.sales.filter((s) => monthKeyOf(s.soldAt.slice(0, 10)) === monthKey);
  const drinkRevenue = monthSales.reduce((sum, s) => sum + (s.netPrice ?? (s.unitPrice * s.quantity)), 0);
  const drinkCost = monthSales.reduce((sum, s) => sum + s.unitCost * s.quantity, 0);
  const drinkProfit = drinkRevenue - drinkCost;

  const activePlanPrices = new Map<string, number>(
    sources.plans.filter((p) => p.active).map((p) => [p.id, p.price]),
  );

  // Consolidação de assinaturas: Mercado Pago + Clientes com plano associado (PIX/manual)
  const activeSubscriptions = (sources.subscriptions ?? []).filter(
    (s) => s.status === "active",
  );
  const mpPayerEmails = new Set(
    activeSubscriptions
      .map((s) => s.customerEmail?.toLowerCase().trim())
      .filter((e): e is string => Boolean(e && e.length > 0)),
  );

  // Soma assinaturas do MP
  const mpRevenue = activeSubscriptions.reduce((sum, s) => sum + s.amount, 0);

  // Soma clientes manuais/PIX (que não tenham sido faturados online via MP)
  const manualPlanRevenue = sources.clients.reduce((sum, client) => {
    if (client.planId === null) return sum;
    const planPrice = activePlanPrices.get(client.planId);
    if (planPrice === undefined) return sum;

    const clientEmail = client.email?.toLowerCase().trim();
    if (clientEmail && mpPayerEmails.has(clientEmail)) {
      // Já computado no MP
      return sum;
    }
    const price = client.defaultPrice > 0 ? client.defaultPrice : planPrice;
    return sum + price;
  }, 0);

  const planRevenue = mpRevenue + manualPlanRevenue;

  // Despesas recorrentes valem em todos os meses a partir do mês de lançamento.
  // Despesas pontuais valem apenas no mês exato.
  const monthExpenses = sources.expenses.filter(
    (e) => (e.recurring && monthKeyOf(e.date) <= monthKey) || (!e.recurring && monthKeyOf(e.date) === monthKey),
  );
  const fixedExpenses = monthExpenses
    .filter((e) => e.kind === "fixa")
    .reduce((sum, e) => sum + e.amount, 0);
  const variableExpenses = monthExpenses
    .filter((e) => e.kind === "variavel")
    .reduce((sum, e) => sum + e.amount, 0);
  const totalExpenses = fixedExpenses + variableExpenses;

  // Barbearia (Cortes + Planos)
  const barberRevenue = serviceRevenue + planRevenue;
  const barberNetProfit = barberRevenue - totalExpenses;

  // Total Geral Consolidado
  const totalRevenue = barberRevenue + drinkRevenue;
  const netProfit = totalRevenue - totalExpenses - drinkCost;

  return {
    monthKey,
    serviceRevenue,
    completedCuts: completedCuts.length,
    courtesyCount,
    discountAmount,
    drinkRevenue,
    drinkCost,
    drinkProfit,
    planRevenue,
    fixedExpenses,
    variableExpenses,
    totalExpenses,
    totalRevenue,
    netProfit,
    barberRevenue,
    barberNetProfit,
  };
}

export interface RevenueSummary {
  readonly daily: number;
  readonly weekly: number;
  readonly monthly: number;
}

export function computeRevenueSummary(sources: FinanceSources, todayIso: string): RevenueSummary {
  const monthKey = monthKeyOf(todayIso);
  const todayDateObj = new Date(todayIso + "T00:00:00");
  
  // Últimos 7 dias incluindo hoje
  const sevenDaysAgoObj = new Date(todayDateObj);
  sevenDaysAgoObj.setDate(sevenDaysAgoObj.getDate() - 6);
  const sevenDaysAgoIso = sevenDaysAgoObj.toISOString().slice(0, 10);

  const completedCuts = sources.appointments.filter((a) => a.status === "concluido");
  const monthSales = sources.sales;
  
  // Diário
  const cutsDay = completedCuts.filter((a) => a.date === todayIso);
  const salesDay = monthSales.filter((s) => s.soldAt.slice(0, 10) === todayIso);
  const daily = cutsDay.reduce((sum, a) => sum + (a.netPrice ?? a.price), 0) + salesDay.reduce((sum, s) => sum + (s.netPrice ?? (s.unitPrice * s.quantity)), 0);

  // Semanal (últimos 7 dias)
  const cutsWeek = completedCuts.filter((a) => a.date >= sevenDaysAgoIso && a.date <= todayIso);
  const salesWeek = monthSales.filter((s) => {
    const d = s.soldAt.slice(0, 10);
    return d >= sevenDaysAgoIso && d <= todayIso;
  });
  const weekly = cutsWeek.reduce((sum, a) => sum + (a.netPrice ?? a.price), 0) + salesWeek.reduce((sum, s) => sum + (s.netPrice ?? (s.unitPrice * s.quantity)), 0);

  // Mensal (Pega o total consolidado do mês, incluindo planos)
  const monthlyFinance = computeMonthlyFinance(sources, monthKey);
  const monthly = monthlyFinance.totalRevenue;

  return { daily, weekly, monthly };
}

export interface FinanceTrendPoint {
  readonly label: string;
  readonly receita: number;
  readonly gastos: number;
  readonly lucro: number;
}

/** Série histórica dos últimos N meses com suporte a escopo. */
export function computeFinanceTrend(
  sources: FinanceSources,
  referenceMonth: string,
  months: number,
  scope: "barber" | "shop" | "all" = "barber",
): FinanceTrendPoint[] {
  const points: FinanceTrendPoint[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const key = shiftMonthKey(referenceMonth, -i);
    const finance = computeMonthlyFinance(sources, key);
    const label = formatMonthKey(key).slice(0, 3) + "/" + key.slice(2, 4);

    if (scope === "barber") {
      points.push({
        label,
        receita: Number(finance.barberRevenue.toFixed(2)),
        gastos: Number(finance.totalExpenses.toFixed(2)),
        lucro: Number(finance.barberNetProfit.toFixed(2)),
      });
    } else if (scope === "shop") {
      points.push({
        label,
        receita: Number(finance.drinkRevenue.toFixed(2)),
        gastos: Number(finance.drinkCost.toFixed(2)),
        lucro: Number(finance.drinkProfit.toFixed(2)),
      });
    } else {
      points.push({
        label,
        receita: Number(finance.totalRevenue.toFixed(2)),
        gastos: Number((finance.totalExpenses + finance.drinkCost).toFixed(2)),
        lucro: Number(finance.netProfit.toFixed(2)),
      });
    }
  }
  return points;
}

export interface RevenueSlice {
  readonly name: string;
  readonly value: number;
}

export function computeRevenueBreakdown(finance: MonthlyFinance): RevenueSlice[] {
  return [
    { name: "Cortes", value: Number(finance.serviceRevenue.toFixed(2)) },
    { name: "Planos", value: Number(finance.planRevenue.toFixed(2)) },
    { name: "Senna Shop", value: Number(finance.drinkRevenue.toFixed(2)) },
  ].filter((slice) => slice.value > 0);
}

export function computeBarberRevenueBreakdown(finance: MonthlyFinance): RevenueSlice[] {
  return [
    { name: "Cortes", value: Number(finance.serviceRevenue.toFixed(2)) },
    { name: "Planos", value: Number(finance.planRevenue.toFixed(2)) },
  ].filter((slice) => slice.value > 0);
}

export function isShopExpense(expense: Pick<Expense, "category" | "description">): boolean {
  const cat = expense.category.toLowerCase();
  const desc = expense.description.toLowerCase();
  return (
    cat.includes("shop") ||
    cat.includes("estoque") ||
    cat.includes("bebida") ||
    cat.includes("produto") ||
    cat.includes("cosmético") ||
    desc.includes("shop") ||
    desc.includes("bebida") ||
    desc.includes("produto") ||
    desc.includes("cosmético")
  );
}

export function isRestockExpense(expense: Pick<Expense, "category" | "description">): boolean {
  const cat = expense.category.toLowerCase();
  const desc = expense.description.toLowerCase();
  return (
    cat.includes("estoque") ||
    cat.includes("reposi") ||
    desc.includes("reposi") ||
    desc.includes("estoque") ||
    isShopExpense(expense)
  );
}

export function getLatestRestockExpense(
  expenses: Expense[],
  monthKey?: string,
): Expense | null {
  const restockExpenses = expenses.filter(isRestockExpense);

  if (monthKey) {
    // 1. Prioriza a última despesa de reposição no mês selecionado
    const monthRestocks = restockExpenses.filter(
      (e) => monthKeyOf(e.date) === monthKey,
    );
    if (monthRestocks.length > 0) {
      return [...monthRestocks].sort(
        (a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
      )[0];
    }

    // 2. Se não houver no mês, busca a última reposição registrada até o mês selecionado
    const historicalRestocks = restockExpenses.filter(
      (e) => monthKeyOf(e.date) <= monthKey,
    );
    if (historicalRestocks.length > 0) {
      return [...historicalRestocks].sort(
        (a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
      )[0];
    }
  }

  // 3. Fallback: última despesa de reposição globalmente cadastrada
  if (restockExpenses.length > 0) {
    return [...restockExpenses].sort(
      (a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
    )[0];
  }

  return null;
}

export function computeShopProductBreakdown(
  sales: Sale[],
  products: Product[],
  monthKey: string,
): RevenueSlice[] {
  const monthSales = sales.filter((s) => monthKeyOf(s.soldAt.slice(0, 10)) === monthKey);
  const map = new Map<string, number>();
  const productMap = new Map(products.map((p) => [p.id, p.name]));

  for (const sale of monthSales) {
    const name = productMap.get(sale.productId) ?? "Outros Produtos";
    const total = sale.unitPrice * sale.quantity;
    map.set(name, (map.get(name) ?? 0) + total);
  }

  return Array.from(map.entries())
    .map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }))
    .sort((a, b) => b.value - a.value);
}

export interface ShopCycle {
  readonly id: string;
  readonly name: string;
  readonly startDate: string;
  readonly endDate: string | null;
  readonly isActive: boolean;
  readonly baseExpense: Expense | null;
  readonly additionalExpenses: Expense[];
  readonly baseCost: number;
  readonly additionalCost: number;
  readonly totalCycleCost: number;
  readonly sales: Sale[];
  readonly revenue: number;
  readonly totalUnitsSold: number;
  readonly averageTicket: number;
  readonly netProfit: number;
  readonly netMarginPercent: number;
  readonly recoveryPercent: number;
}

export function computeShopCycles(
  sales: Sale[],
  products: Product[],
  expenses: Expense[],
  categoryFilter?: "produto" | "bebida",
): ShopCycle[] {
  // Filter sales based on product category if specified
  const filteredSales = categoryFilter
    ? sales.filter((s) => {
        const p = products.find((prod) => prod.id === s.productId);
        return p?.category === categoryFilter;
      })
    : sales;

  // Filter expenses based on category if specified
  const filteredExpenses = expenses.filter((e) => {
    if (!isShopExpense(e)) return false;
    if (!categoryFilter) return true;
    
    const cat = e.category.toLowerCase();
    const desc = e.description.toLowerCase();
    
    if (categoryFilter === "bebida") {
      return cat.includes("bebida") || cat.includes("estoque") || desc.includes("bebida") || desc.includes("estoque");
    } else {
      return cat.includes("produto") || desc.includes("produto") || desc.includes("cosmético");
    }
  });

  // Despesas base que inauguram um novo ciclo
  const baseExpenses = filteredExpenses
    .filter(
      (e) =>
        e.category === "Senna Shop / Estoque" ||
        e.category === "Senna Shop / Bebidas" ||
        e.category === "Senna Shop / Produtos" ||
        e.category.toLowerCase().includes("estoque") ||
        isRestockExpense(e)
    )
    .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));

  if (baseExpenses.length === 0) {
    const anyShopExpense = filteredExpenses.sort((a, b) => a.date.localeCompare(b.date))[0];
    if (anyShopExpense) {
      baseExpenses.push(anyShopExpense);
    }
  }

  if (baseExpenses.length === 0) {
    const totalRevenue = filteredSales.reduce((sum, s) => sum + s.unitPrice * s.quantity, 0);
    const totalUnits = filteredSales.reduce((sum, s) => sum + s.quantity, 0);
    const cost = filteredSales.reduce((sum, s) => sum + s.unitCost * s.quantity, 0);
    return [
      {
        id: "default-cycle",
        name: "Ciclo Ativo",
        startDate: filteredSales[0]?.soldAt.slice(0, 10) ?? "2026-01-01",
        endDate: null,
        isActive: true,
        baseExpense: null,
        additionalExpenses: [],
        baseCost: 0,
        additionalCost: 0,
        totalCycleCost: cost,
        sales: filteredSales,
        revenue: totalRevenue,
        totalUnitsSold: totalUnits,
        averageTicket: filteredSales.length > 0 ? totalRevenue / filteredSales.length : 0,
        netProfit: totalRevenue - cost,
        netMarginPercent: totalRevenue > 0 ? ((totalRevenue - cost) / totalRevenue) * 100 : 0,
        recoveryPercent: cost > 0 ? (totalRevenue / cost) * 100 : 100,
      },
    ];
  }

  const cycles: ShopCycle[] = [];

  for (let i = 0; i < baseExpenses.length; i++) {
    const currentBase = baseExpenses[i];
    const nextBase = baseExpenses[i + 1] ?? null;
    const isLatest = i === baseExpenses.length - 1;

    const startDate = currentBase.date;
    const endDate = nextBase ? nextBase.date : null;

    // Vendas pertencentes a este ciclo (a partir do marco zero até a próxima despesa marco)
    const cycleSales = filteredSales.filter((s) => {
      const saleDate = s.soldAt.slice(0, 10);
      if (endDate) {
        return saleDate >= startDate && saleDate < endDate;
      }
      return saleDate >= startDate;
    });

    // Despesas adicionais acumuladas neste ciclo
    const cycleAdditionalExpenses = filteredExpenses.filter((e) => {
      if (e.id === currentBase.id) return false;
      if (baseExpenses.some((b) => b.id === e.id)) return false;

      if (endDate) {
        return e.date >= startDate && e.date < endDate;
      }
      return e.date >= startDate;
    });

    const revenue = cycleSales.reduce((sum, s) => sum + s.unitPrice * s.quantity, 0);
    const totalUnitsSold = cycleSales.reduce((sum, s) => sum + s.quantity, 0);
    const averageTicket = cycleSales.length > 0 ? revenue / cycleSales.length : 0;

    const baseCost = currentBase.amount;
    const additionalCost = cycleAdditionalExpenses.reduce((sum, e) => sum + e.amount, 0);
    const totalCycleCost = baseCost + additionalCost;

    const netProfit = revenue - totalCycleCost;
    const netMarginPercent = revenue > 0 ? (netProfit / revenue) * 100 : 0;
    const recoveryPercent = totalCycleCost > 0 ? (revenue / totalCycleCost) * 100 : 100;

    const cycleNumber = i + 1;
    const name = `Ciclo #${cycleNumber} · Início ${formatISODate(startDate)}`;

    cycles.push({
      id: currentBase.id,
      name,
      startDate,
      endDate,
      isActive: isLatest,
      baseExpense: currentBase,
      additionalExpenses: cycleAdditionalExpenses,
      baseCost,
      additionalCost,
      totalCycleCost,
      sales: cycleSales,
      revenue,
      totalUnitsSold,
      averageTicket,
      netProfit,
      netMarginPercent,
      recoveryPercent,
    });
  }

  return cycles.reverse();
}

export interface ShopMonthlyFinance {
  readonly monthKey: string;
  readonly totalSalesCount: number;
  readonly totalUnitsSold: number;
  readonly revenue: number;
  readonly cost: number;
  readonly grossProfit: number;
  readonly grossMarginPercent: number;
  readonly fixedExpenses: number;
  readonly variableExpenses: number;
  readonly operationalExpenses: number;
  readonly netProfit: number;
  readonly netMarginPercent: number;
  readonly averageTicket: number;
  readonly currentStockCost: number;
  readonly currentStockPotential: number;
  readonly latestRestockExpense: Expense | null;
  readonly restockCost: number;
  readonly activeCycle: ShopCycle;
  readonly allCycles: ShopCycle[];
}

export function computeShopMonthlyFinance(
  sales: Sale[],
  products: Product[],
  expenses: Expense[],
  monthKey: string,
): ShopMonthlyFinance {
  const cycles = computeShopCycles(sales, products, expenses);
  const activeCycle = cycles[0];

  // Métricas do ciclo ativo contínuo
  const totalUnitsSold = activeCycle.totalUnitsSold;
  const revenue = activeCycle.revenue;
  const cost = activeCycle.sales.reduce((sum, s) => sum + s.unitCost * s.quantity, 0);
  const grossProfit = revenue - cost;
  const grossMarginPercent = revenue > 0 ? (grossProfit / revenue) * 100 : 0;
  const averageTicket = activeCycle.averageTicket;

  const operationalExpenses = activeCycle.totalCycleCost;
  const fixedExpenses = 0;
  const variableExpenses = activeCycle.totalCycleCost;

  const latestRestockExpense = activeCycle.baseExpense;
  const restockCost = activeCycle.totalCycleCost;
  const netProfit = activeCycle.netProfit;
  const netMarginPercent = activeCycle.netMarginPercent;

  const currentStockCost = products.reduce((sum, p) => sum + p.costPrice * p.stock, 0);
  const currentStockPotential = products.reduce((sum, p) => sum + p.salePrice * p.stock, 0);

  return {
    monthKey,
    totalSalesCount: activeCycle.sales.length,
    totalUnitsSold,
    revenue,
    cost,
    grossProfit,
    grossMarginPercent,
    fixedExpenses,
    variableExpenses,
    operationalExpenses,
    netProfit,
    netMarginPercent,
    averageTicket,
    currentStockCost,
    currentStockPotential,
    latestRestockExpense,
    restockCost,
    activeCycle,
    allCycles: cycles,
  };
}

export interface BarberMonthlyFinance {
  readonly monthKey: string;
  readonly serviceRevenue: number;
  readonly planRevenue: number;
  readonly barberRevenue: number;
  readonly completedCuts: number;
  readonly courtesyCount: number;
  readonly discountAmount: number;
  readonly fixedExpenses: number;
  readonly variableExpenses: number;
  readonly totalExpenses: number;
  readonly netProfit: number;
}

export function computeBarberMonthlyFinance(
  sources: FinanceSources,
  monthKey: string,
): BarberMonthlyFinance {
  const finance = computeMonthlyFinance(sources, monthKey);
  const monthExpenses = sources.expenses.filter(
    (e) =>
      ((e.recurring && monthKeyOf(e.date) <= monthKey) || (!e.recurring && monthKeyOf(e.date) === monthKey)) &&
      !isShopExpense(e),
  );

  const fixedExpenses = monthExpenses
    .filter((e) => e.kind === "fixa")
    .reduce((sum, e) => sum + e.amount, 0);
  const variableExpenses = monthExpenses
    .filter((e) => e.kind === "variavel")
    .reduce((sum, e) => sum + e.amount, 0);
  const totalExpenses = fixedExpenses + variableExpenses;
  const netProfit = finance.barberRevenue - totalExpenses;

  return {
    monthKey,
    serviceRevenue: finance.serviceRevenue,
    planRevenue: finance.planRevenue,
    barberRevenue: finance.barberRevenue,
    completedCuts: finance.completedCuts,
    courtesyCount: finance.courtesyCount,
    discountAmount: finance.discountAmount,
    fixedExpenses,
    variableExpenses,
    totalExpenses,
    netProfit,
  };
}


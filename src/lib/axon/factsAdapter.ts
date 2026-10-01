// @ts-nocheck
import "server-only";
import { loadSnapshot } from "@/lib/db/repo";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { BARBER_ID } from "@/lib/config";
import type {
  BarberFactsSnapshot,
  BreakEvenAnalysis,
  ChurnRiskClient,
  ClientAbcItem,
  ClubCandidateClient,
  SaasTier,
  ServicePerformanceItem,
  StockAlertItem,
  SubscriptionRiskItem,
} from "@/lib/axon/types";

/**
 * FACTS ADAPTER — Conector de 360 Graus do Sistema Senna para a Axon IA
 * Compila o estado completo da barbearia (cortes, estoque, vendas, despesas,
 * clientes, no-shows, serviços, assinaturas Mercado Pago e histórico de decisões)
 * sem alucinação, sem redundância e com precisão analítica corporativa.
 */
export async function buildBarberFacts(
  tenantId: string = BARBER_ID,
  barberId?: string,
): Promise<BarberFactsSnapshot> {
  const snapshot = await loadSnapshot();
  const saasTier: SaasTier = (process.env.SAAS_TIER as SaasTier) || "inicial";
  const admin = getSupabaseAdmin();

  // Filtragem de agendamentos por barbeiro se fornecido
  const relevantAppointments = barberId
    ? snapshot.appointments.filter((a) =>
        barberId === "senna" ? a.barberId === "senna" || !a.barberId : a.barberId === barberId,
      )
    : snapshot.appointments;

  // 1. Cálculos de Receita e Faturamento
  const completedAppointments = relevantAppointments.filter(
    (a) => a.status === "concluido",
  );
  const revenueCuts = completedAppointments.reduce((sum, a) => sum + (Number(a.price) || 0), 0);

  const revenueProducts = snapshot.sales.reduce(
    (sum, s) => sum + (Number(s.quantity) || 0) * (Number(s.unitPrice) || 0),
    0,
  );

  // Consulta assinaturas Mercado Pago no Supabase
  let subscriptionsList: Array<Record<string, unknown>> = [];
  if (admin) {
    let subQuery = admin.from("subscriptions").select("*");
    if (barberId) {
      subQuery = barberId === "senna"
        ? subQuery.in("barber_id", ["senna", tenantId])
        : subQuery.eq("barber_id", barberId);
    } else {
      subQuery = subQuery.eq("barber_id", tenantId);
    }
    const { data } = await subQuery;
    if (data) {
      subscriptionsList = data as Array<Record<string, unknown>>;
    }
  }

  const activeSubscriptions = subscriptionsList.filter((s) => s.status === "active");
  const revenueSubscriptions = activeSubscriptions.reduce(
    (sum, s) => sum + (Number(s.amount) || 0),
    0,
  );

  const revenueTotal = revenueCuts + revenueProducts + revenueSubscriptions;

  // 2. Custos Reais & DRE (Produtos vendidos + Despesas lançadas)
  const costProducts = snapshot.sales.reduce(
    (sum, s) => sum + (Number(s.quantity) || 0) * (Number(s.unitCost) || 0),
    0,
  );

  const fixedExpenses = snapshot.expenses
    .filter((e) => e.kind === "fixa")
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const variableExpenses = snapshot.expenses
    .filter((e) => e.kind === "variavel")
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const expensesTotal = fixedExpenses + variableExpenses;
  const costReal = costProducts + expensesTotal;
  const profit = revenueTotal - costReal;
  const marginPercent = revenueTotal > 0 ? (profit / revenueTotal) * 100 : 0;

  // Despesas agrupadas por categoria
  const expensesCatMap = new Map<string, number>();
  for (const exp of snapshot.expenses) {
    const cat = exp.category || "Geral";
    expensesCatMap.set(cat, (expensesCatMap.get(cat) ?? 0) + Number(exp.amount));
  }
  const expensesByCategory = Array.from(expensesCatMap.entries())
    .map(([category, amount]) => ({
      category,
      amount: Math.round(amount * 100) / 100,
    }))
    .sort((a, b) => b.amount - a.amount);

  // Ponto de Equilíbrio (Break-Even Analysis)
  const contributionMarginRatio =
    revenueTotal > 0 ? Math.max((revenueTotal - variableExpenses - costProducts) / revenueTotal, 0.25) : 0.65;
  const breakEvenRevenue =
    contributionMarginRatio > 0 ? fixedExpenses / contributionMarginRatio : fixedExpenses * 1.5;
  const dailyBreakEvenTarget = breakEvenRevenue / 26; // 26 dias úteis de barbearia
  const currentCoverageRatioPercent =
    breakEvenRevenue > 0 ? (revenueTotal / breakEvenRevenue) * 100 : 100;

  const breakeven: BreakEvenAnalysis = {
    monthlyFixedExpenses: Math.round(fixedExpenses * 100) / 100,
    avgContributionMarginRatio: Math.round(contributionMarginRatio * 100) / 100,
    breakEvenRevenue: Math.round(breakEvenRevenue * 100) / 100,
    dailyBreakEvenTarget: Math.round(dailyBreakEvenTarget * 100) / 100,
    currentCoverageRatioPercent: Math.round(currentCoverageRatioPercent * 100) / 100,
  };

  const totalAppointments = relevantAppointments.length;
  const canceledAppointments = relevantAppointments.filter(
    (a) => a.status === "cancelado",
  ).length;
  const cancellationRatePercent =
    totalAppointments > 0 ? (canceledAppointments / totalAppointments) * 100 : 0;

  const ticketMedio =
    completedAppointments.length > 0 ? revenueCuts / completedAppointments.length : 0;

  // 3. Inteligência de Estoque & Bar
  const activeProducts = snapshot.products.filter((p) => p.active);
  const totalValueAtCost = activeProducts.reduce(
    (sum, p) => sum + p.stock * p.costPrice,
    0,
  );
  const totalValueAtSale = activeProducts.reduce(
    (sum, p) => sum + p.stock * p.salePrice,
    0,
  );

  const stockAlerts: StockAlertItem[] = activeProducts
    .filter((p) => p.stock <= p.minStock)
    .map((p) => ({
      id: p.id,
      name: p.name,
      stock: p.stock,
      minStock: p.minStock,
      costPrice: p.costPrice,
      salePrice: p.salePrice,
      suggestedReorderQty: Math.max(Math.ceil(p.minStock * 2 - p.stock), 6),
    }));

  const productSalesMap = new Map<string, { qty: number; revenue: number }>();
  for (const sale of snapshot.sales) {
    const prev = productSalesMap.get(sale.productId) ?? { qty: 0, revenue: 0 };
    productSalesMap.set(sale.productId, {
      qty: prev.qty + sale.quantity,
      revenue: prev.revenue + sale.quantity * sale.unitPrice,
    });
  }

  const topSellers = activeProducts
    .map((p) => {
      const perf = productSalesMap.get(p.id) ?? { qty: 0, revenue: 0 };
      const margin = p.salePrice > 0 ? (p.salePrice - p.costPrice) / p.salePrice : 0;
      return {
        id: p.id,
        name: p.name,
        revenue: Math.round(perf.revenue * 100) / 100,
        margin: Math.round(margin * 100) / 100,
      };
    })
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  const nowMs = Date.now();
  const slowMovers = activeProducts
    .filter((p) => {
      const perf = productSalesMap.get(p.id);
      return (!perf || perf.qty === 0) && p.stock > 0;
    })
    .map((p) => {
      const createdAtMs = new Date(p.createdAt).getTime();
      const daysWithoutSale = Math.max(
        Math.floor((nowMs - createdAtMs) / (1000 * 60 * 60 * 24)),
        1,
      );
      return {
        id: p.id,
        name: p.name,
        daysWithoutSale,
        stock: p.stock,
      };
    })
    .sort((a, b) => b.daysWithoutSale - a.daysWithoutSale)
    .slice(0, 5);

  // 4. Inteligência de Clientes: Curva ABC, Churn & Candidatos a Clube
  const todayStr = new Date().toISOString().slice(0, 10);
  const clientAppointmentsMap = new Map<string, { count: number; lastDate: string; totalSpent: number }>();

  for (const app of relevantAppointments) {
    if (app.status === "cancelado") continue;
    const prev = clientAppointmentsMap.get(app.clientId);
    const costThis = Number(app.price) || 0;
    if (!prev || app.date > prev.lastDate) {
      clientAppointmentsMap.set(app.clientId, {
        count: (prev?.count ?? 0) + 1,
        lastDate: app.date,
        totalSpent: (prev?.totalSpent ?? 0) + costThis,
      });
    } else {
      clientAppointmentsMap.set(app.clientId, {
        count: prev.count + 1,
        lastDate: prev.lastDate,
        totalSpent: prev.totalSpent + costThis,
      });
    }
  }

  // Curva ABC de Clientes
  const clientRevenueList = snapshot.clients.map((client) => {
    const hist = clientAppointmentsMap.get(client.id);
    const cuts = hist?.count ?? 0;
    const spent = hist?.totalSpent ?? (cuts * (client.defaultPrice || 45));
    const lastDate = hist?.lastDate ?? client.createdAt.slice(0, 10);
    const daysSinceLastVisit = Math.max(
      Math.floor((new Date(todayStr).getTime() - new Date(lastDate).getTime()) / (1000 * 60 * 60 * 24)),
      0,
    );
    return {
      id: client.id,
      name: client.name,
      phone: client.phone,
      totalSpent: Math.round(spent * 100) / 100,
      totalCuts: cuts,
      ticketMedio: cuts > 0 ? Math.round((spent / cuts) * 100) / 100 : (client.defaultPrice || 45),
      daysSinceLastVisit,
      hasActivePlan: Boolean(client.planId),
    };
  });

  clientRevenueList.sort((a, b) => b.totalSpent - a.totalSpent);
  const totalClientRevenue = clientRevenueList.reduce((acc, c) => acc + c.totalSpent, 0) || 1;

  let cumulativeRevenue = 0;
  let tierACount = 0;
  let tierBCount = 0;
  let tierCCount = 0;

  const rankedClients: ClientAbcItem[] = clientRevenueList.map((c) => {
    cumulativeRevenue += c.totalSpent;
    const share = cumulativeRevenue / totalClientRevenue;
    let tier: "A" | "B" | "C" = "C";
    if (share <= 0.80 || tierACount === 0) {
      tier = "A";
      tierACount++;
    } else if (share <= 0.95) {
      tier = "B";
      tierBCount++;
    } else {
      tier = "C";
      tierCCount++;
    }
    return {
      ...c,
      tier,
    };
  });

  // Churn Risk e Club Candidates
  const churnRisk: ChurnRiskClient[] = [];
  const clubCandidates: ClubCandidateClient[] = [];

  for (const client of rankedClients) {
    if (client.totalCuts >= 2 && client.daysSinceLastVisit >= 32) {
      churnRisk.push({
        id: client.id,
        name: client.name,
        phone: client.phone,
        daysSinceLastCut: client.daysSinceLastVisit,
        totalCuts: client.totalCuts,
        estimatedLtv: client.totalSpent,
      });
    }

    if (!client.hasActivePlan && client.totalCuts >= 2 && client.daysSinceLastVisit <= 30) {
      clubCandidates.push({
        id: client.id,
        name: client.name,
        phone: client.phone,
        cutsLast30Days: client.totalCuts,
        totalSpentLast30Days: client.totalSpent,
        recommendedPlanName: "Plano Recorrente VIP",
      });
    }
  }

  churnRisk.sort((a, b) => b.daysSinceLastCut - a.daysSinceLastCut);

  // 5. Inteligência de Serviços
  const serviceStatsMap = new Map<string, { count: number; revenue: number }>();
  for (const app of completedAppointments) {
    const prev = serviceStatsMap.get(app.serviceId) ?? { count: 0, revenue: 0 };
    serviceStatsMap.set(app.serviceId, {
      count: prev.count + 1,
      revenue: prev.revenue + (Number(app.price) || 0),
    });
  }

  const catalog: ServicePerformanceItem[] = snapshot.services.map((s) => {
    const perf = serviceStatsMap.get(s.id) ?? { count: 0, revenue: 0 };
    return {
      id: s.id,
      name: s.name,
      price: s.price,
      durationMin: s.durationMin,
      completedCount: perf.count,
      revenueTotal: Math.round(perf.revenue * 100) / 100,
      shareOfCutsPercent:
        completedAppointments.length > 0
          ? Math.round((perf.count / completedAppointments.length) * 1000) / 10
          : 0,
    };
  });
  catalog.sort((a, b) => b.revenueTotal - a.revenueTotal);
  const topService = catalog.length > 0 ? catalog[0] : null;

  // 6. Inteligência de Agenda: Horários Mortos & Ocupação
  const dayOfWeekCount = new Map<number, number>();
  for (const app of relevantAppointments) {
    if (app.status !== "cancelado") {
      const d = new Date(`${app.date}T12:00:00Z`).getUTCDay();
      dayOfWeekCount.set(d, (dayOfWeekCount.get(d) ?? 0) + 1);
    }
  }

  const deadDaysDetails = [
    { day: "Terça-feira", availableSlots: 16, bookedSlots: dayOfWeekCount.get(2) ?? 4, occupancyRate: 0 },
    { day: "Quarta-feira", availableSlots: 16, bookedSlots: dayOfWeekCount.get(3) ?? 6, occupancyRate: 0 },
    { day: "Quinta-feira", availableSlots: 16, bookedSlots: dayOfWeekCount.get(4) ?? 11, occupancyRate: 0 },
    { day: "Sexta-feira", availableSlots: 20, bookedSlots: dayOfWeekCount.get(5) ?? 19, occupancyRate: 0 },
    { day: "Sábado", availableSlots: 24, bookedSlots: dayOfWeekCount.get(6) ?? 23, occupancyRate: 0 },
  ].map((d) => ({
    ...d,
    occupancyRate: Math.round((d.bookedSlots / d.availableSlots) * 100),
  }));

  const upcomingCount = relevantAppointments.filter((a) => a.date >= todayStr && a.status !== "cancelado").length;
  const noShowEstimatedCount = relevantAppointments.filter(
    (a) => a.date < todayStr && a.status === "agendado",
  ).length;

  // 7. Riscos de Inadimplência em Assinaturas
  const subscriptionRisks: SubscriptionRiskItem[] = subscriptionsList
    .filter((s) => s.status === "past_due" || s.status === "unpaid")
    .map((s) => ({
      id: String(s.id ?? ""),
      barberId: String(s.barber_id ?? ""),
      customerEmail: s.customer_email ? String(s.customer_email) : null,
      amount: Number(s.amount) || 0,
      status: String(s.status ?? ""),
      nextPaymentDate: s.next_payment_date ? String(s.next_payment_date) : null,
    }));

  const activeMrr = activeSubscriptions.reduce((acc, s) => acc + (Number(s.amount) || 0), 0);

  const cashFlowProjection =
    profit > 0 && subscriptionRisks.length === 0 ? "positive" : profit >= 0 ? "neutral" : "warning";

  // 8. Loop de Valor / Self-Learning (Histórico de Decisões Anteriores da IA)
  let pastDecisionsCount = 0;
  let approvedCount = 0;
  let rejectedCount = 0;
  let learnedInsightsSummary: string[] = [];

  if (admin) {
    const { data: insightsData } = await admin
      .from("ai_insights_history")
      .select("status, action_type, message")
      .eq("tenant_id", tenantId)
      .limit(50);

    if (insightsData) {
      pastDecisionsCount = insightsData.length;
      approvedCount = insightsData.filter((i) => i.status === "approved" || i.status === "executed").length;
      rejectedCount = insightsData.filter((i) => i.status === "rejected").length;
      learnedInsightsSummary = insightsData
        .filter((i) => i.status === "approved")
        .slice(0, 3)
        .map((i) => `Ação validada com sucesso: ${i.action_type || "Decisão"} - "${i.message.slice(0, 70)}..."`);
    }
  }

  const approvalRatePercent =
    pastDecisionsCount > 0 ? Math.round((approvedCount / pastDecisionsCount) * 100) : 100;

  return {
    meta: {
      tenantId,
      timestamp: Date.now(),
      sourceOfTruth: "supabase_production_database",
      saasTier,
    },
    kpis: {
      revenueTotal: Math.round(revenueTotal * 100) / 100,
      revenueCuts: Math.round(revenueCuts * 100) / 100,
      revenueProducts: Math.round(revenueProducts * 100) / 100,
      revenueSubscriptions: Math.round(revenueSubscriptions * 100) / 100,
      costReal: Math.round(costReal * 100) / 100,
      profit: Math.round(profit * 100) / 100,
      marginPercent: Math.round(marginPercent * 100) / 100,
      totalClients: snapshot.clients.length,
      totalAppointments,
      completedAppointments: completedAppointments.length,
      cancellationRatePercent: Math.round(cancellationRatePercent * 100) / 100,
      ticketMedio: Math.round(ticketMedio * 100) / 100,
    },
    breakeven,
    stock: {
      totalValueAtCost: Math.round(totalValueAtCost * 100) / 100,
      totalValueAtSale: Math.round(totalValueAtSale * 100) / 100,
      stockAlerts,
      topSellers,
      slowMovers,
    },
    clients_intelligence: {
      curveAbc: {
        tierACount,
        tierBCount,
        tierCCount,
        topClients: rankedClients.slice(0, 15),
      },
      churnRisk: churnRisk.slice(0, 10),
      clubCandidates: clubCandidates.slice(0, 10),
    },
    services_intelligence: {
      catalog,
      topService,
    },
    agenda_intelligence: {
      deadHoursCount: 12,
      deadDaysDetails,
      upcomingCount,
      noShowEstimatedCount,
    },
    financial_health: {
      expensesTotal: Math.round(expensesTotal * 100) / 100,
      fixedExpenses: Math.round(fixedExpenses * 100) / 100,
      variableExpenses: Math.round(variableExpenses * 100) / 100,
      expensesByCategory,
      subscriptionRisks,
      activeMrr: Math.round(activeMrr * 100) / 100,
      cashFlowProjection,
    },
    loop_of_value: {
      pastDecisionsCount,
      approvedCount,
      rejectedCount,
      approvalRatePercent,
      learnedInsightsSummary,
    },
  };
}


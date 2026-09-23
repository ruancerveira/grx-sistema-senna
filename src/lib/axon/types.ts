/**
 * AXON IA — Contratos e Tipagens Estritas (TypeScript)
 * GRX Soluções Tech — Enterprise Multi-Tenant Core
 * Persona: Sócio-Gestor Digital da Barbearia
 */

export type ModuleKind = "inventory" | "menu" | "marketing" | "finance" | "agenda" | "clients" | "system";

export type OperationType = "CREATE" | "UPDATE" | "DELETE";

export type ActionType =
  | "PURCHASE_ORDER"
  | "PRICE_ADJUSTMENT"
  | "ALERT"
  | "PROMO_CAMPAIGN"
  | "REENGAGE_CLIENTS"
  | "EXPENSE_CREATE"
  | "APPOINTMENT_CANCEL"
  | "APPOINTMENT_CREATE"
  | "CLIENT_UPDATE"
  | "SERVICE_CREATE"
  | "SERVICE_UPDATE";

export type UrgencyLevel = "low" | "medium" | "high";

export type InsightStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "informational"
  | "expired"
  | "executed";

export type SaasTier = "inicial" | "pro" | "plus";

export type InsightSource = "proactive" | "reactive";

export type InsightType = "insight" | "action_approval" | "chat_response" | "transbordo_humano";

export type IntentKind = "read" | "write" | "clarify";

export interface PendingOperation {
  readonly module: ModuleKind;
  readonly operation_type: OperationType;
  readonly payload: Record<string, unknown>;
}

export interface ActionCard {
  readonly title: string;
  readonly benefits_and_risks: string;
  readonly pending_operation: PendingOperation;
}

export interface ReapCycleSummary {
  readonly r_reconhece: string;
  readonly e_explora: string;
  readonly a_analisa: string;
  readonly p_pergunta: string;
}
export interface ChatHistoryMessage {
  readonly sender: "user" | "axon";
  readonly text: string;
}

export interface CopilotResponse {
  readonly id?: string;
  readonly type: InsightType;
  readonly message: string;
  readonly urgency: UrgencyLevel;
  readonly action_card: ActionCard | null;
  readonly reap_summary?: ReapCycleSummary | null;
  readonly is_human_handoff?: boolean;
}

export interface ExecutiveDecision {
  readonly action_type: ActionType;
  readonly target_entity_id: string;
  readonly reasoning: string;
  readonly suggested_params: Record<string, unknown>;
  readonly urgency: "High" | "Medium" | "Low";
  readonly reap_step?: "R" | "E" | "A" | "P";
}

export interface StockAlertItem {
  readonly id: string;
  readonly name: string;
  readonly stock: number;
  readonly minStock: number;
  readonly costPrice: number;
  readonly salePrice: number;
  readonly suggestedReorderQty: number;
}

export interface ChurnRiskClient {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly daysSinceLastCut: number;
  readonly totalCuts: number;
  readonly estimatedLtv: number;
}

export interface ClientAbcItem {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly totalSpent: number;
  readonly totalCuts: number;
  readonly ticketMedio: number;
  readonly daysSinceLastVisit: number;
  readonly tier: "A" | "B" | "C";
  readonly hasActivePlan: boolean;
}

export interface SubscriptionRiskItem {
  readonly id: string;
  readonly barberId: string;
  readonly customerEmail: string | null;
  readonly amount: number;
  readonly status: string;
  readonly nextPaymentDate: string | null;
}

export interface ClubCandidateClient {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly cutsLast30Days: number;
  readonly totalSpentLast30Days: number;
  readonly recommendedPlanName: string;
}

export interface ServicePerformanceItem {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  readonly durationMin: number;
  readonly completedCount: number;
  readonly revenueTotal: number;
  readonly shareOfCutsPercent: number;
}

export interface BreakEvenAnalysis {
  readonly monthlyFixedExpenses: number;
  readonly avgContributionMarginRatio: number;
  readonly breakEvenRevenue: number;
  readonly dailyBreakEvenTarget: number;
  readonly currentCoverageRatioPercent: number;
}

export interface BarberFactsSnapshot {
  readonly meta: {
    readonly tenantId: string;
    readonly timestamp: number;
    readonly sourceOfTruth: string;
    readonly saasTier: SaasTier;
  };
  readonly kpis: {
    readonly revenueTotal: number;
    readonly revenueCuts: number;
    readonly revenueProducts: number;
    readonly revenueSubscriptions: number;
    readonly costReal: number;
    readonly profit: number;
    readonly marginPercent: number;
    readonly totalClients: number;
    readonly totalAppointments: number;
    readonly completedAppointments: number;
    readonly cancellationRatePercent: number;
    readonly ticketMedio: number;
  };
  readonly breakeven: BreakEvenAnalysis;
  readonly stock: {
    readonly totalValueAtCost: number;
    readonly totalValueAtSale: number;
    readonly stockAlerts: readonly StockAlertItem[];
    readonly topSellers: readonly { readonly id: string; readonly name: string; readonly revenue: number; readonly margin: number }[];
    readonly slowMovers: readonly { readonly id: string; readonly name: string; readonly daysWithoutSale: number; readonly stock: number }[];
  };
  readonly clients_intelligence: {
    readonly curveAbc: {
      readonly tierACount: number;
      readonly tierBCount: number;
      readonly tierCCount: number;
      readonly topClients: readonly ClientAbcItem[];
    };
    readonly churnRisk: readonly ChurnRiskClient[];
    readonly clubCandidates: readonly ClubCandidateClient[];
  };
  readonly services_intelligence: {
    readonly catalog: readonly ServicePerformanceItem[];
    readonly topService: ServicePerformanceItem | null;
  };
  readonly agenda_intelligence: {
    readonly deadHoursCount: number;
    readonly deadDaysDetails: readonly { readonly day: string; readonly availableSlots: number; readonly bookedSlots: number; readonly occupancyRate: number }[];
    readonly upcomingCount: number;
    readonly noShowEstimatedCount: number;
  };
  readonly financial_health: {
    readonly expensesTotal: number;
    readonly fixedExpenses: number;
    readonly variableExpenses: number;
    readonly expensesByCategory: readonly { readonly category: string; readonly amount: number }[];
    readonly subscriptionRisks: readonly SubscriptionRiskItem[];
    readonly activeMrr: number;
    readonly cashFlowProjection: "positive" | "neutral" | "warning";
  };
  readonly loop_of_value: {
    readonly pastDecisionsCount: number;
    readonly approvedCount: number;
    readonly rejectedCount: number;
    readonly approvalRatePercent: number;
    readonly learnedInsightsSummary: readonly string[];
  };
}

export interface RoiMetricsSnapshot {
  readonly revenue_before: number;
  readonly cost_before: number;
  readonly profit_before: number;
  readonly margin_before: number;
  readonly captured_at: number;
}

export interface RoiRealizedResult {
  readonly profitDelta: number;
  readonly costReduction: number;
  readonly roiRealized: number;
}

export interface InsightRecord {
  readonly id: string;
  readonly tenant_id: string;
  readonly source: InsightSource;
  readonly type: InsightType;
  readonly urgency: UrgencyLevel;
  readonly message: string;
  readonly action_card_json: ActionCard | null;
  readonly status: InsightStatus;
  readonly saas_tier: SaasTier;
  readonly user_id: string | null;
  readonly user_prompt: string | null;
  readonly intent: IntentKind | null;
  readonly model: string | null;
  readonly raw_response_json: unknown;
  readonly decision_by: string | null;
  readonly decision_at: number | null;
  readonly executed_at: number | null;
  readonly execution_result_json: unknown;
  readonly created_at: number;
  readonly updated_at: number;
  readonly action_type: ActionType | null;
  readonly target_entity_id: string | null;
  readonly suggested_params_json: Record<string, unknown> | null;
  readonly metrics_at_approval_json: RoiMetricsSnapshot | null;
  readonly metrics_after_json: Record<string, unknown> | null;
  readonly roi_realized: number | null;
}

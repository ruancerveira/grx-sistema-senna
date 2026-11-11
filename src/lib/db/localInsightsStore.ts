import "server-only";
import type { InsightRecord, InsightStatus } from "@/lib/axon/types";
import { uid } from "@/lib/utils";

/**
 * Store em memória (singleton global do processo Node) para quando o Docker Desktop /
 * Supabase Local não estiver ativo. Garante que 100% dos fluxos HITL (Proativo, Oráculo,
 * Aprovação/Recusa e Cálculo de ROI) funcionem em localhost sem erro 503.
 */
const globalForAxon = globalThis as unknown as {
  __axonInsightsStore?: InsightRecord[];
};

function createInitialSeedInsights(): InsightRecord[] {
  const now = Date.now();
  return [
    {
      id: `axon_seed_${uid()}`,
      tenant_id: "default",
      source: "proactive",
      type: "action_approval",
      urgency: "high",
      message:
        'Estoque de "Pomada Modeladora Matte" está em 3 un (abaixo do piso de segurança de 6 un). Risco iminente de perda de vendas no balcão de atendimento.',
      action_card_json: {
        title: "Ordem de Compra: Reposição de Pomada Modeladora Matte (9 un)",
        benefits_and_risks:
          "Benefício: Evita ruptura de estoque no atendimento. Risco: R$ 162.00 alocados temporariamente em estoque.",
        pending_operation: {
          module: "inventory",
          operation_type: "CREATE",
          payload: {
            action_type: "PURCHASE_ORDER",
            productId: "prd_pomada",
            productName: "Pomada Modeladora Matte",
            quantity: 9,
            qty: 9,
            estimatedCost: 162,
            estimated_total: 162,
          },
        },
      },
      status: "pending",
      saas_tier: "pro",
      user_id: null,
      user_prompt: null,
      intent: "write",
      model: "axon-heuristic-v1",
      raw_response_json: null,
      decision_by: null,
      decision_at: null,
      executed_at: null,
      execution_result_json: null,
      created_at: now - 120_000,
      updated_at: now - 120_000,
      action_type: "PURCHASE_ORDER",
      target_entity_id: "prd_pomada",
      suggested_params_json: {
        productName: "Pomada Modeladora Matte",
        qty: 9,
        estimatedCost: 162,
      },
      metrics_at_approval_json: null,
      metrics_after_json: null,
      roi_realized: null,
    },
    {
      id: `axon_seed_${uid()}`,
      tenant_id: "default",
      source: "proactive",
      type: "action_approval",
      urgency: "medium",
      message:
        "Cliente recorrente Lucas Andrade (3 cortes no histórico, LTV R$ 135.00) está sem comparecer há 41 dias. Ação recomendada para blindar o LTV.",
      action_card_json: {
        title: "Reengajamento Ativo WhatsApp: Lucas Andrade",
        benefits_and_risks:
          "Benefício: Reativa cliente ausente há 41 dias para blindar o LTV. Custo zero de publicidade paga.",
        pending_operation: {
          module: "marketing",
          operation_type: "CREATE",
          payload: {
            action_type: "REENGAGE_CLIENTS",
            clientName: "Lucas Andrade",
            phone: "+5511990000004",
            daysSinceLastCut: 41,
          },
        },
      },
      status: "pending",
      saas_tier: "pro",
      user_id: null,
      user_prompt: null,
      intent: "write",
      model: "axon-heuristic-v1",
      raw_response_json: null,
      decision_by: null,
      decision_at: null,
      executed_at: null,
      execution_result_json: null,
      created_at: now - 60_000,
      updated_at: now - 60_000,
      action_type: "REENGAGE_CLIENTS",
      target_entity_id: "cli_04",
      suggested_params_json: {
        clientName: "Lucas Andrade",
        phone: "+5511990000004",
        daysSinceLastCut: 41,
      },
      metrics_at_approval_json: null,
      metrics_after_json: null,
      roi_realized: null,
    },
  ];
}

function getStore(): InsightRecord[] {
  if (!globalForAxon.__axonInsightsStore) {
    globalForAxon.__axonInsightsStore = createInitialSeedInsights();
  }
  return globalForAxon.__axonInsightsStore;
}

export function listLocalInsights(tenantId: string, status?: InsightStatus): InsightRecord[] {
  const all = getStore().filter((item) => item.tenant_id === tenantId);
  const filtered = status ? all.filter((item) => item.status === status) : all;
  return [...filtered].sort((a, b) => b.created_at - a.created_at);
}

export function findLocalInsightById(id: string): InsightRecord | undefined {
  return getStore().find((item) => item.id === id);
}

export function insertLocalInsight(record: InsightRecord): InsightRecord {
  getStore().unshift(record);
  return record;
}

export function updateLocalInsight(
  id: string,
  patch: Partial<InsightRecord>,
): InsightRecord | null {
  const store = getStore();
  const idx = store.findIndex((item) => item.id === id);
  if (idx === -1) return null;
  const updated: InsightRecord = {
    ...store[idx],
    ...patch,
    updated_at: Date.now(),
  };
  store[idx] = updated;
  return updated;
}

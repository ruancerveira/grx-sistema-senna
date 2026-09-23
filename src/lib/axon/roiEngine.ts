import type { RoiMetricsSnapshot, RoiRealizedResult } from "@/lib/axon/types";

/**
 * 1. Momento da Decisão (Aprovação):
 * Grava snapshot das métricas operacionais no momento em que a sugestão da IA foi aceita pelo gestor.
 */
export function captureMetricsAtApproval(currentKpis: {
  revenueTotal: number;
  costReal: number;
  profit: number;
  marginPercent: number;
}): RoiMetricsSnapshot {
  return {
    revenue_before: Math.round(currentKpis.revenueTotal * 100) / 100,
    cost_before: Math.round(currentKpis.costReal * 100) / 100,
    profit_before: Math.round(currentKpis.profit * 100) / 100,
    margin_before: Math.round(currentKpis.marginPercent * 100) / 100,
    captured_at: Date.now(),
  };
}

/**
 * 2. Momento da Auditoria (ex: 7 dias após aprovação):
 * Calcula o ROI realizado gerado pela sugestão.
 */
export function computeRoiRealized(
  metricsBefore: RoiMetricsSnapshot,
  metricsAfter: {
    revenueTotal: number;
    costReal: number;
    profit: number;
    marginPercent: number;
  },
): RoiRealizedResult {
  const profitDelta = metricsAfter.profit - metricsBefore.profit_before;
  const costReduction = metricsBefore.cost_before - metricsAfter.costReal;

  // O ROI realizado considera o ganho incremental de lucro ou economia direta de custos
  const roiValue = Math.max(profitDelta, costReduction, 0);

  return {
    profitDelta: Math.round(profitDelta * 100) / 100,
    costReduction: Math.round(costReduction * 100) / 100,
    roiRealized: Math.round(roiValue * 100) / 100,
  };
}

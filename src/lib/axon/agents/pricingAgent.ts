import "server-only";
import type { BarberFactsSnapshot } from "@/lib/axon/types";
import { MIN_SAFE_MARGIN } from "@/lib/axon/guardrails";

export interface ComboSimulationInput {
  readonly cutsCount: number;
  readonly beardsCount: number;
  readonly targetPrice?: number;
  readonly name?: string;
}

export interface ComboSimulationResult {
  readonly isValid: boolean;
  readonly comboName: string;
  readonly tablePriceSum: number;
  readonly estimatedOperationalCost: number;
  readonly suggestedPrice: number;
  readonly projectedProfit: number;
  readonly projectedMarginPercent: number;
  readonly discountPercent: number;
  readonly isRiskOfLoss: boolean;
  readonly tacticalRecommendation: string;
}

/**
 * AGENTE ESPECIALISTA FINANCEIRO & LOOP DE VALOR (PRICING & FINANCIAL AGENT)
 * Realiza contas de viabilidade, DRE, ponto de equilíbrio e simula combos de serviços
 * (ex: X barbas e Y cortes) com aprendizado do ecossistema.
 */
export function simulateServiceOrCombo(
  facts: BarberFactsSnapshot,
  input: ComboSimulationInput,
): ComboSimulationResult {
  const catalog = facts.services_intelligence.catalog;

  // Busca preços médios de tabela para corte e barba
  const cutService = catalog.find((s) => s.name.toLowerCase().includes("corte")) ?? catalog[0];
  const beardService = catalog.find((s) => s.name.toLowerCase().includes("barba"));

  const singleCutPrice = cutService?.price || 45;
  const singleBeardPrice = beardService?.price || 35;

  const tablePriceSum =
    input.cutsCount * singleCutPrice + input.beardsCount * singleBeardPrice;

  // Custo operacional estimado (insumos descartáveis + taxa de ocupação da cadeira por minuto)
  const cutDuration = cutService?.durationMin || 40;
  const beardDuration = beardService?.durationMin || 30;
  const totalMinutes = input.cutsCount * cutDuration + input.beardsCount * beardDuration;

  // Custo fixo rateado por minuto de atendimento baseado no Break-Even da barbearia
  const costPerMinute =
    facts.breakeven.monthlyFixedExpenses > 0
      ? (facts.breakeven.monthlyFixedExpenses / (26 * 10 * 60)) * 1.15
      : 0.25;

  const operationalCostInsumos = input.cutsCount * 3.5 + input.beardsCount * 5.0; // lâminas, toalhas quentes, loções
  const estimatedOperationalCost = Math.round((operationalCostInsumos + totalMinutes * costPerMinute) * 100) / 100;

  // Se o gestor sugeriu um preço alvo, avalia; caso contrário calcula o preço ótimo
  const suggestedPrice =
    input.targetPrice && input.targetPrice > 0
      ? input.targetPrice
      : Math.round(Math.max(estimatedOperationalCost / (1 - 0.40), tablePriceSum * 0.85)); // 15% off do avulso com 40% de margem

  const projectedProfit = Math.round((suggestedPrice - estimatedOperationalCost) * 100) / 100;
  const projectedMarginPercent =
    suggestedPrice > 0 ? Math.round((projectedProfit / suggestedPrice) * 1000) / 10 : 0;
  const discountPercent =
    tablePriceSum > 0 ? Math.round(((tablePriceSum - suggestedPrice) / tablePriceSum) * 100) : 0;

  // Verificação de risco de prejuízo (Trato de Ouro)
  const isRiskOfLoss = projectedProfit < 0 || projectedMarginPercent < MIN_SAFE_MARGIN * 100;

  let comboName = input.name || `Combo Especial: ${input.cutsCount}x Corte + ${input.beardsCount}x Barba`;
  if (input.cutsCount > 0 && input.beardsCount === 0) {
    comboName = input.name || `Pacote Fidelidade: ${input.cutsCount}x Cortes`;
  }

  // Aprendizado com o Loop de Valor (histórico de decisões passadas)
  const pastApprovals = facts.loop_of_value.approvalRatePercent;
  let tacticalRecommendation = `Preço avulso total: R$ ${tablePriceSum.toFixed(2)}. Custo operacional estimado: R$ ${estimatedOperationalCost.toFixed(2)}. Preço sugerido: R$ ${suggestedPrice.toFixed(2)} (${discountPercent}% de desconto, margem de ${projectedMarginPercent}%).`;

  if (pastApprovals >= 80) {
    tacticalRecommendation += " Baseado no histórico de alto engajamento da base, este combo possui alta probabilidade de conversão.";
  }

  return {
    isValid: !isRiskOfLoss,
    comboName,
    tablePriceSum,
    estimatedOperationalCost,
    suggestedPrice,
    projectedProfit,
    projectedMarginPercent,
    discountPercent,
    isRiskOfLoss,
    tacticalRecommendation,
  };
}

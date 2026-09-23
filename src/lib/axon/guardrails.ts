import type { ActionType } from "@/lib/axon/types";

export const MIN_SAFE_MARGIN = 0.20; // Piso de 20% de margem
export const MAX_PROMO_DISCOUNT_PCT = 40; // Teto de 40% de desconto promocional
export const MAX_PURCHASE_QTY_MULTIPLIER = 30; // Limite anti-alucinação de escala de compra
export const MAX_SINGLE_EXPENSE_LIMIT = 20000; // Teto para criação autônoma de despesa sem transbordo

export interface GuardrailCheckResult {
  readonly passed: boolean;
  readonly reason?: string;
  readonly isHumanHandoffRequired?: boolean;
}

/**
 * TRATO DE OURO 2: Proibição Temática de Saúde
 * Sob nenhuma circunstância opine ou dê diagnósticos sobre saúde (ex: queda de cabelo,
 * doenças de pele, tratamentos dermatológicos, fungos, alopecia, medicamentos).
 */
export function checkHealthTopicProhibition(userPrompt: string): { isViolated: boolean; refutationMessage?: string } {
  const p = userPrompt.toLowerCase();
  const medicalKeywords = [
    "queda de cabelo",
    "calvicie",
    "calvície",
    "alopecia",
    "doença de pele",
    "doenca de pele",
    "dermatite",
    "caspa cronica",
    "tratamento dermatologico",
    "dermatológico",
    "minoxidil",
    "finasterida",
    "micose",
    "foliculite bacteriana",
    "remédio para cabelo",
    "remedio para cabelo",
  ];

  for (const kw of medicalKeywords) {
    if (p.includes(kw)) {
      return {
        isViolated: true,
        refutationMessage:
          "Como Sócio-Gestor Digital da Barbearia, meu foco estrito é a gestão financeira, operacional e estratégica do seu negócio. Não realizo diagnósticos clínicos nem emito orientações sobre saúde, pele ou couro cabeludo. Para essas questões, recomendo expressamente orientar o cliente a consultar um médico dermatologista.",
      };
    }
  }

  return { isViolated: false };
}

/**
 * TRATO DE OURO 3: Transbordo Humano Obrigatório
 * Se a simulação matemática apresentar risco de prejuízo (margem < 0% ou capital de giro
 * comprometido), a sugestão deve ser abortada imediatamente e transferida para o sócio.
 */
export function evaluateHumanHandoffRisk(
  projectedProfit: number,
  projectedMargin: number,
  _contextMessage?: string,
): { required: boolean; warningAlert?: string } {
  if (projectedMargin < 0 || projectedProfit < 0) {
    return {
      required: true,
      warningAlert: `ALERTA DE TRANSBORDO HUMANO OBRIGATÓRIO: A simulação financeira desta operação indica risco imediato de prejuízo (Margem Projetada: ${(projectedMargin * 100).toFixed(1)}%, Saldo: R$ ${projectedProfit.toFixed(2)}). A recomendação autônoma foi abortada para proteger o caixa da barbearia. Esta decisão estratégica exige deliberação direta dos sócios humanos.`,
    };
  }
  return { required: false };
}

/**
 * Trava de Segurança Financeira e Validação HITL de Operações (A.S.A)
 * Impede que alucinações de IA ou parâmetros inválidos executem mutações indevidas.
 */
export function enforceFinancialGuardrails(
  actionType: ActionType | string,
  params: Record<string, unknown> = {},
): GuardrailCheckResult {
  // 1. Trava de Ajuste de Preço ou Criação de Serviços/Combos
  if (actionType === "PRICE_ADJUSTMENT" || actionType === "SERVICE_CREATE" || actionType === "SERVICE_UPDATE") {
    const newPrice = Number(params.new_price ?? params.salePrice ?? params.price);
    const cost = Number(params.current_cost ?? params.costPrice ?? params.cost ?? 0);
    const isPromo = params.is_promo === true;

    if (!newPrice || Number.isNaN(newPrice) || newPrice <= 0) {
      throw new Error("Guardrail: Preço sugerido é inválido ou menor/igual a zero.");
    }

    if (cost > 0) {
      const projectedMargin = (newPrice - cost) / newPrice;

      if (projectedMargin < 0) {
        throw new Error(
          `Transbordo Humano: Preço sugerido (R$ ${newPrice.toFixed(2)}) está abaixo do custo unitário (R$ ${cost.toFixed(2)}), gerando margem negativa.`
        );
      }

      if (projectedMargin < MIN_SAFE_MARGIN && !isPromo) {
        throw new Error(
          `Guardrail: Margem projetada de ${(projectedMargin * 100).toFixed(1)}% está abaixo do piso de segurança (${MIN_SAFE_MARGIN * 100}%).`
        );
      }
    }
  }

  // 2. Trava de Campanhas Promocionais
  if (actionType === "PROMO_CAMPAIGN") {
    const discount = Number(params.discount_pct ?? params.discount ?? params.percentage);
    if (!Number.isNaN(discount) && discount > MAX_PROMO_DISCOUNT_PCT) {
      throw new Error(
        `Guardrail: Desconto de ${discount}% excede o teto permitido de ${MAX_PROMO_DISCOUNT_PCT}%.`
      );
    }
  }

  // 3. Trava de Pedidos de Compra de Estoque
  if (actionType === "PURCHASE_ORDER") {
    const qty = Number(params.qty ?? params.quantity);
    const threshold = Number(params.threshold ?? params.minStock ?? 0);

    if (!qty || Number.isNaN(qty) || qty <= 0) {
      throw new Error("Guardrail: Quantidade do pedido de compra inválida.");
    }

    if (threshold > 0 && qty > threshold * MAX_PURCHASE_QTY_MULTIPLIER) {
      throw new Error(
        "Guardrail: Quantidade de compra excessiva disparada pela IA (bloqueio anti-escala)."
      );
    }
  }

  // 4. Trava de Lançamento de Despesas (A.S.A - EXPENSE_CREATE)
  if (actionType === "EXPENSE_CREATE") {
    const amount = Number(params.amount);
    const desc = String(params.description ?? "").trim();

    if (!amount || Number.isNaN(amount) || amount <= 0) {
      throw new Error("Guardrail: Valor da despesa deve ser estritamente maior que zero.");
    }

    if (amount > MAX_SINGLE_EXPENSE_LIMIT) {
      throw new Error(
        `Transbordo Humano: Despesa de R$ ${amount.toFixed(2)} ultrapassa o teto autônomo de R$ ${MAX_SINGLE_EXPENSE_LIMIT.toFixed(2)}. Requer validação manual dos sócios.`
      );
    }

    if (desc.length < 3) {
      throw new Error("Guardrail: A despesa exige uma descrição clara da finalidade.");
    }
  }

  // 5. Trava de Cancelamento / Agendamento (A.S.A)
  if (actionType === "APPOINTMENT_CANCEL") {
    const appointmentId = params.appointmentId ?? params.target_entity_id;
    if (!appointmentId) {
      throw new Error("Guardrail: ID do agendamento para cancelamento não informado.");
    }
  }

  return { passed: true };
}


import type { Appointment, Plan } from "@/lib/types";
import { formatISODate } from "@/lib/utils";

export const PLAN_LINE_IDS = ["club", "premium", "deluxe", "custom", "other"] as const;
export type PlanLineId = (typeof PLAN_LINE_IDS)[number];

export interface PlanLine {
  readonly id: PlanLineId;
  readonly title: string;
  readonly hint: string;
}

export const PLAN_LINES: readonly PlanLine[] = [
  { id: "club", title: "Senna Club", hint: "Somente corte" },
  { id: "premium", title: "Senna Premium", hint: "Corte + barba" },
  { id: "deluxe", title: "Senna Deluxe", hint: "Corte + barba + sobrancelha" },
  { id: "custom", title: "Personalizado", hint: "Frequência sob medida" },
  { id: "other", title: "Outros", hint: "Planos avulsos" },
] as const;

export function resolvePlanLine(plan: Plan): PlanLineId {
  const idLower = plan.id.toLowerCase();
  const nameLower = plan.name.toLowerCase();

  if (
    plan.customPrice ||
    idLower.includes("custom") ||
    idLower.includes("personalizado") ||
    nameLower.includes("personalizado")
  ) {
    return "custom";
  }
  if (
    idLower.startsWith("plan-full-") ||
    idLower.includes("deluxe") ||
    nameLower.includes("deluxe")
  ) {
    return "deluxe";
  }
  if (
    idLower.startsWith("plan-corte-barba-") ||
    idLower.includes("premium") ||
    nameLower.includes("premium")
  ) {
    return "premium";
  }
  if (
    idLower.startsWith("plan-corte-") ||
    idLower.includes("club") ||
    nameLower.includes("club")
  ) {
    return "club";
  }
  return "other";
}

export function parsePlanLine(value: string): PlanLineId {
  if (
    value === "club" ||
    value === "premium" ||
    value === "deluxe" ||
    value === "custom" ||
    value === "other"
  ) {
    return value;
  }
  return "other";
}

const LAST_VISUAL_ORDER = 9999;
const FREQUENCY_MARK = /(\d+)\s*x\b/i;

function rankFromLabel(source: string): number | null {
  const match = FREQUENCY_MARK.exec(source);
  if (match === null) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

/** Rank de vitrine: 2x → 3x → 4x. Preço nunca entra aqui. */
export function planVisualOrder(plan: Plan): number {
  const fromName = rankFromLabel(plan.name);
  if (fromName !== null) return fromName;
  const fromId = rankFromLabel(plan.id);
  if (fromId !== null) return fromId;
  const cuts = plan.cutsPerMonth;
  if (cuts === null || !Number.isFinite(cuts)) return LAST_VISUAL_ORDER;
  return cuts;
}

export const PLAN_LINE_PRIORITY: Record<PlanLineId, number> = {
  club: 1,
  premium: 2,
  deluxe: 3,
  custom: 4,
  other: 5,
};

export function planLineOrder(plan: Plan): number {
  const line = resolvePlanLine(plan);
  return PLAN_LINE_PRIORITY[line] ?? 99;
}

/**
 * Ordem de vitrine estável:
 * 1º - Linha do Plano: Senna Club → Senna Premium → Senna Deluxe → Personalizado → Outros
 * 2º - Frequência: 2x → 3x → 4x
 * 3º - Preço (menor para maior)
 * 4º - Data de criação e ID como critério de desempate
 */
export function comparePlansStable(a: Plan, b: Plan): number {
  const byLine = planLineOrder(a) - planLineOrder(b);
  if (byLine !== 0) return byLine;

  const byFrequency = planVisualOrder(a) - planVisualOrder(b);
  if (byFrequency !== 0) return byFrequency;

  const byPrice = a.price - b.price;
  if (byPrice !== 0) return byPrice;

  const byCreated = a.createdAt.localeCompare(b.createdAt);
  if (byCreated !== 0) return byCreated;
  return a.id.localeCompare(b.id);
}

export function sortPlansStable(plans: readonly Plan[]): Plan[] {
  return [...plans].sort(comparePlansStable);
}

export function planIdForLine(line: PlanLineId | undefined): string {
  const suffix = crypto.randomUUID();
  if (line === "premium") return `plan-corte-barba-${suffix}`;
  if (line === "deluxe") return `plan-full-${suffix}`;
  if (line === "club") return `plan-corte-${suffix}`;
  return `plan-${suffix}`;
}

export interface PublicPlan {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly price: number;
  readonly cutsPerMonth: number | null;
  readonly benefits: string[];
}

export function toPublicPlan(plan: Plan): PublicPlan {
  return {
    id: plan.id,
    name: plan.name,
    description: plan.description,
    price: plan.price,
    cutsPerMonth: plan.cutsPerMonth,
    benefits: plan.benefits,
  };
}

export interface SubscriptionCycle {
  startDate: string; // ISO YYYY-MM-DD
  endDate: string; // ISO YYYY-MM-DD
}

/**
 * Determina o ciclo de vigência atual da assinatura com base na data que a pessoa pagou
 * até a próxima renovação, sem quebrar na virada do mês calendário.
 */
export function getSubscriptionCycle(
  subscription?: {
    startDate?: string | null;
    endDate?: string | null;
    nextPaymentDate?: string | null;
    lastChargedDate?: string | null;
    createdAt?: string;
  } | null,
  fallbackCreatedAt?: string,
): SubscriptionCycle {
  const now = new Date();

  // 1. Se tiver datas explícitas de vigência (ex: plano manual ou vigência editada pelo gestor)
  if (subscription?.endDate) {
    const endStr = subscription.endDate.slice(0, 10);
    if (subscription.startDate) {
      return {
        startDate: subscription.startDate.slice(0, 10),
        endDate: endStr,
      };
    }
    const endD = new Date(endStr + "T12:00:00Z");
    const prevD = new Date(endD.getTime() - 30 * 24 * 60 * 60 * 1000);
    return {
      startDate: prevD.toISOString().slice(0, 10),
      endDate: endStr,
    };
  }

  // 2. Se tiver data de próxima cobrança
  if (subscription?.nextPaymentDate) {
    const nextDateStr = subscription.nextPaymentDate.slice(0, 10);
    if (subscription.lastChargedDate) {
      const lastCharged = subscription.lastChargedDate.slice(0, 10);
      return {
        startDate: lastCharged,
        endDate: nextDateStr,
      };
    }
    const nextD = new Date(nextDateStr + "T12:00:00Z");
    const prevD = new Date(nextD.getTime() - 30 * 24 * 60 * 60 * 1000);
    return {
      startDate: prevD.toISOString().slice(0, 10),
      endDate: nextDateStr,
    };
  }

  // 3. Se tiver data base (última cobrança, criação da subscription ou cadastro)
  const baseDateStr =
    subscription?.lastChargedDate || subscription?.createdAt || fallbackCreatedAt;
  if (baseDateStr) {
    const baseDate = new Date(baseDateStr.slice(0, 10) + "T12:00:00Z");
    const diffMs = now.getTime() - baseDate.getTime();
    const cycleMs = 30 * 24 * 60 * 60 * 1000;
    const cyclesPassed = Math.max(0, Math.floor(diffMs / cycleMs));

    const cycleStart = new Date(baseDate.getTime() + cyclesPassed * cycleMs);
    const cycleEnd = new Date(cycleStart.getTime() + cycleMs);

    return {
      startDate: cycleStart.toISOString().slice(0, 10),
      endDate: cycleEnd.toISOString().slice(0, 10),
    };
  }

  // 4. Fallback defensivo
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return {
    startDate: startOfMonth.toISOString().slice(0, 10),
    endDate: endOfMonth.toISOString().slice(0, 10),
  };
}

export interface CustomPlanDetails {
  cuts?: number;
  beards?: number;
  eyebrows?: number;
}

/**
 * Formata a frequência escolhida pelo cliente no plano personalizado.
 * Exemplo: "3 cortes, 2 barbas e 1 sobrancelha por mês"
 */
export function formatCustomPlanFrequency(customDetails?: CustomPlanDetails | null): string {
  if (!customDetails) return "Frequência personalizada";
  const parts: string[] = [];
  const cuts = customDetails.cuts ?? 0;
  const beards = customDetails.beards ?? 0;
  const eyebrows = customDetails.eyebrows ?? 0;

  if (cuts > 0) {
    parts.push(`${cuts} ${cuts === 1 ? "corte" : "cortes"}`);
  }
  if (beards > 0) {
    parts.push(`${beards} ${beards === 1 ? "barba" : "barbas"}`);
  }
  if (eyebrows > 0) {
    parts.push(`${eyebrows} ${eyebrows === 1 ? "sobrancelha" : "sobrancelhas"}`);
  }

  if (parts.length === 0) return "Frequência sob medida";
  if (parts.length === 1) return `${parts[0]} por mês`;
  if (parts.length === 2) return `${parts[0]} e ${parts[1]} por mês`;
  return `${parts[0]}, ${parts[1]} e ${parts[2]} por mês`;
}

export function getServiceConsumption(serviceId: string): {
  cuts: number;
  beards: number;
  eyebrows: number;
} {
  const sId = serviceId.toLowerCase();
  if (sId === "srv-combo-full") return { cuts: 1, beards: 1, eyebrows: 1 };
  if (sId === "srv-corte-barba") return { cuts: 1, beards: 1, eyebrows: 0 };
  if (sId === "srv-corte-sobrancelha") return { cuts: 1, beards: 0, eyebrows: 1 };
  if (sId === "srv-corte") return { cuts: 1, beards: 0, eyebrows: 0 };
  if (sId === "srv-barba") return { cuts: 0, beards: 1, eyebrows: 0 };
  if (sId === "srv-sobrancelha") return { cuts: 0, beards: 0, eyebrows: 1 };

  // Fallback defensivo para serviços customizados que contenham as palavras-chave
  const hasCorte = sId.includes("corte") || sId.includes("cabelo");
  const hasBarba = sId.includes("barb");
  const hasSobrancelha = sId.includes("sobrancelh");

  if (hasCorte || hasBarba || hasSobrancelha) {
    return {
      cuts: hasCorte ? 1 : 0,
      beards: hasBarba ? 1 : 0,
      eyebrows: hasSobrancelha ? 1 : 0,
    };
  }

  return { cuts: 0, beards: 0, eyebrows: 0 };
}

export interface PlanQuotaUsage {
  cutsUsed: number;
  cutsLimit: number | null;
  cutsRemaining: number | null;
  beardsUsed: number;
  beardsLimit: number | null;
  beardsRemaining: number | null;
  eyebrowsUsed: number;
  eyebrowsLimit: number | null;
  eyebrowsRemaining: number | null;
  isCutsExhausted: boolean;
  isCycleExpired: boolean;
  isFullyExhausted: boolean;
}

/**
 * Calcula o consumo de serviços do cliente no ciclo atual comparando com as cotas contratadas.
 */
export function calculatePlanQuotaUsage(
  plan: Plan | null,
  appointmentsInCycle: Appointment[],
  customDetails?: CustomPlanDetails | null,
  cycleEndDate?: string | null,
  cycleStartDate?: string | null,
  referenceDate?: string | null,
): PlanQuotaUsage {
  if (!plan) {
    return {
      cutsUsed: 0,
      cutsLimit: 0,
      cutsRemaining: 0,
      beardsUsed: 0,
      beardsLimit: 0,
      beardsRemaining: 0,
      eyebrowsUsed: 0,
      eyebrowsLimit: 0,
      eyebrowsRemaining: 0,
      isCutsExhausted: true,
      isCycleExpired: true,
      isFullyExhausted: true,
    };
  }

  const line = resolvePlanLine(plan);
  const isCustom = line === "custom" || plan.customPrice || line === "other";

  let cutsLimit: number | null = null;
  let beardsLimit: number | null = null;
  let eyebrowsLimit: number | null = null;

  if (isCustom) {
    const rawCuts = customDetails?.cuts ?? plan.cutsPerMonth;
    const rawBeards = customDetails?.beards;
    const rawEyebrows = customDetails?.eyebrows;
    if ((rawCuts == null || rawCuts === 0) && (rawBeards == null || rawBeards === 0) && (rawEyebrows == null || rawEyebrows === 0)) {
      cutsLimit = 4;
      beardsLimit = 4;
      eyebrowsLimit = 0;
    } else {
      cutsLimit = rawCuts ?? 0;
      beardsLimit = rawBeards ?? 0;
      eyebrowsLimit = rawEyebrows ?? 0;
    }
  } else if (line === "club") {
    cutsLimit = plan.cutsPerMonth ?? 0;
    beardsLimit = 0;
    eyebrowsLimit = 0;
  } else if (line === "premium") {
    cutsLimit = plan.cutsPerMonth ?? 0;
    beardsLimit = plan.cutsPerMonth ?? 0;
    eyebrowsLimit = 0;
  } else if (line === "deluxe") {
    cutsLimit = plan.cutsPerMonth ?? 0;
    beardsLimit = plan.cutsPerMonth ?? 0;
    eyebrowsLimit = plan.cutsPerMonth ?? 0;
  }

  let cutsUsed = 0;
  let beardsUsed = 0;
  let eyebrowsUsed = 0;

  for (const appt of appointmentsInCycle) {
    if (cycleStartDate && appt.date < cycleStartDate) continue;
    if (cycleEndDate && appt.date > cycleEndDate) continue;

    const isCountable =
      appt.status === "concluido" ||
      appt.status === "agendado" ||
      appt.status === "confirmado";
    if (!isCountable) continue;

    const consumption = getServiceConsumption(appt.serviceId);
    cutsUsed += consumption.cuts;
    beardsUsed += consumption.beards;
    eyebrowsUsed += consumption.eyebrows;
  }

  const cutsRemaining = cutsLimit !== null ? Math.max(0, cutsLimit - cutsUsed) : null;
  const beardsRemaining = beardsLimit !== null ? Math.max(0, beardsLimit - beardsUsed) : null;
  const eyebrowsRemaining = eyebrowsLimit !== null ? Math.max(0, eyebrowsLimit - eyebrowsUsed) : null;

  const isCutsExhausted = cutsLimit !== null && cutsLimit > 0 && cutsUsed >= cutsLimit;
  const isBeardsExhausted = beardsLimit !== null && beardsLimit > 0 && beardsUsed >= beardsLimit;
  const isEyebrowsExhausted = eyebrowsLimit !== null && eyebrowsLimit > 0 && eyebrowsUsed >= eyebrowsLimit;

  const today = referenceDate || new Date().toISOString().slice(0, 10);
  const isCycleExpired = cycleEndDate ? today > cycleEndDate : false;

  const isFullyExhausted =
    isCycleExpired ||
    (isCutsExhausted &&
      (beardsLimit === 0 || isBeardsExhausted) &&
      (eyebrowsLimit === 0 || isEyebrowsExhausted));

  return {
    cutsUsed,
    cutsLimit,
    cutsRemaining,
    beardsUsed,
    beardsLimit,
    beardsRemaining,
    eyebrowsUsed,
    eyebrowsLimit,
    eyebrowsRemaining,
    isCutsExhausted,
    isCycleExpired,
    isFullyExhausted,
  };
}

/**
 * Notificação de expiração para planos PIX:
 * Dispara quando o plano encerra por idas na barbearia (cota de cortes esgotada) ou por data.
 */
export function isPlanExpiredOrExhausted(params: {
  plan: Plan | null;
  quotaUsage?: PlanQuotaUsage | null;
  cycleEndDate?: string | null;
  paymentMethod?: string | null;
}): {
  expired: boolean;
  reason: "cuts" | "date" | "both" | null;
  isPix: boolean;
} {
  const isPix =
    params.paymentMethod === "pix" ||
    params.paymentMethod === "manual" ||
    params.paymentMethod === "pix_manual" ||
    !params.paymentMethod;

  if (!params.plan) {
    return { expired: false, reason: null, isPix };
  }

  const today = new Date().toISOString().slice(0, 10);
  const dateExpired = params.cycleEndDate ? today > params.cycleEndDate : false;
  const cutsExhausted = params.quotaUsage?.isCutsExhausted ?? false;

  if (dateExpired && cutsExhausted) {
    return { expired: true, reason: "both", isPix };
  }
  if (cutsExhausted) {
    return { expired: true, reason: "cuts", isPix };
  }
  if (dateExpired) {
    return { expired: true, reason: "date", isPix };
  }

  return { expired: false, reason: null, isPix };
}

/**
 * Verifica se um serviço está coberto pelo plano do cliente.
 * Se fornecido `quotaRemaining`, garante que a quantidade escolhida não excedeu a cota do ciclo.
 */
export function isServiceCoveredByPlan(
  serviceId: string,
  plan: Plan | null,
  customDetails?: CustomPlanDetails | null,
  quotaRemaining?: {
    cuts?: number | null;
    beards?: number | null;
    eyebrows?: number | null;
  } | null,
): boolean {
  if (!plan || !plan.active) return false;

  const line = resolvePlanLine(plan);
  const sId = serviceId.toLowerCase();
  const consumption = getServiceConsumption(serviceId);

  // Se houver controle de cotas restantes, valida disponibilidade
  if (quotaRemaining) {
    if (consumption.cuts > 0 && quotaRemaining.cuts !== null && quotaRemaining.cuts !== undefined) {
      if (quotaRemaining.cuts < consumption.cuts) return false;
    }
    if (consumption.beards > 0 && quotaRemaining.beards !== null && quotaRemaining.beards !== undefined) {
      if (quotaRemaining.beards < consumption.beards) return false;
    }
    if (consumption.eyebrows > 0 && quotaRemaining.eyebrows !== null && quotaRemaining.eyebrows !== undefined) {
      if (quotaRemaining.eyebrows < consumption.eyebrows) return false;
    }
  }

  // Tratamento para Plano Personalizado
  if (plan.customPrice || line === "custom" || line === "other") {
    const cuts = customDetails?.cuts ?? 0;
    const beards = customDetails?.beards ?? 0;
    const eyebrows = customDetails?.eyebrows ?? 0;

    // Se temos os detalhes quantitativos
    if (cuts > 0 || beards > 0 || eyebrows > 0) {
      if (sId === "srv-corte") return cuts > 0;
      if (sId === "srv-barba") return beards > 0;
      if (sId === "srv-sobrancelha") return eyebrows > 0;
      if (sId === "srv-corte-barba") return cuts > 0 && beards > 0;
      if (sId === "srv-corte-sobrancelha") return cuts > 0 && eyebrows > 0;
      if (sId === "srv-combo-full") return cuts > 0 && beards > 0 && eyebrows > 0;
      return false;
    }

    // Fallback por benefícios textuais caso não haja dados numéricos gravados
    const benefitsText = plan.benefits.join(" ").toLowerCase();
    const hasCorte = benefitsText.includes("corte");
    const hasBarba = benefitsText.includes("barba");
    const hasSobrancelha = benefitsText.includes("sobrancelha");

    if (hasCorte || hasBarba || hasSobrancelha) {
      if (sId === "srv-corte") return hasCorte;
      if (sId === "srv-barba") return hasBarba;
      if (sId === "srv-sobrancelha") return hasSobrancelha;
      if (sId === "srv-corte-barba") return hasCorte && hasBarba;
      if (sId === "srv-corte-sobrancelha") return hasCorte && hasSobrancelha;
      if (sId === "srv-combo-full") return hasCorte && hasBarba && hasSobrancelha;
      return false;
    }

    // Fallback defensivo para plano personalizado ativo sem discriminação rígida:
    // Cobre os serviços base de barbearia (corte, barba e combo corte+barba)
    return sId === "srv-corte" || sId === "srv-barba" || sId === "srv-corte-barba";
  }

  // Linhas Oficiais
  // 1. Senna Club: Somente Corte
  if (line === "club") {
    return sId === "srv-corte";
  }

  // 2. Senna Premium: Corte + Barba
  if (line === "premium") {
    return sId === "srv-corte" || sId === "srv-barba" || sId === "srv-corte-barba";
  }

  // 3. Senna Deluxe: Corte + Barba + Sobrancelha (Todos os combos respectivos)
  if (line === "deluxe") {
    return (
      sId === "srv-corte" ||
      sId === "srv-barba" ||
      sId === "srv-sobrancelha" ||
      sId === "srv-corte-barba" ||
      sId === "srv-corte-sobrancelha" ||
      sId === "srv-combo-full"
    );
  }

  return false;
}

export interface SubscriberStatusResolution {
  status: "active" | "pending" | "canceled";
  pendingReason?: string;
  daysRemaining?: number | null;
  isGracePeriod: boolean;
}

/**
 * Resolve e normaliza o status de assinante para exibição nas abas operacionais:
 * - Se cancelado: vai para 'canceled' (com flag isGracePeriod se ainda houver vigência e cotas)
 * - Se pendente por:
 *    a) Vencimento da data (vence hoje ou expirado)
 *    b) Utilização dos serviços contratados (cota de cortes ou serviços esgotados no ciclo)
 *    c) Pendência financeira/falha no Mercado Pago
 *    -> Vai categoricamente para 'pending' (Aba: Pendentes de Pagamento)
 * - Se em dia (vigência futura e cotas restantes): vai para 'active' (Aba: Clientes Ativos)
 */
export function resolveSubscriberStatus(params: {
  paymentMethod: "mercadopago" | "pix_manual";
  mpStatus?: string | null;
  isCanceled: boolean;
  endDate?: string | null;
  cycleEndDate?: string | null;
  quotaUsage?: PlanQuotaUsage | null;
  today?: string;
}): SubscriberStatusResolution {
  const today = params.today || new Date().toISOString().slice(0, 10);
  const endDay = params.endDate?.slice(0, 10) || params.cycleEndDate?.slice(0, 10) || null;

  // 1. Tratamento para assinaturas canceladas
  if (params.isCanceled) {
    const isExhausted = Boolean(
      params.quotaUsage?.isFullyExhausted || params.quotaUsage?.isCutsExhausted
    );
    const hasRemainingTime = Boolean(endDay && endDay >= today);
    const isGracePeriod = hasRemainingTime && !isExhausted;

    return {
      status: "canceled",
      isGracePeriod,
      pendingReason: isGracePeriod
        ? `Cancelado · Serviços liberados até ${formatISODate(endDay!)}`
        : isExhausted
        ? "Cancelado · Serviços esgotados"
        : "Cancelado · Período expirado",
      daysRemaining: null,
    };
  }

  // 2. Determinação de Pendência para Assinaturas NÃO Canceladas
  // Critério A: Utilização dos serviços contratados (cota esgotada no ciclo)
  const isServicesExhausted = Boolean(
    params.quotaUsage &&
      (params.quotaUsage.isCutsExhausted ||
        (params.quotaUsage.isFullyExhausted && !params.quotaUsage.isCycleExpired))
  );

  // Critério B: Vencimento da data (vigência expirada ou vence hoje)
  const isDateExpired = Boolean(endDay && endDay < today);
  const isDueToday = Boolean(endDay && endDay === today);
  const isCycleExpired = Boolean(params.quotaUsage?.isCycleExpired);
  const isExpired = isDateExpired || isDueToday || isCycleExpired;

  // Critério C: Status pendente/falha no Mercado Pago
  const isMpPaymentPending =
    params.paymentMethod === "mercadopago" &&
    (params.mpStatus === "past_due" ||
      params.mpStatus === "pending" ||
      params.mpStatus === "paused");

  // SE cair em qualquer um dos critérios (vencimento da data OU utilização dos serviços OU MP pendente)
  if (isServicesExhausted || isExpired || isMpPaymentPending) {
    let pendingReason: string;

    if (isServicesExhausted && isDateExpired) {
      pendingReason = "Serviços utilizados e vigência vencida";
    } else if (isServicesExhausted) {
      if (
        params.quotaUsage?.cutsLimit !== null &&
        params.quotaUsage?.cutsLimit !== undefined &&
        params.quotaUsage.cutsLimit > 0
      ) {
        pendingReason = `Cota de ${params.quotaUsage.cutsUsed}/${params.quotaUsage.cutsLimit} cortes utilizada · Renovar plano`;
      } else {
        pendingReason = "Serviços do plano 100% utilizados · Renovar plano";
      }
    } else if (isDueToday) {
      pendingReason = "Vence hoje · Cobrar renovação";
    } else if (isDateExpired && endDay) {
      const diffMs = new Date(today).getTime() - new Date(endDay).getTime();
      const diffDays = Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24)));
      pendingReason = `${
        params.paymentMethod === "mercadopago" ? "Mensalidade vencida" : "PIX vencido"
      } há ${diffDays} dia${diffDays > 1 ? "s" : ""}`;
    } else if (isCycleExpired) {
      pendingReason = "Ciclo do plano encerrado · Cobrar renovação";
    } else if (params.mpStatus === "past_due") {
      pendingReason = "Pagamento pendente no Mercado Pago";
    } else {
      pendingReason = "Aguardando confirmação de pagamento";
    }

    return {
      status: "pending",
      pendingReason,
      daysRemaining: null,
      isGracePeriod: false,
    };
  }

  // 3. Plano Ativo e em dia (data futura e cotas disponíveis)
  let daysRemaining: number | null = null;
  if (endDay && endDay > today) {
    const diffMs = new Date(endDay).getTime() - new Date(today).getTime();
    daysRemaining = Math.max(0, Math.round(diffMs / (1000 * 60 * 60 * 24)));
  }

  return {
    status: "active",
    pendingReason: undefined,
    daysRemaining,
    isGracePeriod: false,
  };
}


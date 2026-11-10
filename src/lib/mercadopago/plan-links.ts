/**
 * Mapa de links diretos de pagamento (InfinitePay / Checkout Online) para cada plano cadastrado.
 * O banco de dados (`plans.payment_link`) tem prioridade; este mapa atua como fallback seguro.
 */
export const MERCADOPAGO_PLAN_LINKS: Record<string, string> = {
  // -- Senna Club (InfinitePay) ----------------------------------------
  "plan-corte-d5379b3c-287c-46cf-9889-72920b2e1073": "https://invoice.infinitepay.io/plans/studiosennaa/XbioUilZzU", // Club 2x R$ 90,00
  "plan-corte-98225ae6-edc5-4a75-9200-510cb35095a5": "https://invoice.infinitepay.io/plans/studiosennaa/E8d1iNNkXE", // Club 3x R$ 135,00
  "plan-corte-decd0d41-7176-4751-80df-096bf8693aea": "https://invoice.infinitepay.io/plans/studiosennaa/lf7ICXIJe8", // Club 4x R$ 170,00

  // -- Senna Premium (InfinitePay) -------------------------------------
  "plan-corte-barba-2x": "https://invoice.infinitepay.io/plans/studiosennaa/ZNFAN4IJRV", // Premium 2x R$ 180,00
  "plan-corte-barba-3x": "https://invoice.infinitepay.io/plans/studiosennaa/vT2cO0PmzZ", // Premium 3x R$ 230,00
  "plan-corte-barba-4x": "https://invoice.infinitepay.io/plans/studiosennaa/QbVJd4MsjN", // Premium 4x R$ 340,00

  // -- Senna Deluxe (InfinitePay) --------------------------------------
  "plan-full-2x": "https://invoice.infinitepay.io/plans/studiosennaa/bp3rv30muh", // Deluxe 2x R$ 200,00
  "plan-full-3x": "https://invoice.infinitepay.io/plans/studiosennaa/8EviM2pzvQ", // Deluxe 3x R$ 250,00
  "plan-full-4x": "https://invoice.infinitepay.io/plans/studiosennaa/jvAYjaSA7d", // Deluxe 4x R$ 380,00
} as const;

/**
 * Retorna o link do Mercado Pago para o plano informado.
 * Retorna null para planos personalizados (sem link fixo).
 */
export function getMercadoPagoLink(plan: { id: string; customPrice?: boolean; name?: string; paymentLink?: string | null } | string): string | null {
  if (typeof plan === "object" && plan.paymentLink) return plan.paymentLink;
  const planId = typeof plan === "string" ? plan : plan.id;
  const isCustom =
    typeof plan === "object"
      ? plan.customPrice || planId.toLowerCase().includes("custom") || (plan.name?.toLowerCase().includes("personalizado") ?? false)
      : planId.toLowerCase().includes("custom") || planId.toLowerCase().includes("personalizado");

  if (isCustom) {
    return "https://mpago.la/2HqL5w5";
  }

  return MERCADOPAGO_PLAN_LINKS[planId] ?? null;
}

/**
 * Mapeia o título ou valor de um plano retornado pelo Mercado Pago (link manual)
 * para o planId cadastrado no sistema, garantindo sincronização sem external_reference.
 */
export function resolvePlanIdFromMpData(reason?: string | null, amount?: number | null): string | null {
  const cleanReason = (reason ?? "").toLowerCase();

  // 1. Pelo nome do plano retornado no reason
  if (cleanReason.includes("deluxe")) {
    if (cleanReason.includes("4x")) return "plan-full-4x";
    if (cleanReason.includes("3x")) return "plan-full-3x";
    if (cleanReason.includes("2x")) return "plan-full-2x";
  }
  if (cleanReason.includes("premium")) {
    if (cleanReason.includes("4x")) return "plan-corte-barba-4x";
    if (cleanReason.includes("3x")) return "plan-corte-barba-3x";
    if (cleanReason.includes("2x")) return "plan-corte-barba-2x";
  }
  if (cleanReason.includes("club") || cleanReason.includes("corte")) {
    if (cleanReason.includes("4x")) return "plan-corte-decd0d41-7176-4751-80df-096bf8693aea";
    if (cleanReason.includes("3x")) return "plan-corte-98225ae6-edc5-4a75-9200-510cb35095a5";
    if (cleanReason.includes("2x")) return "plan-corte-d5379b3c-287c-46cf-9889-72920b2e1073";
  }
  if (cleanReason.includes("personalizado") || cleanReason.includes("custom")) {
    return "plan-919b92d9-b6e4-43dc-bf21-319e14a72c4e";
  }

  // 2. Pelo valor exato se o reason for genérico
  if (amount !== undefined && amount !== null) {
    const val = Math.round(amount);
    if (val === 90) return "plan-corte-d5379b3c-287c-46cf-9889-72920b2e1073"; // Club 2x
    if (val === 135) return "plan-corte-98225ae6-edc5-4a75-9200-510cb35095a5"; // Club 3x
    if (val === 170) return "plan-corte-decd0d41-7176-4751-80df-096bf8693aea"; // Club 4x
    if (val === 160) return "plan-corte-barba-2x"; // Premium 2x
    if (val === 230) return "plan-corte-barba-3x"; // Premium 3x
    if (val === 340) return "plan-corte-barba-4x"; // Premium 4x
    if (val === 180) return "plan-full-2x"; // Deluxe 2x
    if (val === 250) return "plan-full-3x"; // Deluxe 3x
    if (val === 380) return "plan-full-4x"; // Deluxe 4x
  }

  return null;
}

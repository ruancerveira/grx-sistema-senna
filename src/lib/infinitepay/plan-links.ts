/**
 * Mapa de links oficiais de planos da InfinitePay para o Studio Senna.
 * O banco de dados (`plans.payment_link`) tem prioridade; este mapa atua como catálogo homologado.
 */
export const INFINITEPAY_PLAN_LINKS: Record<string, string> = {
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
 * Retorna o link oficial da InfinitePay para o plano informado.
 */
export function getInfinitePayLink(plan: { id: string; customPrice?: boolean; name?: string; paymentLink?: string | null } | string): string | null {
  if (typeof plan === "object" && plan.paymentLink) return plan.paymentLink;
  const planId = typeof plan === "string" ? plan : plan.id;
  return INFINITEPAY_PLAN_LINKS[planId] ?? null;
}

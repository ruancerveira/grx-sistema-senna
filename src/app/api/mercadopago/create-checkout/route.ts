import { NextResponse, type NextRequest } from "next/server";
import { clientIp, jsonFail, rateLimitCheckout } from "@/lib/api/http";
import { BARBER_ID, getAppUrl } from "@/lib/config";
import { findActivePlan } from "@/lib/db/repo";
import { createPlanCheckout } from "@/lib/mercadopago/checkout";
import { getMercadoPagoLink } from "@/lib/mercadopago/plan-links";
import { isMercadoPagoConfigured } from "@/lib/mercadopago/server";
import { checkoutSchema, firstZodError } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (!rateLimitCheckout(clientIp(req))) {
    return jsonFail("Muitas tentativas. Aguarde alguns minutos.", 429);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonFail("Corpo da requisição inválido (JSON).", 400);
  }

  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return jsonFail(firstZodError(parsed.error), 400);
  }

  const plan = await findActivePlan(parsed.data.planId);
  if (plan === null) {
    return jsonFail("Plano não encontrado ou inativo.", 404);
  }

  if (plan.customPrice) {
    if (parsed.data.amount === undefined) {
      return jsonFail("Informe o valor mensal do plano personalizado.", 400);
    }
    plan.price = parsed.data.amount;
  }

  const hasDirectLink = getMercadoPagoLink(plan) !== null;
  if (!hasDirectLink && !isMercadoPagoConfigured()) {
    return jsonFail("Pagamentos indisponíveis no momento: link de pagamento não configurado.", 503);
  }

  try {
    const checkout = await createPlanCheckout({
      plan,
      customerEmail: parsed.data.customerEmail,
      customerName: parsed.data.customerName,
      customerCpf: parsed.data.customerCpf,
      customerPhone: parsed.data.customerPhone,
      customCuts: parsed.data.customCuts,
      customBeards: parsed.data.customBeards,
      customEyebrows: parsed.data.customEyebrows,
      barberId: plan.barberId ?? BARBER_ID,
      appUrl: getAppUrl(),
    });
    return NextResponse.json({ url: checkout.url });
  } catch (error: unknown) {
    console.error(
      "[mercadopago:create-checkout]",
      error instanceof Error ? `${error.name}: ${error.message}` : "unknown",
    );

    let friendlyMessage = "Não foi possível iniciar o checkout. Tente novamente.";
    if (typeof error === "object" && error !== null) {
      const err = error as { message?: string; causes?: Array<{ code?: number; description?: string }> };
      if (Array.isArray(err.causes) && err.causes.length > 0) {
        const cause = err.causes[0];
        if (cause?.code === 2067 || cause?.description?.toLowerCase().includes("identification")) {
          friendlyMessage = "O CPF informado não foi reconhecido. Verifique o documento digitado.";
        }
      }
    }

    return jsonFail(friendlyMessage, 400);
  }
}

import { NextResponse, type NextRequest } from "next/server";
import { clientIp, jsonFail, jsonOk, rateLimitCheckout } from "@/lib/api/http";
import { BARBER_ID, getAppUrl } from "@/lib/config";
import { findActivePlan } from "@/lib/db/repo";
import { createPixPayment } from "@/lib/mercadopago/checkout";
import { isMercadoPagoConfigured } from "@/lib/mercadopago/server";
import { createPixPaymentSchema, firstZodError } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (!rateLimitCheckout(clientIp(req))) {
    return jsonFail("Muitas tentativas. Aguarde alguns minutos.", 429);
  }

  if (!isMercadoPagoConfigured()) {
    return jsonFail("Pagamentos indisponíveis: Mercado Pago não configurado.", 503);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonFail("Corpo da requisição inválido (JSON).", 400);
  }

  const parsed = createPixPaymentSchema.safeParse(body);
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

  try {
    const pixData = await createPixPayment({
      plan,
      customerName: parsed.data.customerName,
      customerEmail: parsed.data.customerEmail,
      customerCpf: parsed.data.customerCpf,
      customerPhone: parsed.data.customerPhone,
      customCuts: parsed.data.customCuts,
      customBeards: parsed.data.customBeards,
      customEyebrows: parsed.data.customEyebrows,
      barberId: BARBER_ID,
      appUrl: getAppUrl(),
    });

    return jsonOk(pixData);
  } catch (error: unknown) {
    console.error(
      "[mercadopago:create-pix]",
      error instanceof Error ? `${error.name}: ${error.message}` : "unknown",
    );

    let friendlyMessage = "Não foi possível gerar a cobrança Pix. Verifique os dados e tente novamente.";
    if (typeof error === "object" && error !== null) {
      const err = error as { message?: string; causes?: Array<{ code?: number; description?: string }> };
      if (Array.isArray(err.causes) && err.causes.length > 0) {
        const cause = err.causes[0];
        if (cause?.code === 2067 || cause?.description?.toLowerCase().includes("identification")) {
          friendlyMessage = "O CPF informado não foi reconhecido pela Receita Federal. Verifique o número digitado.";
        }
      } else if (err.message && err.message.toLowerCase().includes("identification")) {
        friendlyMessage = "O CPF informado é inválido para processamento de pagamentos.";
      }
    }

    return jsonFail(friendlyMessage, 400);
  }
}

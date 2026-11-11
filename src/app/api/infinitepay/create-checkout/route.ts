import { NextResponse, type NextRequest } from "next/server";
import { clientIp, jsonFail, rateLimitCheckout } from "@/lib/api/http";
import { findActivePlan, findClientByPhone, insertClient, patchClient, upsertSubscription } from "@/lib/db/repo";
import { getInfinitePayLink } from "@/lib/infinitepay/plan-links";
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

  const link = getInfinitePayLink(plan);
  if (!link) {
    return jsonFail("Link de checkout da InfinitePay não configurado para este plano.", 503);
  }

  // Assegura pré-cadastro do cliente sem sobrescrever dados já existentes
  if (parsed.data.customerPhone) {
    try {
      const existing = await findClientByPhone(parsed.data.customerPhone);
      if (!existing) {
        await insertClient("infinitepay:checkout", {
          name: parsed.data.customerName || "Cliente",
          phone: parsed.data.customerPhone,
          email: parsed.data.customerEmail || null,
          address: "",
          defaultPrice: 0,
          planId: null,
          preferredBarberId: "senna",
          notes: "Pré-cadastro de fluxo de assinatura InfinitePay",
        });
      } else if (!existing.email && parsed.data.customerEmail) {
        await patchClient("infinitepay:checkout", existing.id, {
          email: parsed.data.customerEmail,
        });
      }
    } catch (e) {
      console.warn("[infinitepay:create-checkout] Falha ao pré-cadastrar cliente:", e);
    }
  }

  // Registra/atualiza registro da assinatura
  if (parsed.data.customerEmail || parsed.data.customerPhone) {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const preapprovalKey = `inf_${plan.id}_${(parsed.data.customerPhone || parsed.data.customerEmail).replace(/\D/g, "")}`;

      await upsertSubscription({
        barberId: "senna",
        planId: plan.id,
        customerEmail: parsed.data.customerEmail,
        customerPhone: parsed.data.customerPhone,
        mpPayerId: null,
        mpPreapprovalId: preapprovalKey,
        status: "pending",
        startDate: today,
        endDate: nextMonth,
        amount: plan.price,
        customCuts: parsed.data.customCuts ?? null,
        customBeards: parsed.data.customBeards ?? null,
        customEyebrows: parsed.data.customEyebrows ?? null,
      });
    } catch (e) {
      console.warn("[infinitepay:create-checkout] Falha ao gravar intenção de assinatura:", e);
    }
  }

  return NextResponse.json({ url: link });
}

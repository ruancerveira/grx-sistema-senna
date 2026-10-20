import { NextResponse, type NextRequest } from "next/server";
import { clientIp, jsonFail, jsonOk, rateLimitCheckout } from "@/lib/api/http";
import { BARBER_ID, getAppUrl } from "@/lib/config";
import { findActivePlan, upsertSubscription, linkSubscriptionToClient, findBarber } from "@/lib/db/repo";
import { createPixPayment } from "@/lib/mercadopago/checkout";
import { isMercadoPagoConfigured } from "@/lib/mercadopago/server";
import { createPixPaymentSchema, firstZodError } from "@/lib/validation";
import { getBarberPixSettings, generateBarberDirectPix } from "@/lib/pix/brcode";
import { createAndDispatchNotification } from "@/lib/push/server";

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

  const effectiveBarberId = plan.barberId ?? BARBER_ID;
  const customPix = getBarberPixSettings(effectiveBarberId);

  // Se o barbeiro possuir configuração de Pix direto (ex: Will Senna)
  if (customPix) {
    try {
      const pixData = await generateBarberDirectPix({
        plan,
        customerName: parsed.data.customerName,
        customerEmail: parsed.data.customerEmail,
        customerCpf: parsed.data.customerCpf,
        customerPhone: parsed.data.customerPhone,
        customCuts: parsed.data.customCuts,
        customBeards: parsed.data.customBeards,
        customEyebrows: parsed.data.customEyebrows,
        barberSettings: customPix,
      });

      const today = new Date().toISOString().slice(0, 10);
      const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

      // Persiste a assinatura para o Will Senna com status active e método pix_manual
      await upsertSubscription({
        barberId: effectiveBarberId,
        planId: plan.id,
        customerEmail: parsed.data.customerEmail,
        customerPhone: parsed.data.customerPhone,
        mpPayerId: null,
        mpPreapprovalId: pixData.paymentId,
        status: "active",
        amount: plan.price,
        customCuts: parsed.data.customCuts ?? 0,
        customBeards: parsed.data.customBeards ?? 0,
        customEyebrows: parsed.data.customEyebrows ?? 0,
        startDate: today,
        endDate: nextMonth,
      });

      // Vincula ao cliente imediatamente
      await linkSubscriptionToClient({
        customerEmail: parsed.data.customerEmail,
        customerPhone: parsed.data.customerPhone,
        planId: plan.id,
        paymentMethod: "pix_manual",
        startDate: today,
        endDate: nextMonth,
        customCuts: parsed.data.customCuts,
        customBeards: parsed.data.customBeards,
        customEyebrows: parsed.data.customEyebrows,
        mpPreapprovalId: pixData.paymentId,
      });

      // Notifica o barbeiro
      void (async () => {
        try {
          const barber = await findBarber(effectiveBarberId);
          const barberEmail = barber?.email || "all";
          await createAndDispatchNotification({
            recipientType: "manager",
            recipientId: barberEmail,
            title: "🎉 Novo Plano Feito (PIX Direto)",
            body: `${parsed.data.customerName} gerou Pix para o plano "${plan.name}" (R$ ${plan.price.toFixed(2).replace(".", ",")}) na sua conta Mercado Pago.`,
            category: "plan_created",
            url: "/planos?tab=recorrentistas",
            data: {
              planId: plan.id,
              planName: plan.name,
              customerName: parsed.data.customerName,
              customerEmail: parsed.data.customerEmail,
              customerPhone: parsed.data.customerPhone,
              amount: plan.price,
              paymentMethod: "pix_manual",
              paymentId: pixData.paymentId,
            },
            priority: "high",
          });
        } catch {
          // safe
        }
      })();

      return jsonOk(pixData);
    } catch (err) {
      console.error("[direct-pix:create]", err);
      return jsonFail("Falha ao gerar o QR Code Pix direto.", 500);
    }
  }

  // Fluxo padrão Mercado Pago (Caio Miranda / Studio Senna)
  if (!isMercadoPagoConfigured()) {
    return jsonFail("Pagamentos indisponíveis: Mercado Pago não configurado.", 503);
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
      barberId: effectiveBarberId,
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

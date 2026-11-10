import "server-only";
import { Payment, PreApproval } from "mercadopago";
import { upsertSubscription, findBarber, findClientByPhone, insertClient, patchClient } from "@/lib/db/repo";
import { cleanCpf } from "@/lib/cpf";
import { encodePixRef, encodeSubscriptionRef } from "@/lib/mercadopago/reference";
import { getMercadoPagoConfig } from "@/lib/mercadopago/server";
import { mapMercadoPagoStatus } from "@/lib/mercadopago/status";
import { getMercadoPagoLink } from "@/lib/mercadopago/plan-links";
import { createAndDispatchNotification } from "@/lib/push/server";
import type { Plan } from "@/lib/types";

export interface CreatedCheckout {
  readonly url: string;
  readonly preapprovalId: string;
}

export interface CreatedPixPayment {
  readonly paymentId: string;
  readonly qrCode: string;
  readonly qrCodeBase64: string;
  readonly ticketUrl: string | null;
  readonly expirationDate: string | null;
  readonly amount: number;
  readonly status: string;
}

/**
 * Cria checkout de assinatura recorrente com blindagem antifraude.
 * Prioriza o link direto homologado (InfinitePay / Checkout Online) quando configurado no plano.
 */
export async function createPlanCheckout(input: {
  plan: Plan;
  customerEmail: string;
  customerName?: string;
  customerCpf?: string;
  customerPhone?: string;
  customCuts?: number;
  customBeards?: number;
  customEyebrows?: number;
  barberId: string;
  appUrl: string;
}): Promise<CreatedCheckout> {
  const effectiveBarberId = input.plan.barberId ?? input.barberId;
  const amount = Math.round(input.plan.price * 100) / 100;

  // Assegura pré-cadastro do cliente sem sobrescrever plano ativo ou dados de clientes já existentes
  if (input.customerPhone) {
    try {
      const existing = await findClientByPhone(input.customerPhone);
      if (!existing) {
        await insertClient("checkout", {
          name: input.customerName || "Cliente",
          phone: input.customerPhone,
          email: input.customerEmail || null,
          address: "",
          defaultPrice: 0,
          planId: null,
          preferredBarberId: effectiveBarberId,
          notes: "Pré-cadastro de fluxo de pagamento",
        });
      } else if (!existing.email && input.customerEmail) {
        await patchClient("checkout", existing.id, {
          email: input.customerEmail,
        });
      }
    } catch (e) {
      console.warn("[createPlanCheckout] Falha ao pré-cadastrar cliente:", e);
    }
  }

  // Se houver link direto pré-configurado (InfinitePay / Link de Pagamento do Plano), utiliza diretamente
  const directLink = getMercadoPagoLink(input.plan);
  if (directLink) {
    const today = new Date().toISOString().slice(0, 10);
    const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const preapprovalKey = `direct_${input.plan.id}_${(input.customerPhone || input.customerEmail).replace(/\D/g, "") || input.customerEmail.trim().toLowerCase()}`;

    if (input.customerEmail || input.customerPhone) {
      try {
        await upsertSubscription({
          barberId: effectiveBarberId,
          planId: input.plan.id,
          customerEmail: input.customerEmail,
          customerPhone: input.customerPhone,
          mpPayerId: null,
          mpPreapprovalId: preapprovalKey,
          status: "pending",
          amount,
          customCuts: input.customCuts ?? 0,
          customBeards: input.customBeards ?? 0,
          customEyebrows: input.customEyebrows ?? 0,
          startDate: today,
          endDate: nextMonth,
        });
      } catch (e) {
        console.warn("[createPlanCheckout] Falha ao salvar intenção preliminar:", e);
      }
    }

    void (async () => {
      try {
        const barber = await findBarber(effectiveBarberId);
        const barberEmail = barber?.email || "all";
        await createAndDispatchNotification({
          recipientType: "manager",
          recipientId: barberEmail,
          title: "🎉 Novo Checkout de Plano Iniciado",
          body: `${input.customerName || input.customerEmail} iniciou o pagamento do plano "${input.plan.name}" (R$ ${amount.toFixed(2).replace(".", ",")}) pelo link de pagamento.`,
          category: "plan_created",
          url: "/planos?tab=recorrentistas",
          data: {
            planId: input.plan.id,
            planName: input.plan.name,
            customerName: input.customerName,
            customerEmail: input.customerEmail,
            customerPhone: input.customerPhone,
            amount,
            paymentMethod: "mercadopago",
          },
          priority: "high",
        });
      } catch {
        // safe fallback
      }
    })();

    return {
      url: directLink,
      preapprovalId: preapprovalKey,
    };
  }

  const config = getMercadoPagoConfig();
  if (config === null) {
    throw new Error("Gateway de pagamento não configurado.");
  }

  const preapprovalBody = {
    reason: input.plan.name,
    external_reference: encodeSubscriptionRef(
      effectiveBarberId,
      input.plan.id,
      input.customCuts ?? 0,
      input.customBeards ?? 0,
      input.customEyebrows ?? 0,
    ),
    payer_email: input.customerEmail,
    back_url: `${input.appUrl}/assinatura?checkout=success`,
    status: "pending",
    auto_recurring: {
      frequency: 1,
      frequency_type: "months",
      transaction_amount: amount,
      currency_id: "BRL",
    },
  } as Parameters<InstanceType<typeof PreApproval>["create"]>[0]["body"];

  const created = await new PreApproval(config).create({
    body: preapprovalBody,
    requestOptions: { idempotencyKey: crypto.randomUUID() },
  });
  const url = created.init_point;
  const preapprovalId = created.id;
  if (url === undefined || url.length === 0 || preapprovalId === undefined) {
    throw new Error("O gateway não devolveu o link de checkout.");
  }
  await upsertSubscription({
    barberId: effectiveBarberId,
    planId: input.plan.id,
    customerEmail: input.customerEmail,
    customerPhone: input.customerPhone,
    mpPayerId: created.payer_id === undefined ? null : String(created.payer_id),
    mpPreapprovalId: preapprovalId,
    status: mapMercadoPagoStatus(created.status),
    amount,
    customCuts: input.customCuts ?? 0,
    customBeards: input.customBeards ?? 0,
    customEyebrows: input.customEyebrows ?? 0,
  });

  void (async () => {
    try {
      const barber = await findBarber(effectiveBarberId);
      const barberEmail = barber?.email || "all";
      await createAndDispatchNotification({
        recipientType: "manager",
        recipientId: barberEmail,
        title: "🎉 Novo Plano Feito",
        body: `${input.customerName || input.customerEmail} iniciou adesão ao plano "${input.plan.name}" (R$ ${amount.toFixed(2).replace(".", ",")}).`,
        category: "plan_created",
        url: "/planos?tab=recorrentistas",
        data: {
          planId: input.plan.id,
          planName: input.plan.name,
          customerName: input.customerName,
          customerEmail: input.customerEmail,
          customerPhone: input.customerPhone,
          amount,
          paymentMethod: "mercadopago",
        },
        priority: "high",
      });
    } catch {
      // safe fallback
    }
  })();

  return { url, preapprovalId };
}

/**
 * Cria cobrança Pix instantânea via API v1/payments do Mercado Pago.
 * Retorna QR Code em Base64 e Copia-e-Cola para renderização no próprio sistema.
 */
export async function createPixPayment(input: {
  plan: Plan;
  customerName: string;
  customerEmail: string;
  customerCpf: string;
  customerPhone?: string;
  customCuts?: number;
  customBeards?: number;
  customEyebrows?: number;
  barberId: string;
  appUrl: string;
}): Promise<CreatedPixPayment> {
  const config = getMercadoPagoConfig();
  if (config === null) {
    throw new Error("Mercado Pago não configurado.");
  }

  const amount = Math.round(input.plan.price * 100) / 100;
  const nameParts = input.customerName.trim().split(/\s+/);
  const firstName = nameParts[0] ?? input.customerName;
  const lastName = nameParts.slice(1).join(" ") || firstName;
  const docDigits = cleanCpf(input.customerCpf);

  const payment = new Payment(config);
  const response = await payment.create({
    body: {
      transaction_amount: amount,
      description: `Mensalidade ${input.plan.name} - Studio Senna`,
      payment_method_id: "pix",
      external_reference: encodePixRef(
        input.barberId,
        input.plan.id,
        input.customerEmail,
        input.customCuts ?? 0,
        input.customBeards ?? 0,
        input.customEyebrows ?? 0,
      ),
      notification_url: `${input.appUrl}/api/webhooks/mercadopago`,
      payer: {
        email: input.customerEmail,
        first_name: firstName,
        last_name: lastName,
        identification: {
          type: "CPF",
          number: docDigits,
        },
      },
    },
    requestOptions: { idempotencyKey: crypto.randomUUID() },
  });

  const paymentId = response.id ? String(response.id) : null;
  const pointOfInteraction = response.point_of_interaction;
  const transactionData = pointOfInteraction?.transaction_data;
  const qrCode = transactionData?.qr_code;
  const qrCodeBase64 = transactionData?.qr_code_base64;

  if (!paymentId || !qrCode || !qrCodeBase64) {
    throw new Error("Mercado Pago não retornou as credenciais do QR Code Pix.");
  }

  // Assinatura será persistida somente quando o pagamento for efetivamente aprovado via Webhook ou Polling

  void (async () => {
    try {
      const barber = await findBarber(input.plan.barberId ?? "senna");
      const barberEmail = barber?.email || "all";
      await createAndDispatchNotification({
        recipientType: "manager",
        recipientId: barberEmail,
        title: "🎉 Novo Plano Feito (PIX)",
        body: `${input.customerName} gerou cobrança PIX para o plano "${input.plan.name}" (R$ ${amount.toFixed(2).replace(".", ",")}).`,
        category: "plan_created",
        url: "/planos?tab=recorrentistas",
        data: {
          planId: input.plan.id,
          planName: input.plan.name,
          customerName: input.customerName,
          customerEmail: input.customerEmail,
          customerPhone: input.customerPhone,
          amount,
          paymentMethod: "pix",
          paymentId,
        },
        priority: "high",
      });
    } catch {
      // safe fallback
    }
  })();

  return {
    paymentId,
    qrCode,
    qrCodeBase64,
    ticketUrl: transactionData?.ticket_url ?? null,
    expirationDate: response.date_of_expiration ?? null,
    amount,
    status: response.status ?? "pending",
  };
}

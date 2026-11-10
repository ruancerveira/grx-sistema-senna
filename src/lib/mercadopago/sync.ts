import "server-only";
import { Invoice, Payment, PreApproval } from "mercadopago";
import { BARBER_ID } from "@/lib/config";
import {
  deleteSubscriptionByPreapprovalId,
  findActivePlan,
  findBarber,
  findSubscriptionEmail,
  findSubscriptionPhone,
  linkSubscriptionToClient,
  upsertSubscription,
} from "@/lib/db/repo";

import { decodePixRef, decodeSubscriptionRef } from "@/lib/mercadopago/reference";
import { getMercadoPagoConfig } from "@/lib/mercadopago/server";
import { asMoneyAmount, mapMercadoPagoStatus } from "@/lib/mercadopago/status";
import { resolvePlanIdFromMpData } from "@/lib/mercadopago/plan-links";
import { createAndDispatchNotification } from "@/lib/push/server";

function payerIdOf(value: number | undefined): string | null {
  return value === undefined ? null : String(value);
}

function isoDateOf(value: string | null | undefined): string | null {
  if (value === null || value === undefined || value.length === 0) return null;
  return value.length >= 10 ? value.slice(0, 10) : value;
}

function numberOrZero(value: number | null | undefined): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return 0;
}

export async function syncPreapprovalById(
  preapprovalId: string,
  rejectionCode: string | null = null,
): Promise<void> {
  const config = getMercadoPagoConfig();
  if (config === null) {
    throw new Error("Mercado Pago não configurado.");
  }
  const preapproval = await new PreApproval(config).get({ id: preapprovalId });
  const id = preapproval.id;
  if (id === undefined || id.length === 0) {
    console.warn("[mercadopago:sync] Preapproval sem id.");
    return;
  }
  const ref = decodeSubscriptionRef(preapproval.external_reference);
  let planId = ref?.planId ?? null;
  let customCuts = ref?.customCuts ?? 0;
  let customBeards = ref?.customBeards ?? 0;
  let customEyebrows = ref?.customEyebrows ?? 0;

  // Se o link foi criado manualmente no Mercado Pago, external_reference é nulo: resolve pelo título ou valor
  if (!planId) {
    planId = resolvePlanIdFromMpData(
      preapproval.reason,
      preapproval.auto_recurring?.transaction_amount,
    );
  }

  if (!planId) {
    console.warn("[mercadopago:sync] Assinatura sem plano identificado:", preapproval.reason);
    return;
  }

  // O Mercado Pago devolve payer_email vazio nos webhooks "pending".
  // Preserva o e-mail digitado no checkout em vez de sobrescrever com vazio.
  const payerEmail =
    preapproval.payer_email !== undefined && preapproval.payer_email.length > 0
      ? preapproval.payer_email
      : await findSubscriptionEmail(id);
  const customerPhone = await findSubscriptionPhone(id);

  const normalizedStatus = mapMercadoPagoStatus(preapproval.status);

  // Tentativas incompletas/recusadas no checkout não devem ser exportadas ao sistema
  if (normalizedStatus === "incomplete") {
    return;
  }

  await upsertSubscription({
    barberId: BARBER_ID,
    planId,
    customerEmail: payerEmail,
    mpPayerId: payerIdOf(preapproval.payer_id) || null,
    mpPreapprovalId: id,
    status: normalizedStatus,
    rejectionCode: null,
    amount: asMoneyAmount(preapproval.auto_recurring?.transaction_amount),
    nextPaymentDate: isoDateOf(preapproval.next_payment_date),
    chargedAmount: numberOrZero(preapproval.summarized?.charged_amount),
    chargedQuantity: numberOrZero(preapproval.summarized?.charged_quantity),
    lastChargedDate: isoDateOf(preapproval.summarized?.last_charged_date),
    customCuts,
    customBeards,
    customEyebrows,
  });

  if (normalizedStatus === "active") {
    const today = new Date().toISOString().slice(0, 10);
    const nextPaymentDate =
      isoDateOf(preapproval.next_payment_date) ||
      new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    await linkSubscriptionToClient({
      customerEmail: payerEmail,
      customerPhone,
      planId,
      paymentMethod: "mercadopago",
      startDate: today,
      endDate: nextPaymentDate,
      customCuts,
      customBeards,
      customEyebrows,
      mpPreapprovalId: id,
    });

    void (async () => {
      try {
        const plan = await findActivePlan(planId);
        const planName = plan?.name || preapproval.reason || "Plano de Assinatura";
        const clientIdentifier = payerEmail || "Cliente";
        const amountVal = asMoneyAmount(preapproval.auto_recurring?.transaction_amount);
        const barber = await findBarber(plan?.barberId ?? "senna");
        const barberEmail = barber?.email || "all";
        await createAndDispatchNotification({
          recipientType: "manager",
          recipientId: barberEmail,
          title: "💳 Pagamento de Plano Aceito",
          body: `Pagamento de R$ ${amountVal.toFixed(2).replace(".", ",")} aprovado no Cartão de Crédito para o plano "${planName}" (${clientIdentifier}).`,
          category: "plan_payment_approved",
          url: "/planos?tab=recorrentistas",
          data: {
            planId,
            planName,
            amount: amountVal,
            payerEmail,
            paymentMethod: "credit_card",
            preapprovalId: id,
          },
          priority: "high",
        });
      } catch (e) {
        console.error("[syncPreapprovalById] Erro ao notificar pagamento aceito:", e);
      }
    })();

  }
}

export async function syncAuthorizedPaymentById(invoiceId: string): Promise<void> {
  const config = getMercadoPagoConfig();
  if (config === null) {
    throw new Error("Mercado Pago não configurado.");
  }
  const invoice = await new Invoice(config).get({ id: invoiceId });
  const preapprovalId = invoice.preapproval_id;
  if (preapprovalId === undefined || preapprovalId.length === 0) {
    console.warn("[mercadopago:sync] Fatura sem preapproval_id.");
    return;
  }

  // Se o pagamento da fatura deu recusado, não há necessidade de exportar essa informação ao sistema
  if (invoice.payment?.status === "rejected") {
    console.info(
      `[mercadopago:sync] Fatura ${invoiceId} recusada (${invoice.payment.status_detail ?? "rejected"}). Não exportada ao sistema.`,
    );
    return;
  }

  await syncPreapprovalById(preapprovalId);
}

export async function syncPaymentById(paymentId: string): Promise<{
  approved: boolean;
  status: string;
  statusDetail: string | null;
}> {
  const config = getMercadoPagoConfig();
  if (config === null) {
    throw new Error("Mercado Pago não configurado.");
  }
  const payment = await new Payment(config).get({ id: paymentId });
  const status = payment.status ?? "pending";
  const statusDetail = payment.status_detail ?? null;
  const isApproved = status === "approved";

  let planId: string | null = null;
  let customerEmail = payment.payer?.email?.trim().toLowerCase() ?? null;
  let customCuts = 0;
  let customBeards = 0;
  let customEyebrows = 0;
  let barberId = BARBER_ID;

  const ref = decodePixRef(payment.external_reference);
  if (ref !== null && ref.barberId === BARBER_ID) {
    planId = ref.planId;
    customerEmail = ref.customerEmail?.trim().toLowerCase() || customerEmail;
    customCuts = ref.customCuts ?? 0;
    customBeards = ref.customBeards ?? 0;
    customEyebrows = ref.customEyebrows ?? 0;
    barberId = ref.barberId;
  } else {
    // Pagamento via link direto do Mercado Pago ou sem external_reference
    planId = resolvePlanIdFromMpData(
      payment.description,
      payment.transaction_amount,
    );
  }

  const isCreditCard = payment.payment_type_id === "credit_card";
  const preapprovalId = isCreditCard ? `card_${paymentId}` : `pix_${paymentId}`;

  if (planId !== null) {
    const amount = asMoneyAmount(payment.transaction_amount);

    if (isApproved) {
      // 30 dias de validade a partir de hoje
      const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const today = new Date().toISOString().slice(0, 10);

      await upsertSubscription({
        barberId,
        planId,
        customerEmail,
        customerPhone: await findSubscriptionPhone(preapprovalId),
        mpPayerId: payment.payer?.id ? String(payment.payer.id) : null,
        mpPreapprovalId: preapprovalId,
        status: "active",
        amount,
        nextPaymentDate: nextMonth,
        chargedAmount: amount,
        chargedQuantity: 1,
        lastChargedDate: today,
        customCuts,
        customBeards,
        customEyebrows,
        rejectionCode: null,
      });

      // Vincula ao cliente na tabela clients
      await linkSubscriptionToClient({
        customerEmail,
        customerPhone: await findSubscriptionPhone(preapprovalId),
        planId,
        paymentMethod: isCreditCard ? "mercadopago" : "pix_manual",
        startDate: today,
        endDate: nextMonth,
        customCuts,
        customBeards,
        customEyebrows,
        mpPreapprovalId: preapprovalId,
      });

      void (async () => {
        try {
          const plan = await findActivePlan(planId);
          const planName = plan?.name || payment.description || "Plano de Assinatura";
          const barber = await findBarber(plan?.barberId ?? barberId ?? "senna");
          const barberEmail = barber?.email || "all";
          const methodLabel = isCreditCard ? "Cartão de Crédito" : "PIX";
          await createAndDispatchNotification({
            recipientType: "manager",
            recipientId: barberEmail,
            title: `💳 Pagamento de Plano Aceito (${methodLabel})`,
            body: `Pagamento ${methodLabel} de R$ ${amount.toFixed(2).replace(".", ",")} confirmado para o plano "${planName}" (${customerEmail || "Cliente"}).`,
            category: "plan_payment_approved",
            url: "/planos?tab=recorrentistas",
            data: {
              planId,
              planName,
              amount,
              payerEmail: customerEmail,
              paymentMethod: isCreditCard ? "credit_card" : "pix",
              paymentId,
            },
            priority: "high",
          });
        } catch (e) {
          console.error("[syncPaymentById] Erro ao notificar pagamento aceito:", e);
        }
      })();

    } else if (status === "rejected" || status === "cancelled") {
      // Quando der pagamento recusado ou cancelado, remove registros preliminares
      await deleteSubscriptionByPreapprovalId(preapprovalId);
      console.info(
        `[mercadopago:sync] Pagamento ${paymentId} recusado/cancelado (${statusDetail ?? status}). Removido/não exportado ao sistema.`,
      );
    }
  }

  return {
    approved: isApproved,
    status,
    statusDetail,
  };
}

export async function syncMercadoPagoByEmail(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) return;

  const config = getMercadoPagoConfig();
  if (!config) return;

  try {
    const paymentApi = new Payment(config);
    const pSearch = await paymentApi.search({
      options: {
        limit: 20,
        sort: "date_created",
        criteria: "desc",
      },
    });

    const matchingPayments = (pSearch.results ?? []).filter(
      (p) =>
        p.status === "approved" &&
        p.payer?.email?.trim().toLowerCase() === cleanEmail,
    );

    for (const p of matchingPayments) {
      if (p.id) {
        await syncPaymentById(String(p.id));
      }
    }

    const paApi = new PreApproval(config);
    const paSearch = await paApi.search({
      options: {
        payer_email: cleanEmail,
        limit: 10,
      },
    });

    const matchingPas = (paSearch.results ?? []).filter(
      (pa) =>
        pa.id &&
        (pa.status === "authorized" || pa.status === "pending"),
    );

    for (const pa of matchingPas) {
      if (pa.id) {
        await syncPreapprovalById(pa.id);
      }
    }
  } catch (error) {
    console.warn("[mercadopago:syncByEmail] Erro ao sincronizar pagamentos por email:", error);
  }
}

export async function dispatchMercadoPagoTopic(topic: string, dataId: string): Promise<void> {
  const normalized = topic.toLowerCase();
  if (
    normalized === "subscription_preapproval" ||
    normalized === "preapproval" ||
    normalized === "subscription"
  ) {
    await syncPreapprovalById(dataId);
    return;
  }
  if (
    normalized === "subscription_authorized_payment" ||
    normalized === "authorized_payment" ||
    normalized === "invoice"
  ) {
    await syncAuthorizedPaymentById(dataId);
    return;
  }
  if (normalized === "payment") {
    await syncPaymentById(dataId);
  }
}

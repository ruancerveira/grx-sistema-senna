import { admin, writeAudit, safeNotify } from './core';
import { findBarber } from './barbers';
import { canBarberAccessClient } from './clients';
import type { Subscription } from "@/lib/types";


export interface RawSubscription {
  id: string;
  barber_id: string;
  plan_id: string;
  customer_email: string | null;
  customer_phone: string | null;
  mp_payer_id: string | null;
  mp_preapproval_id: string;
  status: string;
  rejection_code: string | null;
  amount: number | string;
  next_payment_date: string | null;
  charged_amount: number | string | null;
  charged_quantity: number | string | null;
  last_charged_date: string | null;
  custom_cuts: number | null;
  custom_beards: number | null;
  custom_eyebrows: number | null;
  start_date: string | null;
  end_date: string | null;
  cancel_requested_at: string | null;
  canceled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UpsertSubscriptionInput {
  barberId: string;
  planId: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  mpPayerId?: string | null;
  mpPreapprovalId: string;
  status: string;
  rejectionCode?: string | null;
  amount: number;
  nextPaymentDate?: string | null;
  chargedAmount?: number;
  chargedQuantity?: number;
  lastChargedDate?: string | null;
  customCuts?: number | null;
  customBeards?: number | null;
  customEyebrows?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  cancelRequestedAt?: string | null;
  canceledAt?: string | null;
}

export async function sellPlan(
  actor: string,
  clientId: string,
  planId: string,
  paymentMethod: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = admin();
  const { data: plan } = await db.from("plans").select("price").eq("id", planId).single();
  const planData = plan as { price: number } | null;
  if (!planData) return { ok: false, error: "Plano não encontrado." };

  let feeAmount = 0;
  let netPrice = Number(planData.price);

  if (paymentMethod) {
    const { data: fee } = await db
      .from("payment_fees_config")
      .select("fee_percentage")
      .eq("module", "plan")
      .eq("method", paymentMethod)
      .maybeSingle();
    const feeData = fee as { fee_percentage: number } | null;
    if (feeData) {
      const pct = Number(feeData.fee_percentage);
      feeAmount = netPrice * (pct / 100);
      netPrice = netPrice - feeAmount;
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const { error } = await db.from("clients").update({
    plan_id: planId,
    payment_method: paymentMethod,
    fee_amount: feeAmount,
    net_price: netPrice,
    plan_start_date: today,
    plan_end_date: nextMonth,
    plan_canceled_at: null,
  }).eq("id", clientId);

  if (error) return { ok: false, error: "Falha ao vincular plano." };
  await writeAudit(actor, "editar", "cliente", clientId, `Plano vinculado (Venda via ${paymentMethod}).`);
  return { ok: true };
}

export async function cancelCustomerPlan(
  phone: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = admin();
  const { data: allClients } = await db.from("clients").select("id, phone, name, preferred_barber_id");
  const clients = (allClients ?? []) as { id: string; phone: string; name: string; preferred_barber_id?: string | null }[];

  const phoneDigits = (phone || "").replace(/\D/g, "");
  const normSuffix = phoneDigits.slice(-8);

  const client = clients.find((c) => {
    const cDigits = (c.phone || "").replace(/\D/g, "");
    return (
      cDigits === phoneDigits ||
      (cDigits.length >= 8 && phoneDigits.length >= 8 &&
        (cDigits.endsWith(normSuffix) || phoneDigits.endsWith(cDigits.slice(-8))))
    );
  });

  if (!client) return { ok: false, error: "Cliente não encontrado." };

  const { error } = await db.from("clients").update({
    plan_id: null,
    plan_canceled_at: new Date().toISOString(),
  }).eq("id", client.id);

  if (error) return { ok: false, error: "Falha ao cancelar plano." };
  await writeAudit("Portal do Cliente", "editar", "cliente", client.id, "Plano cancelado pelo cliente.");

  const barber = client.preferred_barber_id ? await findBarber(client.preferred_barber_id) : null;
  const barberEmail = barber?.email || "all";

  await safeNotify({
    recipientType: "manager", recipientId: barberEmail,
    title: "⚠️ Assinatura Cancelada",
    body: `O cliente ${client.name || phone} cancelou o plano de assinatura.`,
    category: "plan_cancellation_requested", url: "/clientes",
    data: { clientId: client.id, phone },
  });


  return { ok: true };
}

export interface LinkSubscriptionInput {
  customerEmail?: string | null;
  customerPhone?: string | null;
  planId: string;
  paymentMethod: "mercadopago" | "pix_manual";
  startDate?: string | null;
  endDate?: string | null;
  customCuts?: number | null;
  customBeards?: number | null;
  customEyebrows?: number | null;
  mpPreapprovalId?: string;
}

export async function linkSubscriptionToClient(
  params: LinkSubscriptionInput,
): Promise<boolean> {
  const db = admin();
  let client: { id: string; phone: string; email: string | null } | null = null;

  // 1. Tenta encontrar por e-mail de forma resiliente (sem quebrar por duplicatas)
  if (params.customerEmail && params.customerEmail.includes("@")) {
    const { data } = await db
      .from("clients")
      .select("id, phone, email, active")
      .ilike("email", params.customerEmail.trim())
      .order("active", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1);
    if (data && data.length > 0) {
      client = data[0] as { id: string; phone: string; email: string | null };
    }
  }

  // 2. Se não encontrou por e-mail, tenta por telefone
  if (!client && params.customerPhone) {
    const phoneDigits = params.customerPhone.replace(/\D/g, "");
    if (phoneDigits) {
      const normSuffix = phoneDigits.slice(-8);
      const { data: allClients } = await db
        .from("clients")
        .select("id, phone, email, active")
        .order("active", { ascending: false });
      if (allClients) {
        const match = (allClients as { id: string; phone: string; email: string | null }[]).find((c) => {
          const cDigits = (c.phone || "").replace(/\D/g, "");
          return (
            cDigits === phoneDigits ||
            (cDigits.length >= 8 && phoneDigits.length >= 8 &&
              (cDigits.endsWith(normSuffix) || phoneDigits.endsWith(cDigits.slice(-8))))
          );
        });
        if (match) client = match;
      }
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  // 3. Se não encontrou cliente, cadastra automaticamente como ativo para novas assinaturas
  if (!client) {
    const fallbackName = (params.customerEmail ? params.customerEmail.split("@")[0] : "Cliente").slice(0, 50);
    const { data: created, error } = await db
      .from("clients")
      .insert({
        name: fallbackName,
        phone: params.customerPhone || "",
        email: params.customerEmail || null,
        plan_id: params.planId,
        plan_start_date: params.startDate || today,
        plan_end_date: params.endDate || nextMonth,
        custom_cuts: params.customCuts ?? 0,
        custom_beards: params.customBeards ?? 0,
        custom_eyebrows: params.customEyebrows ?? 0,
        active: true,
      })
      .select("id, phone, email")
      .single();

    if (!error && created) {
      return true;
    }
    return false;
  }

  // 4. Se encontrou, atualiza dados, reativa caso estivesse arquivado e renova a vigência
  const updateData: Record<string, unknown> = {
    plan_id: params.planId,
    plan_start_date: params.startDate || today,
    plan_end_date: params.endDate || nextMonth,
    plan_canceled_at: null,
    cancel_requested_at: null,
    active: true, // Reativa o cliente excluído/arquivado
  };

  if (params.customCuts != null) updateData.custom_cuts = params.customCuts;
  if (params.customBeards != null) updateData.custom_beards = params.customBeards;
  if (params.customEyebrows != null) updateData.custom_eyebrows = params.customEyebrows;
  if (params.customerEmail && (!client.email || client.email.trim() === "")) {
    updateData.email = params.customerEmail.trim();
  }
  if (params.customerPhone && (!client.phone || client.phone.trim() === "")) {
    updateData.phone = params.customerPhone.trim();
  }

  await db.from("clients").update(updateData).eq("id", client.id);

  return true;
}

export async function syncCustomerEmailPlan(
  phone: string,
  email: string,
): Promise<{ ok: true; data: { planName: string | null } } | { ok: false; error: string }> {
  const db = admin();
  const cleanEmail = (email || "").trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    return { ok: false, error: "E-mail inválido." };
  }

  const { data: allClients } = await db.from("clients").select("id, phone, plan_id, name");
  const clients = (allClients ?? []) as { id: string; phone: string; plan_id: string | null; name: string }[];

  const phoneDigits = (phone || "").replace(/\D/g, "");
  const normSuffix = phoneDigits.slice(-8);

  const client = clients.find((c) => {
    const cDigits = (c.phone || "").replace(/\D/g, "");
    return (
      cDigits === phoneDigits ||
      (cDigits.length >= 8 && phoneDigits.length >= 8 &&
        (cDigits.endsWith(normSuffix) || phoneDigits.endsWith(cDigits.slice(-8))))
    );
  });

  if (!client) return { ok: false, error: "Cliente não encontrado." };

  await db.from("clients").update({ email: cleanEmail }).eq("id", client.id);

  // Busca se existe assinatura ativa com este e-mail
  const { data: subData } = await db
    .from("subscriptions")
    .select("*")
    .ilike("customer_email", cleanEmail)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (subData) {
    const rawSub = subData as RawSubscription;
    await linkSubscriptionToClient({
      customerEmail: cleanEmail,
      customerPhone: client.phone,
      planId: rawSub.plan_id,
      paymentMethod: rawSub.mp_preapproval_id.startsWith("pix_") ? "pix_manual" : "mercadopago",
      startDate: rawSub.start_date,
      endDate: rawSub.end_date || rawSub.next_payment_date,
      customCuts: rawSub.custom_cuts,
      customBeards: rawSub.custom_beards,
      customEyebrows: rawSub.custom_eyebrows,
      mpPreapprovalId: rawSub.mp_preapproval_id,
    });

    const { data: p } = await db.from("plans").select("name").eq("id", rawSub.plan_id).maybeSingle();
    const planName = (p as { name: string } | null)?.name ?? "Plano de Assinatura";
    return { ok: true, data: { planName } };
  }

  if (client.plan_id) {
    const { data: p } = await db.from("plans").select("name").eq("id", client.plan_id).maybeSingle();
    const planName = (p as { name: string } | null)?.name ?? "Plano de Assinatura";
    return { ok: true, data: { planName } };
  }

  return {
    ok: false,
    error: "Nenhuma assinatura ativa encontrada para este e-mail no Mercado Pago. Verifique se digitou o mesmo e-mail usado no pagamento.",
  };
}

export async function listSubscriptions(barberId?: string): Promise<Subscription[]> {
  const db = admin();
  let query = db.from("subscriptions").select("*").order("created_at", { ascending: false });
  if (barberId === "senna") {
    query = query.in("barber_id", ["senna", "barbearia-caio"]);
  } else if (barberId) {
    query = query.eq("barber_id", barberId);
  }

  const { data, error } = await query;
  if (error || !data) return [];

  return (data as RawSubscription[]).map((r) => ({
    id: r.id,
    barberId: r.barber_id === "barbearia-caio" ? "senna" : r.barber_id,
    planId: r.plan_id,

    customerEmail: r.customer_email,
    customerPhone: r.customer_phone ?? undefined,
    mpPayerId: r.mp_payer_id,
    mpPreapprovalId: r.mp_preapproval_id,
    status: r.status as Subscription["status"],
    rejectionCode: r.rejection_code,
    amount: Number(r.amount) || 0,
    nextPaymentDate: r.next_payment_date,
    chargedAmount: Number(r.charged_amount || 0),
    chargedQuantity: Number(r.charged_quantity || 0),
    lastChargedDate: r.last_charged_date,
    customCuts: r.custom_cuts ?? undefined,
    customBeards: r.custom_beards ?? undefined,
    customEyebrows: r.custom_eyebrows ?? undefined,
    startDate: r.start_date ?? undefined,
    endDate: r.end_date ?? undefined,
    cancelRequestedAt: r.cancel_requested_at ?? undefined,
    canceledAt: r.canceled_at ?? undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function upsertSubscription(
  sub: UpsertSubscriptionInput,
): Promise<RawSubscription | null> {
  const db = admin();
  const row: Record<string, unknown> = {
    barber_id: sub.barberId,
    plan_id: sub.planId,
    customer_email: sub.customerEmail || null,
    mp_payer_id: sub.mpPayerId || null,
    mp_preapproval_id: sub.mpPreapprovalId,
    status: sub.status,
    amount: Number(sub.amount) || 0,
    updated_at: new Date().toISOString(),
  };

  if (sub.customerPhone !== undefined) row.customer_phone = sub.customerPhone;
  if (sub.nextPaymentDate !== undefined) row.next_payment_date = sub.nextPaymentDate;
  if (sub.chargedAmount !== undefined) row.charged_amount = Number(sub.chargedAmount) || 0;
  if (sub.chargedQuantity !== undefined) row.charged_quantity = Number(sub.chargedQuantity) || 0;
  if (sub.lastChargedDate !== undefined) row.last_charged_date = sub.lastChargedDate;
  if (sub.rejectionCode) row.rejection_code = sub.rejectionCode;
  if (sub.customCuts !== undefined) row.custom_cuts = sub.customCuts;
  if (sub.customBeards !== undefined) row.custom_beards = sub.customBeards;
  if (sub.customEyebrows !== undefined) row.custom_eyebrows = sub.customEyebrows;
  if (sub.startDate !== undefined) row.start_date = sub.startDate;
  if (sub.endDate !== undefined) row.end_date = sub.endDate;
  if (sub.cancelRequestedAt !== undefined) row.cancel_requested_at = sub.cancelRequestedAt;
  if (sub.canceledAt !== undefined) row.canceled_at = sub.canceledAt;

  const { data, error } = await db
    .from("subscriptions")
    .upsert(row, { onConflict: "mp_preapproval_id" })
    .select()
    .maybeSingle();

  if (error) {
    console.error("[repo:upsertSubscription] Erro:", error);
    return null;
  }
  return data as RawSubscription | null;
}

export async function deleteSubscriptionByPreapprovalId(id: string): Promise<boolean> {
  const { error } = await admin().from("subscriptions").delete().eq("mp_preapproval_id", id);
  return !error;
}

export async function findSubscriptionEmail(mpPreapprovalId: string): Promise<string | null> {
  const { data } = await admin()
    .from("subscriptions")
    .select("customer_email")
    .eq("mp_preapproval_id", mpPreapprovalId)
    .maybeSingle();
  return (data as { customer_email: string } | null)?.customer_email || null;
}

export async function findSubscriptionPhone(mpPreapprovalId: string): Promise<string | null> {
  const { data } = await admin()
    .from("subscriptions")
    .select("customer_phone")
    .eq("mp_preapproval_id", mpPreapprovalId)
    .limit(1)
    .maybeSingle();
  return (data as { customer_phone?: string | null } | null)?.customer_phone || null;
}

export async function cancelSubscriptionStaff(
  actor: string,
  input: { type: "mercadopago" | "manual"; targetId: string },
  barberScope?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = admin();
  const now = new Date().toISOString();

  const normalizedScope =
    barberScope === "barbearia-caio" ? "senna" : barberScope;

  if (input.type === "mercadopago") {
    const { data: sub, error: findErr } = await db
      .from("subscriptions")
      .select("*")
      .or(`id.eq.${input.targetId},mp_preapproval_id.eq.${input.targetId}`)
      .maybeSingle();

    if (findErr || !sub) return { ok: false, error: "Assinatura não encontrada." };

    const subData = sub as RawSubscription;
    if (normalizedScope) {
      const allowedBarbers =
        normalizedScope === "senna" ? ["senna", "barbearia-caio"] : [normalizedScope];
      if (!allowedBarbers.includes(subData.barber_id)) {
        return { ok: false, error: "Você não tem permissão para cancelar assinaturas de outro profissional." };
      }
    }

    const { error: updateErr } = await db
      .from("subscriptions")
      .update({ status: "canceled", canceled_at: now, updated_at: now })
      .eq("id", subData.id);

    if (updateErr) return { ok: false, error: "Falha ao cancelar assinatura." };

    if (subData.customer_email) {
      await db.from("clients").update({ plan_canceled_at: now }).ilike("email", subData.customer_email);
    }

    await writeAudit(actor, "cancelar", "assinatura", subData.id,
      `Assinatura Mercado Pago cancelada (${subData.customer_email || subData.mp_preapproval_id}).`);
    return { ok: true };

  } else {
    if (normalizedScope) {
      const canAccess = await canBarberAccessClient(input.targetId, normalizedScope);
      if (!canAccess) {
        return { ok: false, error: "Você não tem permissão para cancelar planos de clientes de outro profissional." };
      }
    }


    const { data: client, error: findErr } = await db
      .from("clients")
      .select("id, name, plan_id")
      .eq("id", input.targetId)
      .maybeSingle();

    if (findErr || !client) return { ok: false, error: "Cliente não encontrado." };

    const clientData = client as { id: string; name: string; plan_id: string | null };
    const { error: updateErr } = await db
      .from("clients")
      .update({ plan_id: null, plan_canceled_at: now })
      .eq("id", clientData.id);

    if (updateErr) return { ok: false, error: "Falha ao remover plano do cliente." };

    await writeAudit(actor, "cancelar", "cliente", clientData.id,
      `Plano cancelado/removido do cliente "${clientData.name}".`);
    return { ok: true };
  }
}

export async function updateSubscriberDatesStaff(
  actor: string,
  input: {
    type: "mercadopago" | "manual";
    targetId: string;
    startDate: string | null;
    endDate: string | null;
  },
  barberScope?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = admin();
  const normalizedScope =
    barberScope === "barbearia-caio" ? "senna" : barberScope;

  if (input.type === "mercadopago") {
    const { data: sub, error: findErr } = await db
      .from("subscriptions")
      .select("*")
      .or(`id.eq.${input.targetId},mp_preapproval_id.eq.${input.targetId}`)
      .maybeSingle();

    if (findErr || !sub) return { ok: false, error: "Assinatura não encontrada." };
    const subData = sub as RawSubscription;

    if (normalizedScope) {
      const allowedBarbers =
        normalizedScope === "senna" ? ["senna", "barbearia-caio"] : [normalizedScope];
      if (!allowedBarbers.includes(subData.barber_id)) {
        return { ok: false, error: "Você não tem permissão para alterar vigência de assinaturas de outro profissional." };
      }
    }

    const today = new Date().toISOString().slice(0, 10);
    const shouldActivate =
      (subData.status === "pending" || subData.status === "past_due" || subData.status === "paused") &&
      (!input.endDate || input.endDate >= today);

    const updateFields: Record<string, unknown> = {
      start_date: input.startDate,
      end_date: input.endDate,
      updated_at: new Date().toISOString(),
    };
    if (shouldActivate) {
      updateFields.status = "active";
    }

    const { error } = await db
      .from("subscriptions")
      .update(updateFields)
      .eq("id", subData.id);

    if (error) return { ok: false, error: "Falha ao atualizar vigência da assinatura." };

    await linkSubscriptionToClient({
      customerEmail: subData.customer_email,
      customerPhone: subData.customer_phone,
      planId: subData.plan_id,
      paymentMethod: "mercadopago",
      startDate: input.startDate,
      endDate: input.endDate,
      customCuts: subData.custom_cuts,
      customBeards: subData.custom_beards,
      customEyebrows: subData.custom_eyebrows,
      mpPreapprovalId: subData.mp_preapproval_id,
    });

    await writeAudit(actor, "editar", "assinatura", input.targetId,
      `Datas de vigência atualizadas: ${input.startDate ?? "—"} até ${input.endDate ?? "—"}`);
    return { ok: true };

  } else {
    if (normalizedScope) {
      const canAccess = await canBarberAccessClient(input.targetId, normalizedScope);
      if (!canAccess) {
        return { ok: false, error: "Você não tem permissão para alterar vigência de clientes de outro profissional." };
      }
    }


    const { error } = await db
      .from("clients")
      .update({ plan_start_date: input.startDate, plan_end_date: input.endDate })
      .eq("id", input.targetId);

    if (error) return { ok: false, error: "Falha ao atualizar vigência do cliente." };
    await writeAudit(actor, "editar", "cliente", input.targetId,
      `Datas de vigência atualizadas: ${input.startDate ?? "—"} até ${input.endDate ?? "—"}`);
    return { ok: true };
  }
}


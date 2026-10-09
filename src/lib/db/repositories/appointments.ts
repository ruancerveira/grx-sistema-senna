import { admin, fail, safeNotify, writeAudit } from "./core";
import { findBarber } from "./barbers";
import type { Plan, PriceKind, AppointmentStatus, Appointment } from "@/lib/types";
import { isServiceCoveredByPlan, type CustomPlanDetails } from "@/lib/plans";
import type { AppointmentInput, AgendaClosureInput } from "@/lib/validation";

export interface RawAppointment {
  id: string;
  client_id: string;
  barber_id?: string | null;
  service_id: string;
  date: string;
  time: string;
  price: number | string;
  list_price: number | string | null;
  price_kind: string | null;
  status: string;
  notes: string | null;
  payment_method: string | null;
  fee_amount: number | string | null;
  net_price: number | string | null;
  created_at: string;
}

export interface RawClosure {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  reason: string | null;
  created_at: string;
}

export interface RawOccupancy {
  id: string;
  barber_id?: string | null;
  date: string;
  time: string;
  service_id: string;
  status: string;
}

export function mapAppointment(a: RawAppointment): Appointment {
  return {
    id: a.id,
    clientId: a.client_id,
    barberId: a.barber_id ?? "senna",
    serviceId: a.service_id,
    date: a.date,
    time: (a.time || "").substring(0, 5),
    price: Number(a.price),
    listPrice: Number(a.list_price ?? a.price),
    priceKind: (a.price_kind ?? "avulso") as PriceKind,
    status: a.status as AppointmentStatus,
    notes: a.notes ?? null,
    paymentMethod: a.payment_method ?? undefined,
    feeAmount: a.fee_amount != null ? Number(a.fee_amount) : undefined,
    netPrice: (a.net_price != null && Number(a.net_price) > 0) ? Number(a.net_price) : undefined,
    createdAt: a.created_at,
  };
}

export function mapClosure(c: RawClosure) {
  return {
    id: c.id,
    date: c.date,
    startTime: (c.start_time || "").substring(0, 5),
    endTime: (c.end_time || "").substring(0, 5),
    reason: c.reason,
    createdAt: c.created_at,
  };
}

export function mapOccupancy(a: RawOccupancy) {
  return {
    id: a.id,
    barberId: a.barber_id ?? "senna",
    date: a.date,
    time: (a.time || "").substring(0, 5),
    serviceId: a.service_id,
    status: a.status as AppointmentStatus,
  };
}

// ---------------------------------------------------------------------------
// Agendamentos
// ---------------------------------------------------------------------------
export async function insertAppointment(
  actor: string,
  input: AppointmentInput,
): Promise<void> {
  const timeFormatted = (input.time || "").substring(0, 5);
  let listPrice = input.price;
  if (input.price === 0 && input.serviceId) {
    const { data: s } = await admin().from("services").select("price").eq("id", input.serviceId).maybeSingle();
    if (s && s.price) listPrice = Number(s.price);
  }

  const payload = {
    barber_id: input.barberId ?? "senna",
    client_id: input.clientId,
    service_id: input.serviceId,
    date: input.date,
    time: timeFormatted,
    status: input.status ?? "agendado",
    price: input.price,
    list_price: listPrice,
    price_kind: (input.price === 0 ? "cortesia" : "tabela") as PriceKind,
    notes: input.notes ?? null,
  };

  const { error } = await admin().from("appointments").insert(payload);
  if (error) fail(error, "Falha ao agendar.");
  await writeAudit(actor, "criar", "agendamento", null, "Agendamento criado.");

  try {
    const barber = await findBarber(input.barberId ?? "senna");
    const barberName = barber?.name || "Caio Miranda";

    const { data: client } = await admin()
      .from("clients")
      .select("name, phone")
      .eq("id", input.clientId)
      .maybeSingle();
    const c = client as { name: string; phone: string } | null;
    if (c?.phone) {
      await safeNotify({
        recipientType: "client",
        recipientId: c.phone,
        title: "✂️ Horário Agendado!",
        body: `Seu agendamento foi confirmado para ${input.date} às ${timeFormatted} com ${barberName} no Studio Senna.`,
        category: "appointment_created",
        url: "/agendar?tab=appointments",
        data: { date: input.date, time: timeFormatted, barberId: input.barberId ?? "senna" },
      });
    }
  } catch {
    // safeNotify já trata — apenas garantia de não vazar
  }
}

export async function patchAppointment(
  actor: string,
  id: string,
  input: AppointmentInput,
): Promise<void> {
  let listPrice = input.price;
  if (input.price === 0 && input.serviceId) {
    const { data: s } = await admin().from("services").select("price").eq("id", input.serviceId).maybeSingle();
    if (s && s.price) listPrice = Number(s.price);
  }

  const { error } = await admin().from("appointments").update({
    client_id: input.clientId,
    service_id: input.serviceId,
    date: input.date,
    time: input.time,
    price: input.price,
    list_price: listPrice,
    price_kind: input.price === 0 ? "cortesia" : "tabela",
    notes: input.notes ?? null,
  }).eq("id", id);
  if (error) fail(error, "Falha ao atualizar agendamento.");
  await writeAudit(actor, "editar", "agendamento", id, "Agendamento atualizado.");
}

export async function setAppointmentStatus(
  actor: string,
  id: string,
  status: AppointmentStatus,
  paymentMethod?: string,
): Promise<void> {
  const db = admin();

  if (status === "concluido" && paymentMethod) {
    const { data: apptRaw } = await db
      .from("appointments")
      .select("price, list_price")
      .eq("id", id)
      .maybeSingle();
    const rawPrice = Number((apptRaw as { price?: number } | null)?.price ?? 0);

    let feeAmount = 0;
    let netPrice = rawPrice;

    const { data: feeRow } = await db
      .from("payment_fees_config")
      .select("fee_percentage")
      .eq("module", "appointment")
      .eq("method", paymentMethod)
      .maybeSingle();

    if (feeRow) {
      const pct = Number((feeRow as { fee_percentage: number }).fee_percentage);
      feeAmount = rawPrice * (pct / 100);
      netPrice = rawPrice - feeAmount;
    }

    const { error } = await db.from("appointments").update({
      status,
      payment_method: paymentMethod,
      fee_amount: feeAmount,
      net_price: netPrice,
    }).eq("id", id);
    if (error) fail(error, "Falha ao atualizar status do agendamento.");
  } else {
    const updatePayload: Record<string, unknown> = { status };
    if (paymentMethod) updatePayload.payment_method = paymentMethod;
    const { error } = await db.from("appointments").update(updatePayload).eq("id", id);
    if (error) fail(error, "Falha ao atualizar status do agendamento.");
  }

  await writeAudit(actor, "editar", "agendamento", id, `Status alterado para ${status}`);

  if (status === "concluido") {
    try {
      const { data: appt } = await admin()
        .from("appointments")
        .select("clients(name, phone)")
        .eq("id", id)
        .maybeSingle();
      const client = (appt as { clients?: { name: string; phone: string } } | null)?.clients;
      if (client?.phone) {
        await safeNotify({
          recipientType: "client",
          recipientId: client.phone,
          title: "💈 Atendimento Concluído!",
          body: "Obrigado pela preferência no Studio Senna! Até o próximo corte.",
          category: "system",
          url: "/agendar",
          data: { appointmentId: id },
        });
      }
    } catch {
      // safeNotify já trata
    }
  }
}

export async function removeAppointment(actor: string, id: string): Promise<void> {
  const { error } = await admin().from("appointments").delete().eq("id", id);
  if (error) fail(error, "Falha ao remover agendamento.");
  await writeAudit(actor, "excluir", "agendamento", id, "Agendamento removido.");
}

export async function findAppointment(id: string): Promise<Appointment | null> {
  const { data } = await admin().from("appointments").select("*").eq("id", id).maybeSingle();
  if (!data) return null;
  return mapAppointment(data as RawAppointment);
}

export async function canBarberAccessAppointment(appointmentId: string, barberId: string): Promise<boolean> {
  const appt = await findAppointment(appointmentId);
  if (!appt) return false;
  return (appt.barberId ?? "senna") === barberId;
}


// ---------------------------------------------------------------------------
// Portal público do cliente
// ---------------------------------------------------------------------------
export async function bookPublic(
  input: Record<string, unknown>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = admin();
  const targetBarberId = (input as { barberId?: string }).barberId ?? "senna";
  const barber = await findBarber(targetBarberId);
  if (!barber || !barber.active) {
    return { ok: false, error: "Profissional não disponível para agendamento." };
  }

  const { data: allClients } = await db.from("clients").select("id, phone, name");
  const clients = (allClients ?? []) as { id: string; phone: string; name: string }[];

  const phoneRaw = typeof input.phone === "string" ? input.phone : "";
  const phoneDigits = phoneRaw.replace(/\D/g, "");
  const normSuffix = phoneDigits.slice(-8);

  let clientId = typeof input.clientId === "string" ? input.clientId : undefined;

  if (!clientId) {
    const existing = clients.find((c) => {
      const cDigits = (c.phone || "").replace(/\D/g, "");
      return (
        cDigits === phoneDigits ||
        (cDigits.length >= 8 && phoneDigits.length >= 8 &&
          (cDigits.endsWith(normSuffix) || phoneDigits.endsWith(cDigits.slice(-8))))
      );
    });

    if (existing) {
      clientId = existing.id;
    } else {
      const { data: newClient, error: clientErr } = await db
        .from("clients")
        .insert({ name: input.name, phone: input.phone })
        .select("id")
        .single();
      if (clientErr || !newClient) return { ok: false, error: "Falha ao registrar cliente." };
      clientId = (newClient as { id: string }).id;
    }
  }

  const serviceId = typeof input.serviceId === "string" ? input.serviceId : "";
  const { data: serviceRaw } = await db
    .from("services")
    .select("price, barber_id, active")
    .eq("id", serviceId)
    .maybeSingle();

  const service = serviceRaw as { price: number; barber_id?: string | null; active?: boolean } | null;
  if (!service || service.active === false) {
    return { ok: false, error: "Serviço não encontrado ou inativo." };
  }
  const serviceBarberId = service.barber_id ?? "senna";
  if (serviceBarberId !== targetBarberId) {
    return { ok: false, error: "O serviço selecionado não pertence ao profissional escolhido." };
  }

  const servicePrice = service ? Number(service.price) : (Number(input.price) || 50);
  let finalPrice = servicePrice;
  let priceKind: PriceKind = (input.priceKind as PriceKind) ?? "tabela";

  // Verifica se o cliente possui plano ativo que cobre este serviço
  const { data: clientRow } = await db
    .from("clients")
    .select("plan_id, custom_cuts, custom_beards, custom_eyebrows, plan_end_date, plan_canceled_at")
    .eq("id", clientId)
    .maybeSingle();

  if (clientRow && clientRow.plan_id && !clientRow.plan_canceled_at) {
    const today = new Date().toISOString().slice(0, 10);
    const notExpired = !clientRow.plan_end_date || clientRow.plan_end_date >= today;
    if (notExpired) {
      const { data: planData } = await db
        .from("plans")
        .select("*")
        .eq("id", clientRow.plan_id)
        .maybeSingle();

      if (planData && planData.active) {
        const mappedPlan: Plan = {
          id: planData.id,
          name: planData.name,
          description: planData.description || "",
          price: Number(planData.price),
          active: planData.active,
          benefits: planData.benefits || [],
          cutsPerMonth: planData.cuts_per_month,
          customPrice: planData.custom_price,
          createdAt: planData.created_at || new Date().toISOString(),
        };
        const customDetails: CustomPlanDetails = {
          cuts: clientRow.custom_cuts,
          beards: clientRow.custom_beards,
          eyebrows: clientRow.custom_eyebrows,
        };
        const isCovered = isServiceCoveredByPlan(serviceId, mappedPlan, customDetails);
        if (isCovered) {
          finalPrice = 0;
          priceKind = "cortesia";
        }
      }
    }
  }

  const timeRaw = typeof input.time === "string" ? input.time : "";
  const timeFmt = timeRaw.substring(0, 5);

  // Verificação defensiva de colisão: impede concorrência e duplo agendamento no mesmo horário
  const { data: conflict } = await db
    .from("appointments")
    .select("id")
    .eq("barber_id", targetBarberId)
    .eq("date", input.date)
    .eq("time", timeFmt)
    .in("status", ["agendado", "confirmado"])
    .maybeSingle();

  if (conflict) {
    return { ok: false, error: "Esse horário acabou de ser ocupado. Por favor, escolha outro." };
  }

  const payload = {
    barber_id: targetBarberId,
    client_id: clientId,
    service_id: serviceId,
    date: input.date,
    time: timeFmt,
    status: "agendado",
    price: finalPrice,
    list_price: servicePrice,
    price_kind: priceKind,
    notes: input.notes ?? null,
  };

  const { error } = await db.from("appointments").insert(payload);
  if (error) {
    console.error("[Appointments] Erro interno Supabase ao tentar agendar:", error.message);
    if (error.message?.includes("idx_appointments_open_slot") || error.message?.includes("duplicate key")) {
      return { ok: false, error: "Esse horário acabou de ser ocupado. Por favor, escolha outro." };
    }
    return { ok: false, error: "Não foi possível concluir o agendamento no momento. Tente novamente." };
  }

  await writeAudit("Portal do Cliente", "criar", "agendamento", null,
    `Agendamento confirmado para ${String(input.date)} às ${timeFmt}`);

  const clientName = typeof input.name === "string" ? input.name : "Cliente";
  const barberName = barber?.name || "Caio Miranda";
  const barberEmail = barber?.email ? barber.email.trim().toLowerCase() : "all";

  await safeNotify({
    recipientType: "manager",
    recipientId: barberEmail,
    title: "✂️ Novo Agendamento!",
    body: `${clientName} agendou com ${barberName} para ${String(input.date)} às ${timeFmt}.`,
    category: "appointment_created",
    url: "/agendamentos",
    data: { clientName, clientPhone: input.phone, date: input.date, time: timeFmt, serviceId, barberId: targetBarberId },
    priority: "high",
  });

  await safeNotify({
    recipientType: "client",
    recipientId: String(input.phone),
    title: "🎉 Corte Agendado com Sucesso!",
    body: `Seu horário para ${String(input.date)} às ${timeFmt} com ${barberName} foi confirmado no Studio Senna.`,
    category: "appointment_created",
    url: "/agendar?tab=appointments",
    data: { date: input.date, time: timeFmt, serviceId, barberId: targetBarberId },
    priority: "normal",
  });

  return { ok: true };
}

export async function listAvailableStarts(
  date: string,
  barberId: string = "senna",
): Promise<RawOccupancy[]> {
  const db = admin();
  const { data, error } = await db
    .from("appointments")
    .select("id, date, time, service_id, status")
    .eq("date", date)
    .eq("barber_id", barberId ?? "senna")
    .in("status", ["agendado", "confirmado"]);

  if (error) fail(error, "Falha ao consultar disponibilidade de horários.");
  return (data ?? []) as RawOccupancy[];
}

export async function cancelCustomerAppointment(
  id: string,
  phone?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  let clientName = "Cliente";
  let barberId = "senna";
  let clientPhone = "";

  const { data: appt, error: fetchErr } = await admin()
    .from("appointments")
    .select("barber_id, clients(name, phone)")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !appt) {
    return { ok: false, error: "Agendamento não encontrado." };
  }

  const c = appt as unknown as { clients?: { name: string; phone: string } | null; barber_id?: string } | null;
  if (c?.clients?.name) clientName = c.clients.name;
  if (c?.clients?.phone) clientPhone = c.clients.phone;
  if (c?.barber_id) barberId = c.barber_id;

  if (phone) {
    const pReq = phone.replace(/\D/g, "");
    const pAppt = clientPhone.replace(/\D/g, "");
    const match =
      pReq === pAppt ||
      (pReq.length >= 8 &&
        pAppt.length >= 8 &&
        (pReq.endsWith(pAppt.slice(-8)) || pAppt.endsWith(pReq.slice(-8))));
    if (!match) {
      return { ok: false, error: "Agendamento não pertence ao cliente informado." };
    }
  }

  const barber = await findBarber(barberId);
  const barberName = barber?.name || "Caio Miranda";
  const barberEmail = barber?.email || "all";

  const { error } = await admin().from("appointments").update({ status: "cancelado" }).eq("id", id);
  if (error) return { ok: false, error: "Falha ao cancelar: " + error.message };

  await writeAudit("Portal do Cliente", "editar", "agendamento", id, "Agendamento cancelado pelo cliente.");
  await safeNotify({
    recipientType: "manager",
    recipientId: barberEmail,
    title: "❌ Cancelamento",
    body: `${clientName} cancelou o agendamento com ${barberName}.`,
    category: "system",
    url: "/agendamentos",
    data: { appointmentId: id, barberId },
  });
  return { ok: true };
}

export async function rescheduleCustomerAppointment(input: {
  appointmentId: string;
  phone?: string;
  date: string;
  time: string;
  serviceId: string;
  notes?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = admin();
  const timeFormatted = (input.time || "").substring(0, 5);
  let clientName = "Cliente";
  let clientPhone = input.phone || "";
  let barberId = "senna";

  const { data: appt, error: fetchErr } = await db
    .from("appointments")
    .select("barber_id, clients(name, phone)")
    .eq("id", input.appointmentId)
    .maybeSingle();

  if (fetchErr || !appt) {
    return { ok: false, error: "Agendamento não encontrado." };
  }

  const c = appt as unknown as { clients?: { name: string; phone: string } | null; barber_id?: string } | null;
  if (c?.clients?.name) clientName = c.clients.name;
  const apptPhone = c?.clients?.phone || "";
  if (!clientPhone && apptPhone) clientPhone = apptPhone;
  if (c?.barber_id) barberId = c.barber_id;

  if (input.phone) {
    const pReq = input.phone.replace(/\D/g, "");
    const pAppt = apptPhone.replace(/\D/g, "");
    const match =
      pReq === pAppt ||
      (pReq.length >= 8 &&
        pAppt.length >= 8 &&
        (pReq.endsWith(pAppt.slice(-8)) || pAppt.endsWith(pReq.slice(-8))));
    if (!match) {
      return { ok: false, error: "Agendamento não pertence ao cliente informado." };
    }
  }

  const barber = await findBarber(barberId);
  const barberName = barber?.name || "Caio Miranda";
  const barberEmail = barber?.email || "all";

  const { error } = await db.from("appointments").update({
    date: input.date,
    time: timeFormatted,
    status: "agendado",
    service_id: input.serviceId,
    notes: input.notes ?? null,
  }).eq("id", input.appointmentId);

  if (error) return { ok: false, error: "Falha ao remarcar: " + error.message };
  await writeAudit("Portal do Cliente", "editar", "agendamento", input.appointmentId,
    `Agendamento remarcado para ${input.date} às ${timeFormatted}`);

  await safeNotify({
    recipientType: "manager",
    recipientId: barberEmail,
    title: "🔄 Horário Remarcado!",
    body: `${clientName} remarcou o corte com ${barberName} para ${input.date} às ${timeFormatted}.`,
    category: "appointment_rescheduled",
    url: "/agendamentos",
    data: { appointmentId: input.appointmentId, clientName, date: input.date, time: timeFormatted, barberId },
    priority: "normal",
  });

  if (clientPhone) {
    await safeNotify({
      recipientType: "client",
      recipientId: clientPhone,
      title: "🔄 Horário Remarcado com Sucesso!",
      body: `Seu novo horário é ${input.date} às ${timeFormatted} com ${barberName} no Studio Senna.`,
      category: "appointment_rescheduled",
      url: "/agendar?tab=appointments",
      data: { appointmentId: input.appointmentId, date: input.date, time: timeFormatted, barberId },
    });
  }

  return { ok: true };
}

// ---------------------------------------------------------------------------
// Fechamentos de agenda
// ---------------------------------------------------------------------------
export async function insertAgendaClosure(
  actor: string,
  input: AgendaClosureInput,
): Promise<void> {
  const [sH, sM] = input.startTime.split(":").map(Number);
  const [eH, eM] = input.endTime.split(":").map(Number);
  let currentMin = sH * 60 + sM;
  const endMin = eH * 60 + eM;

  const rows: Array<{ date: string; start_time: string; end_time: string; reason: string | null }> = [];
  while (currentMin < endMin) {
    const nextMin = currentMin + 30;
    if (nextMin > endMin) break;
    const startStr = `${String(Math.floor(currentMin / 60)).padStart(2, "0")}:${String(currentMin % 60).padStart(2, "0")}`;
    const endStr = `${String(Math.floor(nextMin / 60)).padStart(2, "0")}:${String(nextMin % 60).padStart(2, "0")}`;
    rows.push({ date: input.date, start_time: startStr, end_time: endStr, reason: input.reason ?? null });
    currentMin = nextMin;
  }

  if (rows.length === 0) return;
  const db = admin();
  const { error } = await db.from("agenda_closures").insert(rows);
  if (error) fail(error, "Falha ao fechar agenda.");
  await writeAudit(actor, "criar", "agenda_closure", null,
    `Agenda fechada em ${input.date} das ${input.startTime} às ${input.endTime}.`);

  // --- DETECÇÃO DE CONFLITOS (CANCELAR E AVISAR) ---
  const { data: conflicts } = await db.from("appointments").select(`
    id, time, date,
    clients ( name, phone )
  `).eq("date", input.date).in("status", ["agendado", "confirmado"]);

  if (conflicts && conflicts.length > 0) {
    const sMin = sH * 60 + sM;
    const eMin = eH * 60 + eM;

    for (const appt of conflicts) {
      if (!appt.time) continue;
      const [aH, aM] = appt.time.split(":").map(Number);
      const apptMin = aH * 60 + aM;

      if (apptMin >= sMin && apptMin < eMin) {
        await db.from("appointments").update({ status: "cancelado" }).eq("id", appt.id);
        await writeAudit("Sistema", "editar", "agendamento", appt.id, "Cancelado automaticamente: agenda fechada pelo gestor.");

        const clientPhone = (appt.clients as unknown as { phone: string })?.phone;
        const clientName = (appt.clients as unknown as { name: string })?.name || "Cliente";
        
        if (clientPhone) {
          await safeNotify({
            recipientType: "client",
            recipientId: clientPhone,
            title: "Agendamento Cancelado",
            body: `Olá, ${clientName}. O seu agendamento das ${appt.time} do dia ${input.date.split("-").reverse().join("/")} foi cancelado pois nossa agenda precisou ser fechada neste horário. Por favor, remarque um novo horário.`,
            category: "system",
            priority: "high"
          });
        }
      }
    }
  }
}

export async function removeAgendaClosure(actor: string, id: string): Promise<void> {
  const db = admin();
  
  const { data: target } = await db.from("agenda_closures").select("date, created_at").eq("id", id).single();
  
  if (target && target.created_at) {
    const { error } = await db.from("agenda_closures")
      .delete()
      .eq("date", target.date)
      .eq("created_at", target.created_at);
    if (error) fail(error, "Falha ao reabrir agenda em bloco.");
  } else {
    const { error } = await db.from("agenda_closures").delete().eq("id", id);
    if (error) fail(error, "Falha ao reabrir agenda.");
  }

  await writeAudit(actor, "excluir", "agenda_closure", id, "Agenda reaberta (fechamento cancelado).");
}

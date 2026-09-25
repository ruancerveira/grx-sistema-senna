export class DbError extends Error {
  status: number;
  constructor(message: string, status: number = 500) {
    super(message);
    this.status = status;
    this.name = "DbError";
  }
}
﻿import "server-only";
import { createClient } from "@supabase/supabase-js";
import { createAndDispatchNotification } from "@/lib/push/server";
import type { Plan, Subscription } from "@/lib/types";

async function safeNotify(params: any): Promise<void> {
  try {
    await createAndDispatchNotification(params);
  } catch (err: any) {
    console.warn("[Notifications] Falha silenciosa ao despachar push:", err?.message || err);
  }
}


function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new DbError("Credenciais de servidor Supabase ausentes.", 503);
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function writeAudit(actor: string, action: string, entity: string, entity_id: string | null, details: string) {
  const { error } = await admin().from("audit_log").insert({ actor, action, entity, entity_id, details });
  if (error) console.error("Audit error:", error);
}

function fail(error: any, msg: string): never {
  console.error("DB ERROR", error);
  throw new DbError(msg, 500);
}

// Force Vercel rebuild 4
export async function loadSnapshot(forceFresh = false): Promise<any> {
  const db = admin();
  const [clients, appointments, services, plans, products, sales, expenses, audit, closures] = await Promise.all([
    db.from("clients").select("*"),
    db.from("appointments").select("*"),
    db.from("services").select("*"),
    db.from("plans").select("*"),
    db.from("products").select("*"),
    db.from("sales").select("*"),
    db.from("expenses").select("*"),
    db.from("audit_log").select("*").order("created_at", { ascending: false }).limit(200),
    db.from("agenda_closures").select("*")
  ]);

  const mapClient = (c: any) => ({
    id: c.id, name: c.name, phone: c.phone, address: c.address ?? "", email: c.email ?? null,
    planId: c.plan_id ?? null, defaultPrice: Number(c.default_price ?? 0), notes: c.notes ?? null,
    customCuts: c.custom_cuts != null ? Number(c.custom_cuts) : undefined,
    customBeards: c.custom_beards != null ? Number(c.custom_beards) : undefined,
    customEyebrows: c.custom_eyebrows != null ? Number(c.custom_eyebrows) : undefined,
    planStartDate: c.plan_start_date ?? null, planEndDate: c.plan_end_date ?? null,
    planCanceledAt: c.plan_canceled_at ?? null, createdAt: c.created_at
  });
  const mapAppt = (a: any) => ({
    priceKind: a.price_kind ?? "avulso", notes: a.notes ?? null,
    id: a.id, clientId: a.client_id, serviceId: a.service_id, date: a.date, time: (a.time || "").substring(0, 5),
    price: Number(a.price), listPrice: Number(a.list_price ?? a.price), paymentMethod: a.payment_method ?? undefined, status: a.status, createdAt: a.created_at,
    feeAmount: a.fee_amount != null ? Number(a.fee_amount) : undefined,
    netPrice: (a.net_price != null && Number(a.net_price) > 0) ? Number(a.net_price) : undefined,
  });
  const mapService = (s: any) => ({
    id: s.id, name: s.name, price: Number(s.price), durationMin: Number(s.duration_min), active: Boolean(s.active)
  });
  const mapPlan = (p: any) => ({
    id: p.id, name: p.name, description: p.description ?? "", price: Number(p.price),
    cutsPerMonth: p.cuts_per_month != null ? Number(p.cuts_per_month) : null,
    benefits: Array.isArray(p.benefits) ? p.benefits : [],
    active: Boolean(p.active), customPrice: Boolean(p.custom_price),
    startDate: p.start_date ?? null, endDate: p.end_date ?? null, createdAt: p.created_at
  });
  const mapProduct = (p: any) => ({
    id: p.id, name: p.name, costPrice: Number(p.cost_price), salePrice: Number(p.sale_price),
    stock: Number(p.stock), minStock: Number(p.min_stock ?? 0), active: Boolean(p.active), createdAt: p.created_at
  });
  const mapSale = (s: any) => ({
    id: s.id,
    productId: s.product_id,
    quantity: Number(s.quantity),
    unitCost: Number(s.unit_cost ?? 0),
    unitPrice: Number(s.unit_price ?? 0),
    paymentMethod: s.payment_method ?? "balcao",
    feeAmount: s.fee_amount != null ? Number(s.fee_amount) : undefined,
    netPrice: (s.net_price != null && Number(s.net_price) > 0) ? Number(s.net_price) : undefined,
    soldAt: s.sold_at || s.created_at || new Date().toISOString()
  });
  const mapExpense = (e: any) => ({
    id: e.id, description: e.description, amount: Number(e.amount), kind: e.kind,
    category: e.category, date: e.date, recurring: Boolean(e.recurring), createdAt: e.created_at
  });
  const validEntities = ["cliente", "plano", "agendamento", "produto", "venda", "despesa", "servico", "sessao", "agenda_closure", "settings"];
  const mapAudit = (a: any) => ({
    id: a.id, actor: a.actor, action: a.action, 
    entity: validEntities.includes(a.entity) ? a.entity : "sessao", 
    entityId: a.entity_id,
    details: a.details, timestamp: a.created_at || new Date().toISOString()
  });
  const mapClosure = (c: any) => ({
    id: c.id, date: c.date, startTime: (c.start_time || "").substring(0, 5), endTime: (c.end_time || "").substring(0, 5),
    reason: c.reason, createdAt: c.created_at
  });

  return {
    clients: (clients.data ?? []).map(mapClient),
    appointments: (appointments.data ?? []).map(mapAppt),
    services: (services.data ?? []).map(mapService),
    plans: (plans.data ?? []).map(mapPlan),
    products: (products.data ?? []).map(mapProduct),
    sales: (sales.data ?? []).map(mapSale),
    expenses: (expenses.data ?? []).map(mapExpense),
    audit: (audit.data ?? []).map(mapAudit), occupancy: (appointments.data ?? []).map((a: any) => ({ id: a.id, date: a.date, time: (a.time || "").substring(0, 5), serviceId: a.service_id, status: a.status })),
    agendaClosures: (closures.data ?? []).map(mapClosure)
  };
}

export async function loadPublicCatalog(forceFresh = false) {
  const db = admin();
  const [services, closures, appointments] = await Promise.all([
    db.from("services").select("*").eq("active", true),
    db.from("agenda_closures").select("*"),
    db.from("appointments").select("id, date, time, service_id, status").eq("status", "agendado")
  ]);

  const mapService = (s: any) => ({
    id: s.id, name: s.name, price: s.price, durationMin: s.duration_min, active: s.active
  });
  const mapClosure = (c: any) => ({
    id: c.id, date: c.date, startTime: (c.start_time || "").substring(0, 5), endTime: (c.end_time || "").substring(0, 5),
    reason: c.reason, createdAt: c.created_at
  });
  const mapOccupancy = (a: any) => ({
    id: a.id, date: a.date, time: (a.time || "").substring(0, 5), serviceId: a.service_id, status: a.status
  });

  return {
    services: (services.data ?? []).map(mapService),
    agendaClosures: (closures.data ?? []).map(mapClosure),
    occupancy: (appointments.data ?? []).map(mapOccupancy)
  };
}

export async function insertClient(actor: string, input: any, id?: string): Promise<void> {
  const payload: any = {
      name: input.name, phone: input.phone, address: input.address, email: input.email,
      plan_id: input.planId, default_price: input.defaultPrice, notes: input.notes,
      custom_cuts: input.customCuts ?? 0, custom_beards: input.customBeards ?? 0, custom_eyebrows: input.customEyebrows ?? 0,
      plan_start_date: input.planStartDate ?? null, plan_end_date: input.planEndDate ?? null,
      payment_method: input.paymentMethod ?? null, fee_amount: input.feeAmount ?? null, net_price: input.netPrice ?? null,
  };
  if (id) payload.id = id;
  const { data, error } = await admin().from("clients").insert(payload).select("id").single();
  if (error) fail(error, "Falha ao criar cliente.");
  await writeAudit(actor, "criar", "cliente", data?.id ?? null, "Cliente cadastrado.");
}

export async function removeClient(actor: string, id: string): Promise<void> {
  const { error } = await admin().from("clients").delete().eq("id", id);
  if (error) fail(error, "Falha ao remover cliente.");
  await writeAudit(actor, "excluir", "cliente", id, "Cliente removido.");
}

export async function insertPlan(actor: string, input: any): Promise<void> {
  const { error } = await admin().from("plans").insert(input);
  if (error) fail(error, "Falha ao criar plano.");
  await writeAudit(actor, "criar", "plano", null, "Plano criado.");
}
export async function patchPlan(actor: string, id: string, input: any): Promise<void> {
  const { error } = await admin().from("plans").update(input).eq("id", id);
  if (error) fail(error, "Falha ao editar plano.");
  await writeAudit(actor, "editar", "plano", id, "Plano atualizado.");
}
export async function removePlan(actor: string, id: string): Promise<void> {
  const { error } = await admin().from("plans").delete().eq("id", id);
  if (error) fail(error, "Falha ao remover plano.");
  await writeAudit(actor, "excluir", "plano", id, "Plano removido.");
}

function toServiceRow(input: any): Record<string, unknown> {
  const { durationMin, ...rest } = input;
  return { ...rest, ...(durationMin !== undefined ? { duration_min: durationMin } : {}) };
}

export async function insertService(actor: string, input: any): Promise<void> {
  const { error } = await admin().from("services").insert(toServiceRow(input));
  if (error) fail(error, "Falha ao criar serviço.");
  await writeAudit(actor, "criar", "servico", null, "Serviço criado.");
}
export async function patchService(actor: string, id: string, input: any): Promise<void> {
  const { error } = await admin().from("services").update(toServiceRow(input)).eq("id", id);
  if (error) fail(error, "Falha ao editar serviço.");
  await writeAudit(actor, "editar", "servico", id, "Serviço atualizado.");
}
export async function removeService(actor: string, id: string): Promise<void> {
  const { error } = await admin().from("services").delete().eq("id", id);
  if (error) fail(error, "Falha ao remover serviço.");
  await writeAudit(actor, "excluir", "servico", id, "Serviço removido.");
}

export async function insertAppointment(actor: string, input: any): Promise<void> {
  const timeFormatted = (input.time || "").substring(0, 5);
  const payload = {
    client_id: input.clientId, service_id: input.serviceId, date: input.date, time: timeFormatted,
    status: input.status ?? "agendado", price: input.price, list_price: input.listPrice ?? input.price, price_kind: input.priceKind ?? "tabela"
  };
  const { error } = await admin().from("appointments").insert(payload);
  if (error) fail(error, "Falha ao agendar.");
  await writeAudit(actor, "criar", "agendamento", null, "Agendamento criado.");

  // Notifica o cliente do agendamento feito pelo gestor
  try {
    const { data: client } = await admin().from("clients").select("name, phone").eq("id", input.clientId).maybeSingle();
    if (client?.phone) {
      await safeNotify({
        recipientType: "client",
        recipientId: client.phone,
        title: "✂️ Horário Agendado!",
        body: `Seu agendamento foi confirmado para ${input.date} às ${timeFormatted} no Studio Senna.`,
        category: "appointment_created",
        url: "/agendar?tab=appointments",
        data: { date: input.date, time: timeFormatted },
      });
    }
  } catch {}
}

export async function patchClient(actor: string, id: string, input: any) {
  const { error } = await admin().from('clients').update({
    name: input.name, phone: input.phone, address: input.address, email: input.email,
    plan_id: input.planId, default_price: input.defaultPrice, notes: input.notes,
    custom_cuts: input.customCuts ?? 0, custom_beards: input.customBeards ?? 0,
    custom_eyebrows: input.customEyebrows ?? 0, plan_start_date: input.planStartDate ?? null,
    plan_end_date: input.planEndDate ?? null, payment_method: input.paymentMethod ?? null,
    fee_amount: input.feeAmount ?? null, net_price: input.netPrice ?? null
  }).eq('id', id);
  if (error) fail(error, 'Falha ao atualizar cliente.');
  await writeAudit(actor, 'editar', 'cliente', id, "Cliente atualizado.");
}

export async function patchAppointment(actor: string, id: string, input: any) {
  const { error } = await admin().from('appointments').update({
    client_id: input.clientId, service_id: input.serviceId, date: input.date, time: input.time,
    price: input.price, list_price: input.listPrice ?? input.price, price_kind: input.priceKind ?? 'tabela',
    notes: input.notes
  }).eq('id', id);
  if (error) fail(error, 'Falha ao atualizar agendamento.');
  await writeAudit(actor, 'editar', 'agendamento', id, "Agendamento atualizado.");
}

export async function patchExpense(actor: string, id: string, input: any) {
  const { error } = await admin().from('expenses').update({
    description: input.description, amount: input.amount, kind: input.kind, category: input.category, date: input.date, recurring: input.recurring
  }).eq('id', id);
  if (error) fail(error, 'Falha ao atualizar despesa.');
  await writeAudit(actor, 'editar', 'despesa', id, "Despesa atualizada.");
}

export async function patchProduct(actor: string, id: string, input: any) {
  const { error } = await admin().from('products').update({
    name: input.name, cost_price: input.costPrice, sale_price: input.salePrice, stock: input.stock, min_stock: input.minStock, active: input.active
  }).eq('id', id);
  if (error) fail(error, 'Falha ao atualizar produto.');
  await writeAudit(actor, 'editar', 'produto', id, "Produto atualizado.");
}

export async function removeAppointment(actor: string, id: string) {
  const { error } = await admin().from('appointments').delete().eq('id', id);
  if (error) fail(error, 'Falha ao remover agendamento.');
  await writeAudit(actor, 'excluir', 'agendamento', id, "Agendamento removido.");
}

export async function removeExpense(actor: string, id: string) {
  const { error } = await admin().from('expenses').delete().eq('id', id);
  if (error) fail(error, 'Falha ao remover despesa.');
  await writeAudit(actor, 'excluir', 'despesa', id, "Despesa removida.");
}

export async function removeProduct(actor: string, id: string) {
  const { error } = await admin().from('products').delete().eq('id', id);
  if (error) fail(error, 'Falha ao remover produto.');
  await writeAudit(actor, 'excluir', 'produto', id, "Produto removido.");
}

export async function setAppointmentStatus(actor: string, id: string, status: string, paymentMethod?: string) {
  const db = admin();

  if (status === "concluido" && paymentMethod) {
    // Busca o preço atual do agendamento para calcular taxa
    const { data: apptRaw } = await db.from("appointments").select("price, list_price").eq("id", id).maybeSingle();
    const rawPrice = Number(apptRaw?.price ?? 0);

    let feeAmount = 0;
    let netPrice = rawPrice;

    const { data: feeRow } = await db
      .from("payment_fees_config")
      .select("fee_percentage")
      .eq("module", "appointment")
      .eq("method", paymentMethod)
      .maybeSingle();

    if (feeRow) {
      const pct = Number(feeRow.fee_percentage);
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

  await writeAudit(actor, 'editar', 'agendamento', id, `Status alterado para ${status}`);

  if (status === "concluido") {
    try {
      const { data: appt } = await admin().from("appointments").select("clients(name, phone)").eq("id", id).maybeSingle();
      const client = appt?.clients as any;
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
    } catch {}
  }
}

export async function sellProduct(actor: string, id: string, qty: number, method: string): Promise<any> {
  const db = admin();
  const { data: p, error: pErr } = await db.from('products').select('name, sale_price, cost_price, stock').eq('id', id).single();
  if (pErr || !p) fail(pErr || new Error("Produto não encontrado."), 'Produto não encontrado.');

  const currentStock = Number(p.stock);
  if (currentStock < qty) {
    fail(new Error("Estoque insuficiente"), `Estoque insuficiente: restam ${currentStock} unidade(s).`);
  }

  // Tenta via RPC atômica do Supabase
  const { error: rpcErr } = await db.rpc('sell_product_stock', {
    p_id: id,
    p_qty: qty,
    p_cost: Number(p.cost_price),
    p_price: Number(p.sale_price),
    p_method: method || 'balcao'
  });

  if (rpcErr) {
    console.warn("[sellProduct] RPC falhou, executando fallback direto:", rpcErr);
    // Fallback de contingência caso a RPC encontre algum bloqueio
    const { error: stockErr } = await db
      .from('products')
      .update({ stock: currentStock - qty })
      .eq('id', id);
    if (stockErr) fail(stockErr, 'Falha ao atualizar estoque do produto.');

    const { error: saleErr } = await db.from('sales').insert({
      product_id: id,
      quantity: qty,
      unit_cost: Number(p.cost_price),
      unit_price: Number(p.sale_price),
      sold_at: new Date().toISOString(),
      payment_method: method || 'balcao',
      fee_amount: 0,
      net_price: Number(p.sale_price) * qty
    });
    if (saleErr) fail(saleErr, 'Falha ao registrar venda.');
  }

  await writeAudit(actor, 'criar', 'venda', id, `Venda de ${qty}x "${p.name}" (${method || "balcao"}).`);
  return { ok: true };
}

export async function sellPlan(actor: string, clientId: string, planId: string, paymentMethod: string): Promise<any> {
  const db = admin();
  const { data: plan } = await db.from('plans').select('price').eq('id', planId).single();
  if (!plan) return { ok: false, error: 'Plano não encontrado.' };
  let feeAmount = 0;
  let netPrice = Number(plan.price);
  if (paymentMethod) {
    const { data: fee } = await db.from('payment_fees_config').select('fee_percentage').eq('module', 'plan').eq('method', paymentMethod).maybeSingle();
    if (fee) {
      const pct = Number(fee.fee_percentage);
      feeAmount = netPrice * (pct / 100);
      netPrice = netPrice - feeAmount;
    }
  }
  const { error } = await db.from('clients').update({
    plan_id: planId, payment_method: paymentMethod, fee_amount: feeAmount, net_price: netPrice
  }).eq('id', clientId);
  if (error) return { ok: false, error: 'Falha ao vincular plano.' };
  await writeAudit(actor, 'editar', 'cliente', clientId, `Plano vinculado (Venda via ${paymentMethod}).`);
  return { ok: true };
}

export async function cancelCustomerAppointment(id: string, phone?: string): Promise<any> {
  let clientName = "Cliente";
  let apptDate = "";
  let apptTime = "";
  try {
    const { data: appt } = await admin().from("appointments").select("date, time, clients(name, phone)").eq("id", id).maybeSingle();
    const c = appt?.clients as any;
    if (c?.name) clientName = c.name;
    apptDate = appt?.date || "";
    apptTime = (appt?.time || "").substring(0, 5);
  } catch {}

  const { error } = await admin().from('appointments').update({ status: 'cancelado' }).eq('id', id);
  if (error) return { ok: false, error: 'Falha ao cancelar: ' + error.message };
  await writeAudit("Portal do Cliente", "editar", "agendamento", id, "Agendamento cancelado pelo cliente.");

  // Notifica o gestor do cancelamento
  await safeNotify({
    recipientType: "manager",
    recipientId: "all",
    title: "❌ Agendamento Cancelado",
    body: `${clientName} cancelou o agendamento de ${apptDate} às ${apptTime}.`,
    category: "appointment_canceled",
    url: "/agendamentos",
    data: { appointmentId: id, clientName, date: apptDate, time: apptTime },
    priority: "normal",
  });

  return { ok: true };
}

export async function rescheduleCustomerAppointment(input: any): Promise<any> {
  const timeFormatted = (input.time || "").substring(0, 5);
  let clientName = "Cliente";
  let clientPhone = input.phone || "";
  try {
    const { data: appt } = await admin().from("appointments").select("clients(name, phone)").eq("id", input.appointmentId).maybeSingle();
    const c = appt?.clients as any;
    if (c?.name) clientName = c.name;
    if (!clientPhone && c?.phone) clientPhone = c.phone;
  } catch {}

  const { error } = await admin().from('appointments').update({
    date: input.date,
    time: timeFormatted,
    status: 'agendado',
    service_id: input.serviceId,
    notes: input.notes ?? null,
  }).eq('id', input.appointmentId);
  if (error) return { ok: false, error: 'Falha ao remarcar: ' + error.message };
  await writeAudit("Portal do Cliente", "editar", "agendamento", input.appointmentId, "Agendamento remarcado para " + input.date + " às " + timeFormatted);

  // Notifica o gestor
  await safeNotify({
    recipientType: "manager",
    recipientId: "all",
    title: "🔄 Horário Remarcado!",
    body: `${clientName} remarcou o corte para ${input.date} às ${timeFormatted}.`,
    category: "appointment_rescheduled",
    url: "/agendamentos",
    data: { appointmentId: input.appointmentId, clientName, date: input.date, time: timeFormatted },
    priority: "normal",
  });

  // Notifica o cliente
  if (clientPhone) {
    await safeNotify({
      recipientType: "client",
      recipientId: clientPhone,
      title: "🔄 Horário Remarcado com Sucesso!",
      body: `Seu novo horário é ${input.date} às ${timeFormatted} no Studio Senna.`,
      category: "appointment_rescheduled",
      url: "/agendar?tab=appointments",
      data: { appointmentId: input.appointmentId, date: input.date, time: timeFormatted },
    });
  }

  return { ok: true };
}

export async function bookPublic(input: any): Promise<any> {
  const db = admin();
  const { data: allClients } = await db.from("clients").select("id, phone, name");
  const phoneDigits = (input.phone || "").replace(/\D/g, "");
  const normSuffix = phoneDigits.slice(-8);

  let clientId = input.clientId;
  if (!clientId) {
    const existing = allClients?.find((c: any) => {
      const cDigits = (c.phone || "").replace(/\D/g, "");
      return cDigits === phoneDigits || (cDigits.length >= 8 && phoneDigits.length >= 8 && (cDigits.endsWith(normSuffix) || phoneDigits.endsWith(cDigits.slice(-8))));
    });

    if (existing) {
      clientId = existing.id;
    } else {
      const { data: newClient, error: clientErr } = await db.from("clients").insert({
        name: input.name,
        phone: input.phone,
      }).select("id").single();
      if (clientErr || !newClient) {
        return { ok: false, error: "Falha ao registrar cliente." };
      }
      clientId = newClient.id;
    }
  }

  const { data: service } = await db.from("services").select("price").eq("id", input.serviceId).maybeSingle();
  const price = service ? Number(service.price) : (Number(input.price) || 50);

  const payload = {
    client_id: clientId,
    service_id: input.serviceId,
    date: input.date,
    time: (input.time || "").substring(0, 5),
    status: "agendado",
    price: price,
    list_price: price,
    price_kind: input.priceKind ?? "tabela",
    notes: input.notes ?? null,
  };

  const { error } = await db.from("appointments").insert(payload);
  if (error) {
    return { ok: false, error: "Falha ao agendar: " + error.message };
  }

  await writeAudit("Portal do Cliente", "criar", "agendamento", null, "Agendamento confirmado para " + input.date + " às " + input.time);

  const timeFmt = (input.time || "").substring(0, 5);

  // Notifica o gestor imediatamente
  await safeNotify({
    recipientType: "manager",
    recipientId: "all",
    title: "✂️ Novo Agendamento!",
    body: `${input.name} agendou para ${input.date} às ${timeFmt}.`,
    category: "appointment_created",
    url: "/agendamentos",
    data: {
      clientName: input.name,
      clientPhone: input.phone,
      date: input.date,
      time: timeFmt,
      serviceId: input.serviceId,
    },
    priority: "high",
  });

  // Notifica o cliente com confirmação instantânea
  await safeNotify({
    recipientType: "client",
    recipientId: input.phone,
    title: "🎉 Corte Agendado com Sucesso!",
    body: `Seu horário para ${input.date} às ${timeFmt} foi confirmado no Studio Senna.`,
    category: "appointment_created",
    url: "/agendar?tab=appointments",
    data: { date: input.date, time: timeFmt, serviceId: input.serviceId },
    priority: "normal",
  });

  return { ok: true };
}

export async function cancelCustomerPlan(phone: string): Promise<any> {
  const db = admin();
  const { data: allClients } = await db.from("clients").select("id, phone, name");
  const phoneDigits = (phone || "").replace(/\D/g, "");
  const normSuffix = phoneDigits.slice(-8);

  const client = allClients?.find((c: any) => {
    const cDigits = (c.phone || "").replace(/\D/g, "");
    return cDigits === phoneDigits || (cDigits.length >= 8 && phoneDigits.length >= 8 && (cDigits.endsWith(normSuffix) || phoneDigits.endsWith(cDigits.slice(-8))));
  });

  if (!client) return { ok: false, error: "Cliente não encontrado." };

  const { error } = await db.from("clients").update({
    plan_id: null,
    plan_canceled_at: new Date().toISOString(),
  }).eq("id", client.id);

  if (error) return { ok: false, error: "Falha ao cancelar plano." };
  await writeAudit("Portal do Cliente", "editar", "cliente", client.id, "Plano cancelado pelo cliente.");

  await safeNotify({
    recipientType: "manager",
    recipientId: "all",
    title: "⚠️ Assinatura Cancelada",
    body: `O cliente ${client.name || phone} cancelou o plano de assinatura.`,
    category: "plan_cancellation_requested",
    url: "/clientes",
    data: { clientId: client.id, phone },
  });

  return { ok: true };
}

export async function listActivePlans(): Promise<any> {
  const db = admin();
  const { data } = await db.from("plans").select("*").eq("active", true);
  return (data ?? []).map((p: any) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    price: Number(p.price),
    cutsPerMonth: p.cuts_per_month,
    benefits: p.benefits || [],
    active: p.active,
    customPrice: p.custom_price || false,
    startDate: p.start_date,
    endDate: p.end_date,
    createdAt: p.created_at,
  }));
}

export async function syncCustomerEmailPlan(phone: string, email: string): Promise<any> {
  const db = admin();
  const { data: allClients } = await db.from("clients").select("id, phone, plan_id");
  const phoneDigits = (phone || "").replace(/\D/g, "");
  const normSuffix = phoneDigits.slice(-8);

  const client = allClients?.find((c: any) => {
    const cDigits = (c.phone || "").replace(/\D/g, "");
    return cDigits === phoneDigits || (cDigits.length >= 8 && phoneDigits.length >= 8 && (cDigits.endsWith(normSuffix) || phoneDigits.endsWith(cDigits.slice(-8))));
  });

  if (!client) return { ok: false, error: "Cliente não encontrado." };

  await db.from("clients").update({ email }).eq("id", client.id);

  let planName = null;
  if (client.plan_id) {
    const { data: p } = await db.from("plans").select("name").eq("id", client.plan_id).maybeSingle();
    planName = p?.name ?? null;
  }

  return { ok: true, data: { planName } };
}

export async function loadCustomerPortalData(phone: string, name?: string, email?: string): Promise<any> {
  const db = admin();

  const [servicesRes, plansRes, activeApptsRes, allClientsRes] = await Promise.all([
    db.from("services").select("*").eq("active", true),
    db.from("plans").select("*").eq("active", true),
    db.from("appointments").select("id, date, time, service_id, status").eq("status", "agendado"),
    db.from("clients").select("*"),
  ]);

  const rawServices = servicesRes.data ?? [];
  const rawPlans = plansRes.data ?? [];
  const rawOccupancy = activeApptsRes.data ?? [];
  const allClients = allClientsRes.data ?? [];

  const services = rawServices.map((s: any) => ({
    id: s.id,
    name: s.name,
    price: Number(s.price),
    durationMin: s.duration_min,
    active: s.active,
  }));

  const plans = rawPlans.map((p: any) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    price: Number(p.price),
    cutsPerMonth: p.cuts_per_month,
    benefits: p.benefits || [],
    active: p.active,
    customPrice: p.custom_price || false,
    startDate: p.start_date,
    endDate: p.end_date,
    createdAt: p.created_at,
  }));

  const occupancy = rawOccupancy.map((a: any) => ({
    id: a.id,
    date: a.date,
    time: (a.time || "").substring(0, 5),
    serviceId: a.service_id,
    status: a.status,
  }));

  const phoneDigits = (phone || "").replace(/\D/g, "");
  const normSuffix = phoneDigits.slice(-8);

  let client = allClients.find((c: any) => {
    const cDigits = (c.phone || "").replace(/\D/g, "");
    if (!cDigits || !phoneDigits) return false;
    return cDigits === phoneDigits || (cDigits.length >= 8 && phoneDigits.length >= 8 && (cDigits.endsWith(normSuffix) || phoneDigits.endsWith(cDigits.slice(-8))));
  });

  if (!client && name && name.trim().length >= 2) {
    const { data: newClient } = await db.from("clients").insert({
      name: name.trim(),
      phone: phone,
      email: email?.trim() || null,
      notes: "Auto-cadastro via portal do cliente",
    }).select("*").single();

    if (newClient) {
      client = newClient;
      await writeAudit("Portal do Cliente", "criar", "cliente", newClient.id, "Novo cliente cadastrado no portal: " + name.trim());
    }
  }

  if (!client) {
    return {
      client: null,
      subscription: null,
      appointments: [],
      services,
      plans,
      occupancy,
    };
  }

  const { data: clientAppts } = await db
    .from("appointments")
    .select("*")
    .eq("client_id", client.id)
    .order("date", { ascending: false });

  const appointments = (clientAppts ?? []).map((a: any) => ({
    id: a.id,
    clientId: a.client_id,
    serviceId: a.service_id,
    date: a.date,
    time: (a.time || "").substring(0, 5),
    price: Number(a.price),
    listPrice: Number(a.list_price ?? a.price),
    priceKind: a.price_kind ?? "avulso",
    status: a.status,
    notes: a.notes ?? null,
    paymentMethod: a.payment_method ?? null,
    createdAt: a.created_at,
  }));

  const clientPlan = client.plan_id ? plans.find((p: any) => p.id === client.plan_id) : null;

  const mappedClient = {
    id: client.id,
    name: client.name,
    phone: client.phone,
    email: client.email ?? null,
    planId: client.plan_id ?? null,
    planName: clientPlan?.name ?? null,
    customCuts: client.custom_cuts ?? 0,
    customBeards: client.custom_beards ?? 0,
    customEyebrows: client.custom_eyebrows ?? 0,
    planStartDate: client.plan_start_date ?? null,
    planEndDate: client.plan_end_date ?? null,
    planCanceledAt: client.plan_canceled_at ?? null,
    createdAt: client.created_at,
  };

  return {
    client: mappedClient,
    subscription: null,
    appointments,
    services,
    plans,
    occupancy,
  };
}
export async function insertExpense(actor: string, input: any) {
  const { error } = await admin().from('expenses').insert({
    description: input.description, amount: input.amount, kind: input.kind, category: input.category, date: input.date, recurring: input.recurring
  });
  if (error) fail(error, 'Falha ao criar despesa.');
  await writeAudit(actor, "criar", "despesa", null, "Despesa lançada.");
}

export async function insertProduct(actor: string, input: any) {
  const { error } = await admin().from('products').insert({
    name: input.name, cost_price: input.costPrice, sale_price: input.salePrice, stock: input.stock, min_stock: input.minStock, active: input.active
  });
  if (error) fail(error, 'Falha ao criar produto.');
  await writeAudit(actor, 'criar', 'produto', null, "Produto cadastrado.");
}

export async function resetOperational(actor: string) {
  const db = admin();
  await db.from('appointments').delete().neq('id', 'impossible');
  await db.from('sales').delete().neq('id', 'impossible');
  await db.from('expenses').delete().neq('id', 'impossible');
  await db.from('clients').update({ plan_id: null, plan_start_date: null, plan_end_date: null }).neq('id', 'impossible');
  await writeAudit(actor, 'excluir', 'sessao', null, 'Dados operacionais resetados.');
}

export async function clearAuditOnly(actor: string) {
  await admin().from('audit_log').delete().neq('id', 'impossible');
  await writeAudit(actor, 'excluir', 'sessao', null, 'Log de auditoria limpo.');
}

export async function findActivePlan(planId: string): Promise<Plan | null> {
  const db = admin();
  // 1. Tenta buscar pelo ID exato
  let { data, error } = await db
    .from("plans")
    .select("*")
    .eq("id", planId)
    .eq("active", true)
    .maybeSingle();

  // 2. Se não encontrar e for referência de plano personalizado
  if (!data && (planId === "plan-custom" || planId.includes("custom") || planId.includes("personalizado"))) {
    const res = await db
      .from("plans")
      .select("*")
      .eq("custom_price", true)
      .eq("active", true)
      .maybeSingle();
    data = res.data;
  }

  // 3. Fallback: se ainda assim não encontrar, tenta pelo ID aproximado
  if (!data) {
    const res = await db
      .from("plans")
      .select("*")
      .ilike("id", `%${planId}%`)
      .eq("active", true)
      .maybeSingle();
    data = res.data;
  }

  if (!data) return null;

  return {
    id: data.id,
    name: data.name,
    description: data.description || "",
    price: Number(data.price),
    cutsPerMonth: data.cuts_per_month,
    benefits: data.benefits || [],
    active: data.active,
    customPrice: data.custom_price || false,
    startDate: data.start_date,
    endDate: data.end_date,
    createdAt: data.created_at,
  };
}

export interface PaymentFeeConfig {
  module: "shop" | "plan" | "appointment";
  method: "pix" | "debit" | "credit" | "cash";
  feePercentage: number;
}

export async function getPaymentFeesConfig(): Promise<PaymentFeeConfig[]> {
  const { data, error } = await admin().from("payment_fees_config").select("*");
  if (error || !data) return [];
  return data.map((r: any) => ({
    module: r.module as any,
    method: r.method as any,
    feePercentage: Number(r.fee_percentage) || 0,
  }));
}

export async function savePaymentFeesConfig(
  actor: string,
  configs: PaymentFeeConfig[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const db = admin();
    // Apaga registros existentes e reinsere de forma idempotente
    await db.from("payment_fees_config").delete().neq("module", "impossible");
    if (configs && configs.length > 0) {
      const rows = configs.map((c) => ({
        module: c.module,
        method: c.method,
        fee_percentage: Number(c.feePercentage) || 0,
      }));
      const { error } = await db.from("payment_fees_config").insert(rows);
      if (error) {
        console.error("[savePaymentFeesConfig] Erro ao inserir taxas:", error);
        return { ok: false, error: "Falha ao salvar taxas no banco." };
      }
    }
    await writeAudit(actor, "editar", "settings", null, "Taxas de pagamento atualizadas.");
    return { ok: true };
  } catch (err: any) {
    console.error("[savePaymentFeesConfig] Exceção:", err);
    return { ok: false, error: err.message || "Erro desconhecido ao salvar taxas." };
  }
}

export async function listSubscriptions(barberId?: string): Promise<Subscription[]> {
  const db = admin();
  let query = db.from("subscriptions").select("*").order("created_at", { ascending: false });
  if (barberId) {
    query = query.eq("barber_id", barberId);
  }
  const { data, error } = await query;
  if (error || !data) return [];
  return data.map((r: any) => ({
    id: r.id,
    barberId: r.barber_id,
    planId: r.plan_id,
    customerEmail: r.customer_email,
    mpPayerId: r.mp_payer_id,
    mpPreapprovalId: r.mp_preapproval_id,
    status: r.status,
    rejectionCode: r.rejection_code,
    amount: Number(r.amount) || 0,
    nextPaymentDate: r.next_payment_date,
    chargedAmount: Number(r.charged_amount || 0),
    chargedQuantity: Number(r.charged_quantity || 0),
    lastChargedDate: r.last_charged_date,
    customCuts: r.custom_cuts,
    customBeards: r.custom_beards,
    customEyebrows: r.custom_eyebrows,
    startDate: r.start_date,
    endDate: r.end_date,
    cancelRequestedAt: r.cancel_requested_at,
    canceledAt: r.canceled_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function upsertSubscription(sub: any): Promise<any> {
  const db = admin();
  const row: Record<string, any> = {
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
  if (sub.rejectionCode !== undefined) row.rejection_code = sub.rejectionCode;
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
  return data;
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
  return data?.customer_email || null;
}

export async function cancelSubscriptionStaff(
  actor: string,
  input: { type: "mercadopago" | "manual"; targetId: string }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = admin();
  const now = new Date().toISOString();

  if (input.type === "mercadopago") {
    const { data: sub, error: findErr } = await db
      .from("subscriptions")
      .select("*")
      .or(`id.eq.${input.targetId},mp_preapproval_id.eq.${input.targetId}`)
      .maybeSingle();

    if (findErr || !sub) {
      return { ok: false, error: "Assinatura não encontrada." };
    }

    const { error: updateErr } = await db
      .from("subscriptions")
      .update({ status: "canceled", canceled_at: now, updated_at: now })
      .eq("id", sub.id);

    if (updateErr) {
      return { ok: false, error: "Falha ao cancelar assinatura." };
    }

    if (sub.customer_email) {
      await db
        .from("clients")
        .update({ plan_canceled_at: now })
        .ilike("email", sub.customer_email);
    }

    await writeAudit(
      actor,
      "cancelar",
      "assinatura",
      sub.id,
      `Assinatura Mercado Pago cancelada (${sub.customer_email || sub.mp_preapproval_id}).`
    );
    return { ok: true };
  } else {
    const { data: client, error: findErr } = await db
      .from("clients")
      .select("id, name, plan_id")
      .eq("id", input.targetId)
      .maybeSingle();

    if (findErr || !client) {
      return { ok: false, error: "Cliente não encontrado." };
    }

    const { error: updateErr } = await db
      .from("clients")
      .update({ plan_id: null, plan_canceled_at: now })
      .eq("id", client.id);

    if (updateErr) {
      return { ok: false, error: "Falha ao remover plano do cliente." };
    }

    await writeAudit(
      actor,
      "cancelar",
      "cliente",
      client.id,
      `Plano cancelado/removido do cliente "${client.name}".`
    );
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
  }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = admin();
  if (input.type === "mercadopago") {
    const { error } = await db
      .from("subscriptions")
      .update({
        start_date: input.startDate,
        end_date: input.endDate,
        updated_at: new Date().toISOString(),
      })
      .or(`id.eq.${input.targetId},mp_preapproval_id.eq.${input.targetId}`);

    if (error) return { ok: false, error: "Falha ao atualizar vigência da assinatura." };
    await writeAudit(
      actor,
      "editar",
      "assinatura",
      input.targetId,
      `Datas de vigência atualizadas: ${input.startDate ?? "—"} até ${input.endDate ?? "—"}`
    );
    return { ok: true };
  } else {
    const { error } = await db
      .from("clients")
      .update({
        plan_start_date: input.startDate,
        plan_end_date: input.endDate,
      })
      .eq("id", input.targetId);

    if (error) return { ok: false, error: "Falha ao atualizar vigência do cliente." };
    await writeAudit(
      actor,
      "editar",
      "cliente",
      input.targetId,
      `Datas de vigência atualizadas: ${input.startDate ?? "—"} até ${input.endDate ?? "—"}`
    );
    return { ok: true };
  }
}

export async function exportFullBackup(actor: string): Promise<any> {
  const snapshot = await loadSnapshot(true);
  const backup = {
    version: 1,
    exportedAt: new Date().toISOString(),
    exportedBy: actor,
    data: {
      clients: snapshot.clients,
      appointments: snapshot.appointments,
      services: snapshot.services,
      plans: snapshot.plans,
      products: snapshot.products,
      sales: snapshot.sales,
      expenses: snapshot.expenses,
      audit: snapshot.audit,
    },
  };
  await writeAudit(actor, "criar", "sessao", null, "Backup completo exportado.");
  return backup;
}

export async function importFullBackup(payload: any, mode: "merge" | "replace", actor: string): Promise<{ ok: boolean; message: string }> {
  try {
    const db = admin();
    const data = payload?.data || payload;

    if (mode === "replace") {
      await db.from("appointments").delete().neq("id", "impossible");
      await db.from("sales").delete().neq("id", "impossible");
      await db.from("expenses").delete().neq("id", "impossible");
      await db.from("clients").delete().neq("id", "impossible");
      await db.from("services").delete().neq("id", "impossible");
      await db.from("plans").delete().neq("id", "impossible");
      await db.from("products").delete().neq("id", "impossible");
    }

    if (Array.isArray(data.plans) && data.plans.length > 0) {
      const rows = data.plans.map((p: any) => ({
        id: p.id,
        name: p.name,
        description: p.description || "",
        price: p.price,
        cuts_per_month: p.cutsPerMonth,
        benefits: p.benefits || [],
        active: p.active ?? true,
        custom_price: p.customPrice ?? false,
        start_date: p.startDate,
        end_date: p.endDate,
      }));
      await db.from("plans").upsert(rows, { onConflict: "id" });
    }

    if (Array.isArray(data.services) && data.services.length > 0) {
      const rows = data.services.map((s: any) => ({
        id: s.id,
        name: s.name,
        price: s.price,
        duration_min: s.durationMin,
        active: s.active ?? true,
      }));
      await db.from("services").upsert(rows, { onConflict: "id" });
    }

    if (Array.isArray(data.clients) && data.clients.length > 0) {
      const rows = data.clients.map((c: any) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        address: c.address || "",
        email: c.email || null,
        plan_id: c.planId || null,
        default_price: c.defaultPrice || 0,
        notes: c.notes || null,
        custom_cuts: c.customCuts,
        custom_beards: c.customBeards,
        customEyebrows: c.customEyebrows,
        plan_start_date: c.planStartDate,
        plan_end_date: c.planEndDate,
      }));
      await db.from("clients").upsert(rows, { onConflict: "id" });
    }

    if (Array.isArray(data.products) && data.products.length > 0) {
      const rows = data.products.map((p: any) => ({
        id: p.id,
        name: p.name,
        cost_price: p.costPrice,
        sale_price: p.salePrice,
        stock: p.stock,
        min_stock: p.minStock || 0,
        active: p.active ?? true,
      }));
      await db.from("products").upsert(rows, { onConflict: "id" });
    }

    if (Array.isArray(data.appointments) && data.appointments.length > 0) {
      const rows = data.appointments.map((a: any) => ({
        id: a.id,
        client_id: a.clientId,
        service_id: a.serviceId,
        date: a.date,
        time: a.time,
        price: a.price,
        list_price: a.listPrice ?? a.price,
        price_kind: a.priceKind ?? "avulso",
        status: a.status ?? "agendado",
        payment_method: a.paymentMethod || null,
        notes: a.notes || null,
      }));
      await db.from("appointments").upsert(rows, { onConflict: "id" });
    }

    if (Array.isArray(data.sales) && data.sales.length > 0) {
      const rows = data.sales.map((s: any) => ({
        id: s.id,
        product_id: s.productId,
        quantity: s.quantity,
        unit_cost: s.unitCost || 0,
        unit_price: s.unitPrice,
        payment_method: s.paymentMethod || "balcao",
        fee_amount: s.feeAmount || 0,
        net_price: s.netPrice || s.unitPrice * s.quantity,
      }));
      await db.from("sales").upsert(rows, { onConflict: "id" });
    }

    if (Array.isArray(data.expenses) && data.expenses.length > 0) {
      const rows = data.expenses.map((e: any) => ({
        id: e.id,
        description: e.description,
        amount: e.amount,
        kind: e.kind,
        category: e.category,
        date: e.date,
        recurring: e.recurring || false,
      }));
      await db.from("expenses").upsert(rows, { onConflict: "id" });
    }

    await writeAudit(actor, "criar", "sessao", null, `Backup restaurado no modo ${mode}.`);
    return { ok: true, message: `Backup restaurado com sucesso (${mode}).` };
  } catch (err: any) {
    return { ok: false, message: err.message || "Falha ao restaurar backup." };
  }
}

export async function insertAgendaClosure(
  actor: string,
  input: { date: string; startTime: string; endTime: string; reason: string | null },
): Promise<void> {
  const [sH, sM] = input.startTime.split(":").map(Number);
  const [eH, eM] = input.endTime.split(":").map(Number);
  let currentMin = sH * 60 + sM;
  const endMin = eH * 60 + eM;
  
  const rows = [];
  while (currentMin < endMin) {
    const nextMin = currentMin + 30; // Intervalo de 30 minutos na tabela
    if (nextMin > endMin) break;
    
    const startStr = `${String(Math.floor(currentMin / 60)).padStart(2, "0")}:${String(currentMin % 60).padStart(2, "0")}`;
    const endStr = `${String(Math.floor(nextMin / 60)).padStart(2, "0")}:${String(nextMin % 60).padStart(2, "0")}`;
    
    rows.push({
      date: input.date,
      start_time: startStr,
      end_time: endStr,
      reason: input.reason ?? null,
    });
    
    currentMin = nextMin;
  }
  
  if (rows.length === 0) return;

  const { error } = await admin().from("agenda_closures").insert(rows);
  if (error) fail(error, "Falha ao fechar agenda.");
  await writeAudit(actor, "criar", "agenda_closure", null, `Agenda fechada em ${input.date} das ${input.startTime} às ${input.endTime}.`);
}

export async function removeAgendaClosure(actor: string, id: string): Promise<void> {
  const { error } = await admin().from("agenda_closures").delete().eq("id", id);
  if (error) fail(error, "Falha ao reabrir agenda.");
  await writeAudit(actor, "excluir", "agenda_closure", id, "Agenda reaberta (fechamento cancelado).");
}

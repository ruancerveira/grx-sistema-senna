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
    id: c.id, name: c.name, phone: c.phone, address: c.address, email: c.email,
    planId: c.plan_id, defaultPrice: c.default_price, notes: c.notes,
    customCuts: c.custom_cuts, customBeards: c.custom_beards, customEyebrows: c.custom_eyebrows,
    planStartDate: c.plan_start_date, planEndDate: c.plan_end_date, planCanceledAt: c.plan_canceled_at,
    createdAt: c.created_at
  });
  const mapAppt = (a: any) => ({
    priceKind: a.price_kind ?? "avulso", notes: a.notes ?? null,
    id: a.id, clientId: a.client_id, serviceId: a.service_id, date: a.date, time: (a.time || "").substring(0, 5),
    price: a.price, listPrice: a.list_price, paymentMethod: a.payment_method, status: a.status, createdAt: a.created_at
  });
  const mapService = (s: any) => ({
    id: s.id, name: s.name, price: s.price, durationMin: s.duration_min, active: s.active
  });
  const mapPlan = (p: any) => ({
    id: p.id, name: p.name, description: p.description, price: p.price,
    cutsPerMonth: p.cuts_per_month, benefits: p.benefits, active: p.active,
    customPrice: p.custom_price, startDate: p.start_date, endDate: p.end_date, createdAt: p.created_at
  });
  const mapProduct = (p: any) => ({
    id: p.id, name: p.name, costPrice: p.cost_price, salePrice: p.sale_price,
    stock: p.stock, minStock: p.min_stock, active: p.active, createdAt: p.created_at
  });
  const mapSale = (s: any) => ({
    id: s.id,
    productId: s.product_id,
    quantity: Number(s.quantity),
    unitCost: Number(s.unit_cost ?? 0),
    unitPrice: Number(s.unit_price ?? 0),
    paymentMethod: s.payment_method ?? "balcao",
    feeAmount: Number(s.fee_amount ?? 0),
    netPrice: Number(s.net_price ?? 0),
    soldAt: s.sold_at || s.created_at || new Date().toISOString()
  });
  const mapExpense = (e: any) => ({
    id: e.id, description: e.description, amount: e.amount, kind: e.kind,
    category: e.category, date: e.date, recurring: e.recurring, createdAt: e.created_at
  });
  const validEntities = ["cliente", "plano", "agendamento", "produto", "venda", "despesa", "servico", "sessao"];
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

export async function insertService(actor: string, input: any): Promise<void> {
  const { error } = await admin().from("services").insert(input);
  if (error) fail(error, "Falha ao criar serviço.");
  await writeAudit(actor, "criar", "servico", null, "Serviço criado.");
}
export async function patchService(actor: string, id: string, input: any): Promise<void> {
  const { error } = await admin().from("services").update(input).eq("id", id);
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
  const { error } = await admin().from('appointments').update({ status }).eq('id', id);
  if (error) fail(error, 'Falha ao atualizar status do agendamento.');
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

export async function findActivePlan(clientId: string): Promise<any> { return null; }
export async function exportFullBackup(actor: string): Promise<any> { return null; }
export async function importFullBackup(...args: any[]): Promise<any> { return null; }
export async function getPaymentFeesConfig(): Promise<any> { return []; }
export async function savePaymentFeesConfig(actor: string, config: any): Promise<any> { return null; }
export async function cancelSubscriptionStaff(...args: any[]): Promise<any> { return null; }
export async function listSubscriptions(barberId?: string): Promise<any> { return []; }
export async function updateSubscriberDatesStaff(...args: any[]): Promise<any> { return null; }
export async function upsertSubscription(sub: any): Promise<any> { return null; }
export async function deleteSubscriptionByPreapprovalId(id: string): Promise<any> { return null; }
export async function findSubscriptionEmail(email: string): Promise<any> { return null; }

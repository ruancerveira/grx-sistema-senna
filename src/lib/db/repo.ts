import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createAndDispatchNotification, type DispatchNotificationParams } from "@/lib/push/server";
import type {
  Plan,
  Subscription,
  AppointmentStatus,
  PriceKind,
  ExpenseKind,
} from "@/lib/types";
import type {
  ClientInput,
  PlanInput,
  ServiceInput,
  AppointmentInput,
  ProductInput,
  ExpenseInput,
  AgendaClosureInput,
  BackupPayload,
} from "@/lib/validation";

// ---------------------------------------------------------------------------
// Erro tipado para o domínio de banco
// ---------------------------------------------------------------------------
export class DbError extends Error {
  status: number;
  constructor(message: string, status: number = 500) {
    super(message);
    this.status = status;
    this.name = "DbError";
  }
}

// ---------------------------------------------------------------------------
// Tipos internos de linha do banco (raw rows vindos do Supabase)
// ---------------------------------------------------------------------------
interface RawClient {
  id: string;
  name: string;
  phone: string;
  address: string | null;
  email: string | null;
  plan_id: string | null;
  default_price: number | string;
  notes: string | null;
  custom_cuts: number | string | null;
  custom_beards: number | string | null;
  custom_eyebrows: number | string | null;
  plan_start_date: string | null;
  plan_end_date: string | null;
  plan_canceled_at: string | null;
  payment_method: string | null;
  fee_amount: number | string | null;
  net_price: number | string | null;
  created_at: string;
}

interface RawAppointment {
  id: string;
  client_id: string;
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

interface RawService {
  id: string;
  name: string;
  price: number | string;
  duration_min: number | string;
  active: boolean;
}

interface RawPlan {
  id: string;
  name: string;
  description: string | null;
  price: number | string;
  cuts_per_month: number | string | null;
  benefits: string[] | null;
  active: boolean;
  custom_price: boolean | null;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
}

interface RawProduct {
  id: string;
  name: string;
  cost_price: number | string;
  sale_price: number | string;
  stock: number | string;
  min_stock: number | string | null;
  active: boolean;
  created_at: string;
}

interface RawSale {
  id: string;
  product_id: string;
  quantity: number | string;
  unit_cost: number | string | null;
  unit_price: number | string | null;
  payment_method: string | null;
  fee_amount: number | string | null;
  net_price: number | string | null;
  sold_at: string | null;
  created_at: string | null;
}

interface RawExpense {
  id: string;
  description: string;
  amount: number | string;
  kind: string;
  category: string;
  date: string;
  recurring: boolean;
  created_at: string;
}

interface RawAudit {
  id: string;
  actor: string;
  action: string;
  entity: string;
  entity_id: string | null;
  details: string;
  created_at: string;
}

interface RawClosure {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  reason: string | null;
  created_at: string;
}

interface RawOccupancy {
  id: string;
  date: string;
  time: string;
  service_id: string;
  status: string;
}

interface RawSubscription {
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
  charged_amount: number | string;
  charged_quantity: number | string;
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

interface RawPaymentFeeConfig {
  module: string;
  method: string;
  fee_percentage: number | string;
}

// ---------------------------------------------------------------------------
// Tipo de retorno público do snapshot
// ---------------------------------------------------------------------------
export interface StoreSnapshot {
  clients: ReturnType<typeof mapClient>[];
  appointments: ReturnType<typeof mapAppt>[];
  services: ReturnType<typeof mapService>[];
  plans: ReturnType<typeof mapPlan>[];
  products: ReturnType<typeof mapProduct>[];
  sales: ReturnType<typeof mapSale>[];
  expenses: ReturnType<typeof mapExpense>[];
  audit: ReturnType<typeof mapAudit>[];
  occupancy: ReturnType<typeof mapOccupancy>[];
  agendaClosures: ReturnType<typeof mapClosure>[];
}

// ---------------------------------------------------------------------------
// Singleton do cliente admin (service_role)
// ---------------------------------------------------------------------------
let _adminClient: SupabaseClient | null = null;

function admin(): SupabaseClient {
  if (_adminClient) return _adminClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new DbError("Credenciais de servidor Supabase ausentes.", 503);
  _adminClient = createClient(url, key, { auth: { persistSession: false } });
  return _adminClient;
}

// ---------------------------------------------------------------------------
// Helpers internos
// ---------------------------------------------------------------------------
async function safeNotify(params: DispatchNotificationParams): Promise<void> {
  try {
    await createAndDispatchNotification(params);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn("[Notifications] Falha silenciosa ao despachar push:", message);
  }
}

function fail(error: unknown, msg: string): never {
  console.error("DB ERROR", error);
  throw new DbError(msg, 500);
}

// ---------------------------------------------------------------------------
// Mappers (raw row → domínio)
// ---------------------------------------------------------------------------
function mapClient(c: RawClient) {
  return {
    id: c.id,
    name: c.name,
    phone: c.phone,
    address: c.address ?? "",
    email: c.email ?? null,
    planId: c.plan_id ?? null,
    defaultPrice: Number(c.default_price ?? 0),
    notes: c.notes ?? null,
    customCuts: c.custom_cuts != null ? Number(c.custom_cuts) : undefined,
    customBeards: c.custom_beards != null ? Number(c.custom_beards) : undefined,
    customEyebrows: c.custom_eyebrows != null ? Number(c.custom_eyebrows) : undefined,
    planStartDate: c.plan_start_date ?? null,
    planEndDate: c.plan_end_date ?? null,
    planCanceledAt: c.plan_canceled_at ?? null,
    createdAt: c.created_at,
  };
}

function mapAppt(a: RawAppointment) {
  return {
    id: a.id,
    clientId: a.client_id,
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

function mapService(s: RawService) {
  return {
    id: s.id,
    name: s.name,
    price: Number(s.price),
    durationMin: Number(s.duration_min),
    active: Boolean(s.active),
  };
}

function mapPlan(p: RawPlan): Plan {
  return {
    id: p.id,
    name: p.name,
    description: p.description ?? "",
    price: Number(p.price),
    cutsPerMonth: p.cuts_per_month != null ? Number(p.cuts_per_month) : null,
    benefits: Array.isArray(p.benefits) ? p.benefits : [],
    active: Boolean(p.active),
    customPrice: Boolean(p.custom_price),
    startDate: p.start_date ?? null,
    endDate: p.end_date ?? null,
    createdAt: p.created_at,
  };
}

function mapProduct(p: RawProduct) {
  return {
    id: p.id,
    name: p.name,
    costPrice: Number(p.cost_price),
    salePrice: Number(p.sale_price),
    stock: Number(p.stock),
    minStock: Number(p.min_stock ?? 0),
    active: Boolean(p.active),
    createdAt: p.created_at,
  };
}

function mapSale(s: RawSale) {
  return {
    id: s.id,
    productId: s.product_id,
    quantity: Number(s.quantity),
    unitCost: Number(s.unit_cost ?? 0),
    unitPrice: Number(s.unit_price ?? 0),
    paymentMethod: s.payment_method ?? "balcao",
    feeAmount: s.fee_amount != null ? Number(s.fee_amount) : undefined,
    netPrice: (s.net_price != null && Number(s.net_price) > 0) ? Number(s.net_price) : undefined,
    soldAt: s.sold_at || s.created_at || new Date().toISOString(),
  };
}

function mapExpense(e: RawExpense) {
  return {
    id: e.id,
    description: e.description,
    amount: Number(e.amount),
    kind: e.kind as ExpenseKind,
    category: e.category,
    date: e.date,
    recurring: Boolean(e.recurring),
    createdAt: e.created_at,
  };
}

const VALID_AUDIT_ENTITIES = new Set([
  "cliente", "plano", "agendamento", "produto", "venda",
  "despesa", "servico", "sessao", "agenda_closure", "settings",
]);

function mapAudit(a: RawAudit) {
  return {
    id: a.id,
    actor: a.actor,
    action: a.action,
    entity: VALID_AUDIT_ENTITIES.has(a.entity) ? a.entity : "sessao",
    entityId: a.entity_id,
    details: a.details,
    timestamp: a.created_at || new Date().toISOString(),
  };
}

function mapClosure(c: RawClosure) {
  return {
    id: c.id,
    date: c.date,
    startTime: (c.start_time || "").substring(0, 5),
    endTime: (c.end_time || "").substring(0, 5),
    reason: c.reason,
    createdAt: c.created_at,
  };
}

function mapOccupancy(a: RawOccupancy) {
  return {
    id: a.id,
    date: a.date,
    time: (a.time || "").substring(0, 5),
    serviceId: a.service_id,
    status: a.status as AppointmentStatus,
  };
}

// ---------------------------------------------------------------------------
// Auditoria
// ---------------------------------------------------------------------------
export async function writeAudit(
  actor: string,
  action: string,
  entity: string,
  entity_id: string | null,
  details: string,
): Promise<void> {
  const { error } = await admin().from("audit_log").insert({ actor, action, entity, entity_id, details });
  if (error) console.error("Audit error:", error);
}

// ---------------------------------------------------------------------------
// Leitura geral
// ---------------------------------------------------------------------------
// Force Vercel rebuild 4
export async function loadSnapshot(_forceFresh = false): Promise<StoreSnapshot> {
  const db = admin();
  const [clients, appointments, services, plans, products, sales, expenses, audit, closures] =
    await Promise.all([
      db.from("clients").select("*"),
      db.from("appointments").select("*"),
      db.from("services").select("*"),
      db.from("plans").select("*"),
      db.from("products").select("*"),
      db.from("sales").select("*"),
      db.from("expenses").select("*"),
      db.from("audit_log").select("*").order("created_at", { ascending: false }).limit(200),
      db.from("agenda_closures").select("*"),
    ]);

  const rawClients = (clients.data ?? []) as RawClient[];
  const rawAppts = (appointments.data ?? []) as RawAppointment[];
  const rawServices = (services.data ?? []) as RawService[];
  const rawPlans = (plans.data ?? []) as RawPlan[];
  const rawProducts = (products.data ?? []) as RawProduct[];
  const rawSales = (sales.data ?? []) as RawSale[];
  const rawExpenses = (expenses.data ?? []) as RawExpense[];
  const rawAudit = (audit.data ?? []) as RawAudit[];
  const rawClosures = (closures.data ?? []) as RawClosure[];

  return {
    clients: rawClients.map(mapClient),
    appointments: rawAppts.map(mapAppt),
    services: rawServices.map(mapService),
    plans: rawPlans.map(mapPlan),
    products: rawProducts.map(mapProduct),
    sales: rawSales.map(mapSale),
    expenses: rawExpenses.map(mapExpense),
    audit: rawAudit.map(mapAudit),
    occupancy: rawAppts.map((a) => mapOccupancy({
      id: a.id, date: a.date, time: a.time,
      service_id: a.service_id, status: a.status,
    })),
    agendaClosures: rawClosures.map(mapClosure),
  };
}

export async function loadPublicCatalog(_forceFresh = false) {
  const db = admin();
  const [services, closures, appointments] = await Promise.all([
    db.from("services").select("*").eq("active", true),
    db.from("agenda_closures").select("*"),
    db.from("appointments").select("id, date, time, service_id, status").eq("status", "agendado"),
  ]);

  return {
    services: ((services.data ?? []) as RawService[]).map(mapService),
    agendaClosures: ((closures.data ?? []) as RawClosure[]).map(mapClosure),
    occupancy: ((appointments.data ?? []) as RawOccupancy[]).map(mapOccupancy),
  };
}

// ---------------------------------------------------------------------------
// Clientes
// ---------------------------------------------------------------------------
export async function insertClient(
  actor: string,
  input: ClientInput,
  id?: string,
): Promise<void> {
  const payload: Record<string, unknown> = {
    name: input.name,
    phone: input.phone,
    address: input.address,
    email: input.email,
    plan_id: input.planId,
    default_price: input.defaultPrice,
    notes: input.notes,
    custom_cuts: input.customCuts ?? 0,
    custom_beards: input.customBeards ?? 0,
    custom_eyebrows: input.customEyebrows ?? 0,
    plan_start_date: input.planStartDate ?? null,
    plan_end_date: input.planEndDate ?? null,
  };
  if (id) payload.id = id;

  const { data, error } = await admin().from("clients").insert(payload).select("id").single();
  if (error) fail(error, "Falha ao criar cliente.");
  await writeAudit(actor, "criar", "cliente", data?.id ?? null, `Cliente "${input.name}" cadastrado.`);
}

export async function patchClient(
  actor: string,
  id: string,
  input: ClientInput,
): Promise<void> {
  const { error } = await admin().from("clients").update({
    name: input.name,
    phone: input.phone,
    address: input.address,
    email: input.email,
    plan_id: input.planId,
    default_price: input.defaultPrice,
    notes: input.notes,
    custom_cuts: input.customCuts ?? 0,
    custom_beards: input.customBeards ?? 0,
    custom_eyebrows: input.customEyebrows ?? 0,
    plan_start_date: input.planStartDate ?? null,
    plan_end_date: input.planEndDate ?? null,
  }).eq("id", id);
  if (error) fail(error, "Falha ao atualizar cliente.");
  await writeAudit(actor, "editar", "cliente", id, `Cliente "${input.name}" atualizado.`);
}

export async function removeClient(actor: string, id: string): Promise<void> {
  const { error } = await admin().from("clients").delete().eq("id", id);
  if (error) fail(error, "Falha ao remover cliente.");
  await writeAudit(actor, "excluir", "cliente", id, "Cliente removido.");
}

// ---------------------------------------------------------------------------
// Planos
// ---------------------------------------------------------------------------
export async function insertPlan(actor: string, input: PlanInput): Promise<void> {
  const payload: Record<string, unknown> = {
    name: input.name,
    description: input.description,
    price: input.price,
    cuts_per_month: input.cutsPerMonth,
    benefits: input.benefits,
    active: input.active,
    custom_price: input.customPrice ?? false,
    start_date: input.startDate ?? null,
    end_date: input.endDate ?? null,
  };
  const { error } = await admin().from("plans").insert(payload);
  if (error) fail(error, "Falha ao criar plano.");
  await writeAudit(actor, "criar", "plano", null, `Plano "${input.name}" criado.`);
}

export async function patchPlan(actor: string, id: string, input: PlanInput): Promise<void> {
  const { error } = await admin().from("plans").update({
    name: input.name,
    description: input.description,
    price: input.price,
    cuts_per_month: input.cutsPerMonth,
    benefits: input.benefits,
    active: input.active,
    custom_price: input.customPrice ?? false,
    start_date: input.startDate ?? null,
    end_date: input.endDate ?? null,
  }).eq("id", id);
  if (error) fail(error, "Falha ao editar plano.");
  await writeAudit(actor, "editar", "plano", id, `Plano "${input.name}" atualizado.`);
}

export async function removePlan(actor: string, id: string): Promise<void> {
  const { error } = await admin().from("plans").delete().eq("id", id);
  if (error) fail(error, "Falha ao remover plano.");
  await writeAudit(actor, "excluir", "plano", id, "Plano removido.");
}

// ---------------------------------------------------------------------------
// Serviços
// ---------------------------------------------------------------------------
export async function insertService(actor: string, input: ServiceInput): Promise<void> {
  const { error } = await admin().from("services").insert({
    name: input.name,
    price: input.price,
    duration_min: input.durationMin,
    active: input.active,
  });
  if (error) fail(error, "Falha ao criar serviço.");
  await writeAudit(actor, "criar", "servico", null, `Serviço "${input.name}" criado.`);
}

export async function patchService(actor: string, id: string, input: ServiceInput): Promise<void> {
  const { error } = await admin().from("services").update({
    name: input.name,
    price: input.price,
    duration_min: input.durationMin,
    active: input.active,
  }).eq("id", id);
  if (error) fail(error, "Falha ao editar serviço.");
  await writeAudit(actor, "editar", "servico", id, `Serviço "${input.name}" atualizado.`);
}

export async function removeService(actor: string, id: string): Promise<void> {
  const { error } = await admin().from("services").delete().eq("id", id);
  if (error) fail(error, "Falha ao remover serviço.");
  await writeAudit(actor, "excluir", "servico", id, "Serviço removido.");
}

// ---------------------------------------------------------------------------
// Agendamentos
// ---------------------------------------------------------------------------
export async function insertAppointment(
  actor: string,
  input: AppointmentInput,
): Promise<void> {
  const timeFormatted = (input.time || "").substring(0, 5);
  const payload = {
    client_id: input.clientId,
    service_id: input.serviceId,
    date: input.date,
    time: timeFormatted,
    status: input.status ?? "agendado",
    price: input.price,
    list_price: input.price,
    price_kind: "tabela" as PriceKind,
    notes: input.notes ?? null,
  };

  const { error } = await admin().from("appointments").insert(payload);
  if (error) fail(error, "Falha ao agendar.");
  await writeAudit(actor, "criar", "agendamento", null, "Agendamento criado.");

  try {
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
        body: `Seu agendamento foi confirmado para ${input.date} às ${timeFormatted} no Studio Senna.`,
        category: "appointment_created",
        url: "/agendar?tab=appointments",
        data: { date: input.date, time: timeFormatted },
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
  const { error } = await admin().from("appointments").update({
    client_id: input.clientId,
    service_id: input.serviceId,
    date: input.date,
    time: input.time,
    price: input.price,
    list_price: input.price,
    price_kind: "tabela",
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

// ---------------------------------------------------------------------------
// Produtos
// ---------------------------------------------------------------------------
export async function insertProduct(actor: string, input: ProductInput): Promise<void> {
  const { error } = await admin().from("products").insert({
    name: input.name,
    cost_price: input.costPrice,
    sale_price: input.salePrice,
    stock: input.stock,
    min_stock: input.minStock,
    active: input.active,
  });
  if (error) fail(error, "Falha ao criar produto.");
  await writeAudit(actor, "criar", "produto", null, `Produto "${input.name}" cadastrado.`);
}

export async function patchProduct(actor: string, id: string, input: ProductInput): Promise<void> {
  const { error } = await admin().from("products").update({
    name: input.name,
    cost_price: input.costPrice,
    sale_price: input.salePrice,
    stock: input.stock,
    min_stock: input.minStock,
    active: input.active,
  }).eq("id", id);
  if (error) fail(error, "Falha ao atualizar produto.");
  await writeAudit(actor, "editar", "produto", id, `Produto "${input.name}" atualizado.`);
}

export async function removeProduct(actor: string, id: string): Promise<void> {
  const { error } = await admin().from("products").delete().eq("id", id);
  if (error) fail(error, "Falha ao remover produto.");
  await writeAudit(actor, "excluir", "produto", id, "Produto removido.");
}

export async function sellProduct(
  actor: string,
  id: string,
  qty: number,
  method: string,
): Promise<{ ok: true }> {
  const db = admin();
  const { data: p, error: pErr } = await db
    .from("products")
    .select("name, sale_price, cost_price, stock")
    .eq("id", id)
    .single();

  const product = p as { name: string; sale_price: number; cost_price: number; stock: number } | null;
  if (pErr || !product) fail(pErr || new Error("Produto não encontrado."), "Produto não encontrado.");

  const currentStock = Number(product.stock);
  if (currentStock < qty) {
    fail(new Error("Estoque insuficiente"), `Estoque insuficiente: restam ${currentStock} unidade(s).`);
  }

  const { error: rpcErr } = await db.rpc("sell_product_stock", {
    p_id: id,
    p_qty: qty,
    p_cost: Number(product.cost_price),
    p_price: Number(product.sale_price),
    p_method: method || "balcao",
  });

  if (rpcErr) {
    console.warn("[sellProduct] RPC falhou, executando fallback direto:", rpcErr);
    const { error: stockErr } = await db
      .from("products")
      .update({ stock: currentStock - qty })
      .eq("id", id);
    if (stockErr) fail(stockErr, "Falha ao atualizar estoque do produto.");

    const { error: saleErr } = await db.from("sales").insert({
      product_id: id,
      quantity: qty,
      unit_cost: Number(product.cost_price),
      unit_price: Number(product.sale_price),
      sold_at: new Date().toISOString(),
      payment_method: method || "balcao",
      fee_amount: 0,
      net_price: Number(product.sale_price) * qty,
    });
    if (saleErr) fail(saleErr, "Falha ao registrar venda.");
  }

  await writeAudit(actor, "criar", "venda", id, `Venda de ${qty}x "${product.name}" (${method || "balcao"}).`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Venda de plano (manual)
// ---------------------------------------------------------------------------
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

  const { error } = await db.from("clients").update({
    plan_id: planId,
    payment_method: paymentMethod,
    fee_amount: feeAmount,
    net_price: netPrice,
  }).eq("id", clientId);

  if (error) return { ok: false, error: "Falha ao vincular plano." };
  await writeAudit(actor, "editar", "cliente", clientId, `Plano vinculado (Venda via ${paymentMethod}).`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Despesas
// ---------------------------------------------------------------------------
export async function insertExpense(actor: string, input: ExpenseInput): Promise<void> {
  const { error } = await admin().from("expenses").insert({
    description: input.description,
    amount: input.amount,
    kind: input.kind,
    category: input.category,
    date: input.date,
    recurring: input.recurring,
  });
  if (error) fail(error, "Falha ao criar despesa.");
  await writeAudit(actor, "criar", "despesa", null, "Despesa lançada.");
}

export async function patchExpense(actor: string, id: string, input: ExpenseInput): Promise<void> {
  const { error } = await admin().from("expenses").update({
    description: input.description,
    amount: input.amount,
    kind: input.kind,
    category: input.category,
    date: input.date,
    recurring: input.recurring,
  }).eq("id", id);
  if (error) fail(error, "Falha ao atualizar despesa.");
  await writeAudit(actor, "editar", "despesa", id, "Despesa atualizada.");
}

export async function removeExpense(actor: string, id: string): Promise<void> {
  const { error } = await admin().from("expenses").delete().eq("id", id);
  if (error) fail(error, "Falha ao remover despesa.");
  await writeAudit(actor, "excluir", "despesa", id, "Despesa removida.");
}

// ---------------------------------------------------------------------------
// Portal público do cliente
// ---------------------------------------------------------------------------
export async function bookPublic(
  input: Record<string, unknown>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = admin();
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
  const { data: service } = await db.from("services").select("price").eq("id", serviceId).maybeSingle();
  const price = service ? Number((service as { price: number }).price) : (Number(input.price) || 50);

  const timeRaw = typeof input.time === "string" ? input.time : "";
  const timeFmt = timeRaw.substring(0, 5);

  const payload = {
    client_id: clientId,
    service_id: serviceId,
    date: input.date,
    time: timeFmt,
    status: "agendado",
    price,
    list_price: price,
    price_kind: input.priceKind ?? "tabela",
    notes: input.notes ?? null,
  };

  const { error } = await db.from("appointments").insert(payload);
  if (error) return { ok: false, error: "Falha ao agendar: " + error.message };

  await writeAudit("Portal do Cliente", "criar", "agendamento", null,
    `Agendamento confirmado para ${String(input.date)} às ${timeFmt}`);

  const clientName = typeof input.name === "string" ? input.name : "Cliente";

  await safeNotify({
    recipientType: "manager", recipientId: "all",
    title: "✂️ Novo Agendamento!",
    body: `${clientName} agendou para ${String(input.date)} às ${timeFmt}.`,
    category: "appointment_created", url: "/agendamentos",
    data: { clientName, clientPhone: input.phone, date: input.date, time: timeFmt, serviceId },
    priority: "high",
  });

  await safeNotify({
    recipientType: "client", recipientId: String(input.phone),
    title: "🎉 Corte Agendado com Sucesso!",
    body: `Seu horário para ${String(input.date)} às ${timeFmt} foi confirmado no Studio Senna.`,
    category: "appointment_created", url: "/agendar?tab=appointments",
    data: { date: input.date, time: timeFmt, serviceId },
    priority: "normal",
  });

  return { ok: true };
}

export async function cancelCustomerAppointment(
  id: string,
  _phone?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  let clientName = "Cliente";
  let apptDate = "";
  let apptTime = "";

  try {
    const { data: appt } = await admin()
      .from("appointments")
      .select("date, time, clients(name, phone)")
      .eq("id", id)
      .maybeSingle();
    const raw = appt as { date?: string; time?: string; clients?: { name: string; phone: string } } | null;
    if (raw?.clients?.name) clientName = raw.clients.name;
    apptDate = raw?.date || "";
    apptTime = (raw?.time || "").substring(0, 5);
  } catch {
    // dados de notificação são best-effort
  }

  const { error } = await admin().from("appointments").update({ status: "cancelado" }).eq("id", id);
  if (error) return { ok: false, error: "Falha ao cancelar: " + error.message };
  await writeAudit("Portal do Cliente", "editar", "agendamento", id, "Agendamento cancelado pelo cliente.");

  await safeNotify({
    recipientType: "manager", recipientId: "all",
    title: "❌ Agendamento Cancelado",
    body: `${clientName} cancelou o agendamento de ${apptDate} às ${apptTime}.`,
    category: "appointment_canceled", url: "/agendamentos",
    data: { appointmentId: id, clientName, date: apptDate, time: apptTime },
    priority: "normal",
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
  const timeFormatted = (input.time || "").substring(0, 5);
  let clientName = "Cliente";
  let clientPhone = input.phone || "";

  try {
    const { data: appt } = await admin()
      .from("appointments")
      .select("clients(name, phone)")
      .eq("id", input.appointmentId)
      .maybeSingle();
    const c = (appt as { clients?: { name: string; phone: string } } | null)?.clients;
    if (c?.name) clientName = c.name;
    if (!clientPhone && c?.phone) clientPhone = c.phone;
  } catch {
    // best-effort
  }

  const { error } = await admin().from("appointments").update({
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
    recipientType: "manager", recipientId: "all",
    title: "🔄 Horário Remarcado!",
    body: `${clientName} remarcou o corte para ${input.date} às ${timeFormatted}.`,
    category: "appointment_rescheduled", url: "/agendamentos",
    data: { appointmentId: input.appointmentId, clientName, date: input.date, time: timeFormatted },
    priority: "normal",
  });

  if (clientPhone) {
    await safeNotify({
      recipientType: "client", recipientId: clientPhone,
      title: "🔄 Horário Remarcado com Sucesso!",
      body: `Seu novo horário é ${input.date} às ${timeFormatted} no Studio Senna.`,
      category: "appointment_rescheduled", url: "/agendar?tab=appointments",
      data: { appointmentId: input.appointmentId, date: input.date, time: timeFormatted },
    });
  }

  return { ok: true };
}

export async function cancelCustomerPlan(
  phone: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = admin();
  const { data: allClients } = await db.from("clients").select("id, phone, name");
  const clients = (allClients ?? []) as { id: string; phone: string; name: string }[];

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

  await safeNotify({
    recipientType: "manager", recipientId: "all",
    title: "⚠️ Assinatura Cancelada",
    body: `O cliente ${client.name || phone} cancelou o plano de assinatura.`,
    category: "plan_cancellation_requested", url: "/clientes",
    data: { clientId: client.id, phone },
  });

  return { ok: true };
}

export async function loadCustomerPortalData(
  phone: string,
  name?: string,
  email?: string,
): Promise<{
  client: ReturnType<typeof mapClient> & { planName: string | null } | null;
  subscription: null;
  appointments: ReturnType<typeof mapAppt>[];
  services: ReturnType<typeof mapService>[];
  plans: Plan[];
  occupancy: ReturnType<typeof mapOccupancy>[];
}> {
  const db = admin();

  const [servicesRes, plansRes, activeApptsRes, allClientsRes] = await Promise.all([
    db.from("services").select("*").eq("active", true),
    db.from("plans").select("*").eq("active", true),
    db.from("appointments").select("id, date, time, service_id, status").eq("status", "agendado"),
    db.from("clients").select("*"),
  ]);

  const services = ((servicesRes.data ?? []) as RawService[]).map(mapService);
  const plans = ((plansRes.data ?? []) as RawPlan[]).map(mapPlan);
  const occupancy = ((activeApptsRes.data ?? []) as RawOccupancy[]).map(mapOccupancy);
  const allClients = (allClientsRes.data ?? []) as RawClient[];

  const phoneDigits = (phone || "").replace(/\D/g, "");
  const normSuffix = phoneDigits.slice(-8);

  let rawClient = allClients.find((c) => {
    const cDigits = (c.phone || "").replace(/\D/g, "");
    if (!cDigits || !phoneDigits) return false;
    return (
      cDigits === phoneDigits ||
      (cDigits.length >= 8 && phoneDigits.length >= 8 &&
        (cDigits.endsWith(normSuffix) || phoneDigits.endsWith(cDigits.slice(-8))))
    );
  });

  if (!rawClient && name && name.trim().length >= 2) {
    const { data: newClient } = await db.from("clients").insert({
      name: name.trim(),
      phone,
      email: email?.trim() || null,
      notes: "Auto-cadastro via portal do cliente",
    }).select("*").single();

    if (newClient) {
      rawClient = newClient as RawClient;
      await writeAudit("Portal do Cliente", "criar", "cliente", rawClient.id,
        `Novo cliente cadastrado no portal: ${name.trim()}`);
    }
  }

  if (!rawClient) {
    return { client: null, subscription: null, appointments: [], services, plans, occupancy };
  }

  const { data: clientAppts } = await db
    .from("appointments")
    .select("*")
    .eq("client_id", rawClient.id)
    .order("date", { ascending: false });

  const appointments = ((clientAppts ?? []) as RawAppointment[]).map(mapAppt);
  const mappedClient = mapClient(rawClient);
  const clientPlan = rawClient.plan_id ? plans.find((p) => p.id === rawClient.plan_id) : null;

  return {
    client: { ...mappedClient, planName: clientPlan?.name ?? null },
    subscription: null,
    appointments,
    services,
    plans,
    occupancy,
  };
}

export async function syncCustomerEmailPlan(
  phone: string,
  email: string,
): Promise<{ ok: true; data: { planName: string | null } } | { ok: false; error: string }> {
  const db = admin();
  const { data: allClients } = await db.from("clients").select("id, phone, plan_id");
  const clients = (allClients ?? []) as { id: string; phone: string; plan_id: string | null }[];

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

  await db.from("clients").update({ email }).eq("id", client.id);

  let planName: string | null = null;
  if (client.plan_id) {
    const { data: p } = await db.from("plans").select("name").eq("id", client.plan_id).maybeSingle();
    planName = (p as { name: string } | null)?.name ?? null;
  }

  return { ok: true, data: { planName } };
}

// ---------------------------------------------------------------------------
// Planos ativos
// ---------------------------------------------------------------------------
export async function listActivePlans(): Promise<Plan[]> {
  const db = admin();
  const { data } = await db.from("plans").select("*").eq("active", true);
  return ((data ?? []) as RawPlan[]).map(mapPlan);
}

export async function findActivePlan(planId: string): Promise<Plan | null> {
  const db = admin();

  let { data } = await db.from("plans").select("*").eq("id", planId).eq("active", true).maybeSingle();

  if (!data && (planId === "plan-custom" || planId.includes("custom") || planId.includes("personalizado"))) {
    const res = await db.from("plans").select("*").eq("custom_price", true).eq("active", true).maybeSingle();
    data = res.data;
  }

  if (!data) {
    const res = await db.from("plans").select("*").ilike("id", `%${planId}%`).eq("active", true).maybeSingle();
    data = res.data;
  }

  if (!data) return null;
  return mapPlan(data as RawPlan);
}

// ---------------------------------------------------------------------------
// Taxas de pagamento
// ---------------------------------------------------------------------------
export interface PaymentFeeConfig {
  module: "shop" | "plan" | "appointment";
  method: "pix" | "debit" | "credit" | "cash";
  feePercentage: number;
}

export async function getPaymentFeesConfig(): Promise<PaymentFeeConfig[]> {
  const { data, error } = await admin().from("payment_fees_config").select("*");
  if (error || !data) return [];
  return (data as RawPaymentFeeConfig[]).map((r) => ({
    module: r.module as PaymentFeeConfig["module"],
    method: r.method as PaymentFeeConfig["method"],
    feePercentage: Number(r.fee_percentage) || 0,
  }));
}

export async function savePaymentFeesConfig(
  actor: string,
  configs: PaymentFeeConfig[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const db = admin();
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
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erro desconhecido ao salvar taxas.";
    console.error("[savePaymentFeesConfig] Exceção:", err);
    return { ok: false, error: message };
  }
}

// ---------------------------------------------------------------------------
// Assinaturas Mercado Pago
// ---------------------------------------------------------------------------
export async function listSubscriptions(barberId?: string): Promise<Subscription[]> {
  const db = admin();
  let query = db.from("subscriptions").select("*").order("created_at", { ascending: false });
  if (barberId) query = query.eq("barber_id", barberId);

  const { data, error } = await query;
  if (error || !data) return [];

  return (data as RawSubscription[]).map((r) => ({
    id: r.id,
    barberId: r.barber_id,
    planId: r.plan_id,
    customerEmail: r.customer_email,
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

export async function cancelSubscriptionStaff(
  actor: string,
  input: { type: "mercadopago" | "manual"; targetId: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = admin();
  const now = new Date().toISOString();

  if (input.type === "mercadopago") {
    const { data: sub, error: findErr } = await db
      .from("subscriptions")
      .select("*")
      .or(`id.eq.${input.targetId},mp_preapproval_id.eq.${input.targetId}`)
      .maybeSingle();

    if (findErr || !sub) return { ok: false, error: "Assinatura não encontrada." };

    const { error: updateErr } = await db
      .from("subscriptions")
      .update({ status: "canceled", canceled_at: now, updated_at: now })
      .eq("id", (sub as RawSubscription).id);

    if (updateErr) return { ok: false, error: "Falha ao cancelar assinatura." };

    const subData = sub as RawSubscription;
    if (subData.customer_email) {
      await db.from("clients").update({ plan_canceled_at: now }).ilike("email", subData.customer_email);
    }

    await writeAudit(actor, "cancelar", "assinatura", subData.id,
      `Assinatura Mercado Pago cancelada (${subData.customer_email || subData.mp_preapproval_id}).`);
    return { ok: true };

  } else {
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
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = admin();

  if (input.type === "mercadopago") {
    const { error } = await db
      .from("subscriptions")
      .update({ start_date: input.startDate, end_date: input.endDate, updated_at: new Date().toISOString() })
      .or(`id.eq.${input.targetId},mp_preapproval_id.eq.${input.targetId}`);

    if (error) return { ok: false, error: "Falha ao atualizar vigência da assinatura." };
    await writeAudit(actor, "editar", "assinatura", input.targetId,
      `Datas de vigência atualizadas: ${input.startDate ?? "—"} até ${input.endDate ?? "—"}`);
    return { ok: true };

  } else {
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

// ---------------------------------------------------------------------------
// Backup e Restore
// ---------------------------------------------------------------------------
export async function exportFullBackup(actor: string): Promise<BackupPayload> {
  const snapshot = await loadSnapshot(true);
  const backup = {
    metadata: {
      version: 1,
      exportedAt: new Date().toISOString(),
      system: "Studio Senna",
      actor,
    },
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
  return backup as unknown as BackupPayload;
}

export async function importFullBackup(
  payload: BackupPayload,
  mode: "merge" | "replace",
  actor: string,
): Promise<{ ok: boolean; message: string }> {
  try {
    const db = admin();
    const data = payload?.data ?? (payload as unknown as BackupPayload["data"]);

    if (mode === "replace") {
      if (process.env.SUPABASE_ALLOW_DESTRUCTIVE !== "true") {
        throw new DbError("Restore em modo replace bloqueado por segurança. (SUPABASE_ALLOW_DESTRUCTIVE=false)", 403);
      }
      // Chama a função RPC PostgreSQL que executa o replace (wipe + inserts)
      // dentro de uma única transação atômica
      const { error } = await db.rpc("restore_backup_replace", { backup_data: data });
      if (error) fail(error, "Falha na transação RPC de restore");
    } else {
      // Modo Merge continua fazendo upserts um a um
      if (Array.isArray(data.plans) && data.plans.length > 0) {
        const rows = data.plans.map((p) => ({
          id: p.id, name: p.name, description: p.description || "",
          price: p.price, cuts_per_month: p.cutsPerMonth,
          benefits: p.benefits || [], active: p.active ?? true,
          custom_price: p.customPrice ?? false,
          start_date: p.startDate, end_date: p.endDate,
        }));
        await db.from("plans").upsert(rows, { onConflict: "id" });
      }

      if (Array.isArray(data.services) && data.services.length > 0) {
        const rows = data.services.map((s) => ({
          id: s.id, name: s.name, price: s.price,
          duration_min: s.durationMin, active: s.active ?? true,
        }));
        await db.from("services").upsert(rows, { onConflict: "id" });
      }

      if (Array.isArray(data.clients) && data.clients.length > 0) {
        const rows = data.clients.map((c) => ({
          id: c.id, name: c.name, phone: c.phone, address: c.address || "",
          email: c.email || null, plan_id: c.planId || null,
          default_price: c.defaultPrice || 0, notes: c.notes || null,
          custom_cuts: c.customCuts, custom_beards: c.customBeards,
          custom_eyebrows: c.customEyebrows,
          plan_start_date: c.planStartDate, plan_end_date: c.planEndDate,
        }));
        await db.from("clients").upsert(rows, { onConflict: "id" });
      }

      if (Array.isArray(data.products) && data.products.length > 0) {
        const rows = data.products.map((p) => ({
          id: p.id, name: p.name, cost_price: p.costPrice,
          sale_price: p.salePrice, stock: p.stock,
          min_stock: p.minStock || 0, active: p.active ?? true,
        }));
        await db.from("products").upsert(rows, { onConflict: "id" });
      }

      if (Array.isArray(data.appointments) && data.appointments.length > 0) {
        const rows = data.appointments.map((a) => ({
          id: a.id, client_id: a.clientId, service_id: a.serviceId,
          date: a.date, time: a.time, price: a.price,
          list_price: a.listPrice ?? a.price, price_kind: a.priceKind ?? "avulso",
          status: a.status ?? "agendado", notes: a.notes || null,
        }));
        await db.from("appointments").upsert(rows, { onConflict: "id" });
      }

      if (Array.isArray(data.sales) && data.sales.length > 0) {
        const rows = data.sales.map((s) => ({
          id: s.id, product_id: s.productId, quantity: s.quantity,
          unit_cost: s.unitCost || 0, unit_price: s.unitPrice,
          payment_method: "balcao",
        }));
        await db.from("sales").upsert(rows, { onConflict: "id" });
      }

      if (Array.isArray(data.expenses) && data.expenses.length > 0) {
        const rows = data.expenses.map((e) => ({
          id: e.id, description: e.description, amount: e.amount,
          kind: e.kind, category: e.category, date: e.date,
          recurring: e.recurring || false,
        }));
        await db.from("expenses").upsert(rows, { onConflict: "id" });
      }
    }

    await writeAudit(actor, "criar", "sessao", null, `Backup restaurado no modo ${mode}.`);
    return { ok: true, message: `Backup restaurado com sucesso (${mode}).` };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Falha ao restaurar backup.";
    return { ok: false, message };
  }
}

// ---------------------------------------------------------------------------
// Reset operacional (admin only)
// ---------------------------------------------------------------------------
export async function resetOperational(actor: string): Promise<void> {
  if (process.env.SUPABASE_ALLOW_DESTRUCTIVE !== "true") {
    throw new DbError("Operação destrutiva bloqueada por segurança. (SUPABASE_ALLOW_DESTRUCTIVE=false)", 403);
  }
  const db = admin();
  await db.from("appointments").delete().neq("id", "impossible");
  await db.from("sales").delete().neq("id", "impossible");
  await db.from("expenses").delete().neq("id", "impossible");
  await db.from("clients").update({ plan_id: null, plan_start_date: null, plan_end_date: null }).neq("id", "impossible");
  await writeAudit(actor, "excluir", "sessao", null, "Dados operacionais resetados.");
}

export async function clearAuditOnly(actor: string): Promise<void> {
  if (process.env.SUPABASE_ALLOW_DESTRUCTIVE !== "true") {
    throw new DbError("Operação destrutiva bloqueada por segurança. (SUPABASE_ALLOW_DESTRUCTIVE=false)", 403);
  }
  await admin().from("audit_log").delete().neq("id", "impossible");
  await writeAudit(actor, "excluir", "sessao", null, "Log de auditoria limpo.");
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
  const { error } = await admin().from("agenda_closures").insert(rows);
  if (error) fail(error, "Falha ao fechar agenda.");
  await writeAudit(actor, "criar", "agenda_closure", null,
    `Agenda fechada em ${input.date} das ${input.startTime} às ${input.endTime}.`);
}

export async function removeAgendaClosure(actor: string, id: string): Promise<void> {
  const { error } = await admin().from("agenda_closures").delete().eq("id", id);
  if (error) fail(error, "Falha ao reabrir agenda.");
  await writeAudit(actor, "excluir", "agenda_closure", id, "Agenda reaberta (fechamento cancelado).");
}

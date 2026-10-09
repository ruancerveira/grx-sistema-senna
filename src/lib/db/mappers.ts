import type { SlotOccupancy } from "@/lib/agenda";
import { isPriceKind } from "@/lib/pricing";
import type {
  Appointment,
  AuditAction,
  AuditEntry,
  AuditEntity,
  Client,
  Expense,
  Plan,
  Product,
  Sale,
  Service,
  Subscription,
} from "@/lib/types";
import { isAppointmentStatus, isSubscriptionStatus } from "@/lib/types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function asBool(value: unknown): boolean {
  return value === true;
}

function asNullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return typeof value === "string" ? value : null;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

export function isoDateOf(value: unknown): string {
  const raw = asString(value);
  return raw.length >= 10 ? raw.slice(0, 10) : raw;
}

export function hhmmOf(value: unknown): string {
  const raw = asString(value);
  return raw.length >= 5 ? raw.slice(0, 5) : raw;
}

export function mapPlan(row: unknown): Plan | null {
  if (!isRecord(row)) return null;
  return {
    id: asString(row.id),
    barberId: asString(row.barber_id, "senna"),
    name: asString(row.name),
    description: asString(row.description),
    price: asNumber(row.price),
    cutsPerMonth: row.cuts_per_month === null ? null : asNumber(row.cuts_per_month),
    benefits: asStringArray(row.benefits),
    active: asBool(row.active),
    customPrice: asBool(row.custom_price),
      startDate: asNullableString(row.start_date),
      endDate: asNullableString(row.end_date),
      paymentLink: asNullableString(row.payment_link),
    createdAt: asString(row.created_at),
  };
}

export function mapSubscription(row: unknown): Subscription | null {
  if (!isRecord(row)) return null;
  const status = asString(row.status);
  if (!isSubscriptionStatus(status)) return null;
  return {
    id: asString(row.id),
    barberId: asString(row.barber_id),
    planId: asString(row.plan_id),
    customerEmail: asNullableString(row.customer_email),
    mpPayerId: asNullableString(row.mp_payer_id),
    mpPreapprovalId: asString(row.mp_preapproval_id),
    status,
    rejectionCode: asNullableString(row.rejection_code),
    amount: asNumber(row.amount),
    nextPaymentDate: asNullableString(row.next_payment_date),
    chargedAmount: asNumber(row.charged_amount),
    chargedQuantity: asNumber(row.charged_quantity),
    lastChargedDate: asNullableString(row.last_charged_date),
    customCuts: asNumber(row.custom_cuts),
    customBeards: asNumber(row.custom_beards),
    customEyebrows: asNumber(row.custom_eyebrows),
    startDate: asNullableString(row.start_date),
    endDate: asNullableString(row.end_date),
    cancelRequestedAt: asNullableString(row.cancel_requested_at),
    canceledAt: asNullableString(row.canceled_at),
    createdAt: asString(row.created_at),
    updatedAt: asString(row.updated_at),
  };
}

export function mapService(row: unknown): Service | null {
  if (!isRecord(row)) return null;
  return {
    id: asString(row.id),
    barberId: row.barber_id ? asString(row.barber_id) : undefined,
    name: asString(row.name),
    price: asNumber(row.price),
    durationMin: asNumber(row.duration_min),
    active: asBool(row.active),
  };
}

export function mapClient(row: unknown): Client | null {
  if (!isRecord(row)) return null;
  return {
    id: asString(row.id),
    name: asString(row.name),
    phone: asString(row.phone),
    address: asString(row.address),
    email: asNullableString(row.email),
    planId: asNullableString(row.plan_id),
    defaultPrice: asNumber(row.default_price),
    notes: asNullableString(row.notes),
    customCuts: row.custom_cuts != null ? asNumber(row.custom_cuts) : undefined,
    customBeards: row.custom_beards != null ? asNumber(row.custom_beards) : undefined,
    customEyebrows: row.custom_eyebrows != null ? asNumber(row.custom_eyebrows) : undefined,
    planStartDate: asNullableString(row.plan_start_date),
    planEndDate: asNullableString(row.plan_end_date),
    cancelRequestedAt: asNullableString(row.cancel_requested_at),
    planCanceledAt: asNullableString(row.plan_canceled_at),
    paymentMethod: row.payment_method ? asString(row.payment_method) : undefined,
    feeAmount: row.fee_amount != null ? asNumber(row.fee_amount) : undefined,
    netPrice: row.net_price != null ? asNumber(row.net_price) : undefined,
    preferredBarberId: row.preferred_barber_id ? asString(row.preferred_barber_id) : undefined,
    active: row.active !== false,
    birthDate: row.birth_date ? asString(row.birth_date) : undefined,
    createdAt: asString(row.created_at),
  };
}

export function mapAppointment(row: unknown): Appointment | null {
  if (!isRecord(row)) return null;
  const status = asString(row.status);
  const kind = row.price_kind;
  if (!isAppointmentStatus(status) || !isPriceKind(kind)) return null;
  return {
    id: asString(row.id),
    barberId: asString(row.barber_id),
    clientId: asString(row.client_id),
    serviceId: asString(row.service_id),
    date: isoDateOf(row.date),
    time: hhmmOf(row.time),
    price: asNumber(row.price),
    listPrice: asNumber(row.list_price),
    priceKind: kind,
    status,
    notes: asNullableString(row.notes),
    paymentMethod: row.payment_method ? asString(row.payment_method) : undefined,
    feeAmount: row.fee_amount != null ? asNumber(row.fee_amount) : undefined,
    netPrice: row.net_price != null ? asNumber(row.net_price) : undefined,
    createdAt: asString(row.created_at),
  };
}

export function mapProduct(row: unknown): Product | null {
  if (!isRecord(row)) return null;
  return {
    id: asString(row.id),
    name: asString(row.name),
    category: row.category === "bebida" ? "bebida" : "produto",
    costPrice: asNumber(row.cost_price),
    salePrice: asNumber(row.sale_price),
    stock: asNumber(row.stock),
    minStock: asNumber(row.min_stock),
    active: asBool(row.active),
    createdAt: asString(row.created_at),
  };
}

export function mapSale(row: unknown): Sale | null {
  if (!isRecord(row)) return null;
  return {
    id: asString(row.id),
    barberId: asString(row.barber_id, "senna"),
    productId: asString(row.product_id),
    quantity: asNumber(row.quantity),
    unitCost: asNumber(row.unit_cost),
    unitPrice: asNumber(row.unit_price),
    paymentMethod: row.payment_method ? asString(row.payment_method) : undefined,
    feeAmount: row.fee_amount != null ? asNumber(row.fee_amount) : undefined,
    netPrice: row.net_price != null ? asNumber(row.net_price) : undefined,
    soldAt: asString(row.sold_at),
  };
}

export function mapExpense(row: unknown): Expense | null {
  if (!isRecord(row)) return null;
  const kind = asString(row.kind);
  if (kind !== "fixa" && kind !== "variavel") return null;
  return {
    id: asString(row.id),
    barberId: asString(row.barber_id, "senna"),
    description: asString(row.description),
    amount: asNumber(row.amount),
    kind,
    category: asString(row.category),
    date: isoDateOf(row.date),
    recurring: asBool(row.recurring),
    createdAt: asString(row.created_at),
  };
}

const AUDIT_ACTIONS: ReadonlySet<string> = new Set([
  "criar",
  "editar",
  "excluir",
  "vender",
  "login",
  "logout",
]);

const AUDIT_ENTITIES: ReadonlySet<string> = new Set([
  "cliente",
  "plano",
  "agendamento",
  "produto",
  "venda",
  "despesa",
  "servico",
  "sessao",
  "agenda_closure",
  "settings",
]);

export function mapOccupancy(row: unknown): SlotOccupancy | null {
  if (!isRecord(row)) return null;
  const status = asString(row.status);
  if (!isAppointmentStatus(status)) return null;
  return {
    id: asString(row.id),
    date: isoDateOf(row.date),
    time: hhmmOf(row.time),
    serviceId: asString(row.service_id),
    status,
  };
}

function isAuditAction(value: string): value is AuditAction {
  return AUDIT_ACTIONS.has(value);
}

function isAuditEntity(value: string): value is AuditEntity {
  return AUDIT_ENTITIES.has(value);
}

export function mapAudit(row: unknown): AuditEntry | null {
  if (!isRecord(row)) return null;
  const action = asString(row.action);
  const entity = asString(row.entity);
  if (!isAuditAction(action) || !isAuditEntity(entity)) return null;
  return {
    id: asString(row.id),
    actor: asString(row.actor),
    action,
    entity,
    entityId: asNullableString(row.entity_id),
    details: asString(row.details),
    timestamp: asString(row.created_at),
  };
}

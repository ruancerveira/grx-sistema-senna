/**
 * Tipos de domínio do sistema da barbearia.
 * Espelham 1:1 o schema Postgres em supabase/schema.sql para
 * facilitar a troca do repositório local pelo Supabase.
 */

export type ID = string;

export type UserRole = "admin" | "gerente" | "barbeiro";

export interface Barber {
  readonly id: string;
  name: string;
  slug: string;
  email?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  active: boolean;
  paymentLink?: string | null;
}

export interface SessionUser {
  readonly id: ID;
  readonly name: string;
  readonly email: string;
  readonly role: UserRole;
  readonly avatarUrl?: string | null;
  readonly phone?: string | null;
  readonly barberId?: string | null;
}

export interface AppSettings {
  readonly id: string;
  studioName: string;
  managerName: string;
  managerEmail: string;
  managerPhone: string | null;
  managerAvatarUrl: string | null;
  soundEnabled: boolean;
  updatedAt: string;
}

export interface Client {
  readonly id: ID;
  name: string;
  phone: string;
  address: string;
  email: string | null;
  planId: ID | null;
  /** Valor padro cobrado do cliente (ex.: corte avulso negociado) */
  defaultPrice: number;
  notes: string | null;
  customCuts?: number;
  customBeards?: number;
  customEyebrows?: number;
  planStartDate?: string | null;
  planEndDate?: string | null;
  cancelRequestedAt?: string | null;
  planCanceledAt?: string | null;
  paymentMethod?: string;
  feeAmount?: number;
  netPrice?: number;
  preferredBarberId?: string | null;
  active: boolean;
  paymentLink?: string | null;
  birthDate?: string | null;
  readonly createdAt: string;
}

export interface Plan {
  readonly id: ID;
  barberId?: string | null;
  name: string;
  description: string;
  /** Mensalidade em BRL */
  price: number;
  /** null = cortes ilimitados */
  cutsPerMonth: number | null;
  benefits: string[];
  active: boolean;
  paymentLink?: string | null;
  /** true = preço aberto/editável no checkout */
  customPrice: boolean;
  /** Data ISO (yyyy-MM-dd) de início da vigência do plano */
  startDate?: string | null;
  /** Data ISO (yyyy-MM-dd) de término/validade do plano */
  endDate?: string | null;
  readonly createdAt: string;
}

export type SubscriptionStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "canceled"
  | "incomplete"
  | "unpaid";

const SUBSCRIPTION_STATUS_SET: ReadonlySet<string> = new Set([
  "active",
  "trialing",
  "past_due",
  "canceled",
  "incomplete",
  "unpaid",
]);

export function isSubscriptionStatus(value: string): value is SubscriptionStatus {
  return SUBSCRIPTION_STATUS_SET.has(value);
}

export interface Subscription {
  readonly id: ID;
  /** Identifica a barbearia (tenant) — usado no external_reference do Mercado Pago. */
  barberId: string;
  /** ID interno do plano. */
  planId: string;
  customerEmail: string | null;
  customerPhone?: string | null;
  mpPayerId: string | null;
  mpPreapprovalId: string;
  status: SubscriptionStatus;
  /** Código de recusa do Mercado Pago (ex.: cc_rejected_high_risk). */
  rejectionCode: string | null;
  /** Valor recorrente em BRL. */
  amount: number;
  /** Próxima data de cobrança (ISO date) vinda do Mercado Pago. */
  nextPaymentDate: string | null;
  /** Total já arrecadado (summarized.charged_amount do MP). */
  chargedAmount: number;
  /** Quantidade de cobranças pagas (summarized.charged_quantity do MP). */
  chargedQuantity: number;
  /** Data da última cobrança paga (ISO date). */
  lastChargedDate: string | null;
  customCuts?: number;
  customBeards?: number;
  customEyebrows?: number;
  startDate?: string | null;
  endDate?: string | null;
  cancelRequestedAt?: string | null;
  canceledAt?: string | null;
  readonly createdAt: string;
  updatedAt: string;
}

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  active: "Ativa",
  trialing: "Em teste",
  past_due: "Pagamento pendente",
  canceled: "Cancelada",
  incomplete: "Incompleta",
  unpaid: "Não paga",
};

export interface CustomerSubscriptionData {
  id: string;
  planId: string;
  planName?: string | null;
  status: string;
  amount: number;
  nextPaymentDate: string | null;
  paymentMethod: "mercadopago" | "manual" | "pix_manual";
  lastChargedDate?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  customCuts?: number;
  customBeards?: number;
  customEyebrows?: number;
  cancelRequestedAt?: string | null;
  canceledAt?: string | null;
  isGracePeriod?: boolean;
  createdAt: string;
}

export interface Service {
  readonly id: ID;
  barberId?: string | null;
  name: string;
  price: number;
  durationMin: number;
  active: boolean;
  paymentLink?: string | null;
}

export const APPOINTMENT_STATUSES = [
  "agendado",
  "confirmado",
  "concluido",
  "cancelado",
] as const;

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

const APPOINTMENT_STATUS_SET: ReadonlySet<string> = new Set(APPOINTMENT_STATUSES);

export function isAppointmentStatus(value: string): value is AppointmentStatus {
  return APPOINTMENT_STATUS_SET.has(value);
}

export const PRICE_KINDS = ["tabela", "desconto", "cortesia"] as const;

export type PriceKind = (typeof PRICE_KINDS)[number];

export interface Appointment {
  readonly id: ID;
  clientId: ID;
  barberId?: string | null;
  serviceId: ID;
  /** Data ISO: yyyy-MM-dd */
  date: string;
  /** Hora local: HH:mm */
  time: string;
  /** Valor cobrado – entra no Financeiro quando status = concluido */
  price: number;
  /** Preço de tabela do serviço no momento do agendamento (ou troca de serviço) */
  listPrice: number;
  priceKind: PriceKind;
  status: AppointmentStatus;
  notes: string | null;
  paymentMethod?: string;
  feeAmount?: number;
  netPrice?: number;
  readonly createdAt: string;
}

export interface CheckoutProductItem {
  readonly productId: ID;
  readonly quantity: number;
}

export interface Product {
  readonly id: ID;
  name: string;
  costPrice: number;
  salePrice: number;
  stock: number;
  minStock: number;
  active: boolean;
  paymentLink?: string | null;
  category: "produto" | "bebida";
  readonly createdAt: string;
}

export interface Sale {
  readonly id: ID;
  productId: ID;
  barberId?: string | null;
  quantity: number;
  /** Custo unitário congelado no momento da venda */
  unitCost: number;
  /** Preço unitário congelado no momento da venda */
  unitPrice: number;
  paymentMethod?: string;
  feeAmount?: number;
  netPrice?: number;
  readonly soldAt: string;
}

export interface AgendaClosure {
  readonly id: ID;
  date: string;
  startTime: string;
  endTime: string;
  reason: string | null;
  readonly createdAt: string;
}

export type ExpenseKind = "fixa" | "variavel";

export interface Expense {
  readonly id: ID;
  description: string;
  amount: number;
  kind: ExpenseKind;
  category: string;
  /** Data ISO: yyyy-MM-dd */
  date: string;
  /** true = despesa fixa recorrente, lançada em todos os meses a partir da data */
  recurring: boolean;
  /**
   * Dono da despesa. null/undefined: despesa do estúdio (legado) ou da loja
   * (Senna Shop) — a atribuição efetiva é resolvida em `isExpenseOwnedByBarber`.
   */
  barberId?: string | null;
  readonly createdAt: string;
}

export type AuditAction = string;

export type AuditEntity = string;

export interface AuditEntry {
  readonly id: ID;
  readonly actor: string;
  readonly action: AuditAction;
  readonly entity: AuditEntity;
  readonly entityId: ID | null;
  readonly details: string;
  readonly timestamp: string;
}

export const APPOINTMENT_STATUS_LABEL: Record<AppointmentStatus, string> = {
  agendado: "Agendado",
  confirmado: "Confirmado",
  concluido: "Concluído",
  cancelado: "Cancelado",
};

export const PRICE_KIND_LABEL: Record<PriceKind, string> = {
  tabela: "Tabela",
  desconto: "Desconto",
  cortesia: "Cortesia",
};

export const EXPENSE_KIND_LABEL: Record<ExpenseKind, string> = {
  fixa: "Gasto fixo",
  variavel: "Gasto variável",
};

export type StoreResult =
  | { ok: true; requested?: boolean; message?: string; data?: unknown }
  | { ok: false; error: string; requested?: boolean };

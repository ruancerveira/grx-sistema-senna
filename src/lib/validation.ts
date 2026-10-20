import { z } from "zod";
import { isValidBrWhatsApp } from "@/lib/phone";
import { cleanCpf, isValidCpf } from "@/lib/cpf";
import { PLAN_LINE_IDS } from "@/lib/plans";
import { APPOINTMENT_STATUSES } from "@/lib/types";

/**
 * Fronteira de validação de dados (Zod) usada pelos formulários.
 * Quando o backend Supabase entrar, estes mesmos schemas validam
 * os payloads das Route Handlers.
 */

// Utilidade de Sanitização Anti-XSS (C4) sem dependências externas
export function sanitizeHtml(str: string): string {
  if (!str) return str;
  return str.replace(/<[^>]*>?/gm, "").trim();
}

const money = z
  .number({ message: "Informe um valor numérico" })
  .min(0, "O valor não pode ser negativo")
  .max(1_000_000, "Valor acima do limite permitido");

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (use o seletor de data)");

const hourMinute = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido (HH:mm)");

export const clientSchema = z.object({
  name: z.string().trim().min(2, "Nome precisa de ao menos 2 caracteres").max(120),
  phone: z.string().trim().min(8, "Número de telefone inválido").max(20),
  address: z.preprocess(
    (v) => (v === null || v === undefined ? "" : v),
    z.string().trim().max(200).transform(sanitizeHtml)
  ).default(""),
  email: z.preprocess(
    (v) => (v === null || v === undefined ? "" : v),
    z
      .string()
      .trim()
      .email("E-mail inválido")
      .max(160)
      .or(z.literal(""))
  ).transform((v) => (v === "" ? null : v)).default(null),
  planId: z.string().nullable().default(null),
  defaultPrice: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? 0 : Number(v)),
    money.min(0, "Valor não pode ser negativo"),
  ),
  notes: z.preprocess(
    (v) => (v === null || v === undefined ? "" : v),
    z.string().trim().max(500).transform(sanitizeHtml)
  ).transform((v) => (v === "" ? null : v)).default(null),
  customCuts: z.number().int().min(0).optional(),
  customBeards: z.number().int().min(0).optional(),
  customEyebrows: z.number().int().min(0).optional(),
  planStartDate: z.preprocess(
    (v) => (v === "" || v === undefined ? null : v),
    isoDate.nullable().optional(),
  ).optional(),
  planEndDate: z.preprocess(
    (v) => (v === "" || v === undefined ? null : v),
    isoDate.nullable().optional(),
  ).optional(),
  preferredBarberId: z.string().trim().nullable().optional(),
  birthDate: z.preprocess(
    (v) => (v === "" || v === undefined ? null : v),
    isoDate.nullable().optional(),
  ).optional(),
});

export const agendaClosureSchema = z.object({
  date: isoDate,
  startTime: hourMinute,
  endTime: hourMinute,
  reason: z.preprocess(
    (v) => (v === null || v === undefined ? "" : v),
    z.string().trim().max(500)
  ).transform((v) => (v === "" ? null : v)).default(null),
});

export type AgendaClosureInput = z.infer<typeof agendaClosureSchema>;

export const planRowSchema = z.object({
  id: z.string().min(1),
  barberId: z.string().nullable().optional(),
  name: z.string(),
  description: z.string(),
  price: money,
  cutsPerMonth: z.number().nullable(),
  benefits: z.array(z.string()),
  active: z.boolean(),
  customPrice: z.boolean().default(false),
  paymentLink: z.string().nullable().optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  createdAt: z.string(),
});

export const planSchema = z
  .object({
    barberId: z.string().nullable().optional(),
    name: z.string().trim().min(2, "Nome do plano é obrigatório").max(80).transform(sanitizeHtml),
    description: z.string().trim().min(3, "Descrição muito curta").max(300).transform(sanitizeHtml),
    price: z.preprocess(
      (v) => (v === "" || v === null || v === undefined ? 0 : Number(v)),
      money.min(0, "Mensalidade não pode ser negativa"),
    ),
    cutsPerMonth: z
      .number()
      .int("Use um número inteiro")
      .min(1, "Mínimo 1 corte")
      .max(60, "Máximo 60 cortes")
      .nullable(),
    benefits: z.array(z.string().trim().min(1)).max(12),
    active: z.boolean(),
    customPrice: z.boolean().default(false),
    paymentLink: z
      .preprocess((v) => {
        if (v === null || v === undefined || v === "") return null;
        if (typeof v === "string") {
          const trimmed = v.trim();
          if (!trimmed) return null;
          if (!/^https?:\/\//i.test(trimmed)) {
            return `https://${trimmed}`;
          }
          return trimmed;
        }
        return v;
      }, z.string().url("Link de pagamento inválido").nullable().optional())
      .optional(),
    startDate: z.preprocess(
      (v) => (v === "" || v === undefined ? null : v),
      isoDate.nullable().optional()
    ).default(null),
    endDate: z.preprocess(
      (v) => (v === "" || v === undefined ? null : v),
      isoDate.nullable().optional()
    ).default(null),
    line: z.enum(PLAN_LINE_IDS).optional(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return data.endDate >= data.startDate;
      }
      return true;
    },
    {
      message: "Data de término não pode ser anterior à data de início",
      path: ["endDate"],
    },
  );

export const serviceSchema = z.object({
  barberId: z.string().nullable().optional(),
  name: z.string().trim().min(2, "Nome do serviço é obrigatório").max(80),
  price: money.refine((v) => v > 0, "Preço deve ser maior que zero"),
  durationMin: z
    .number({ message: "Informe a duração" })
    .int("Use minutos inteiros")
    .min(15, "Mínimo 15 minutos")
    .max(480, "Máximo 8 horas")
    .refine((value) => value % 15 === 0, "Use múltiplos de 15 minutos"),
  active: z.boolean(),
});

export const publicBookingSchema = z.object({
  barberId: z.string().default("senna"),
  name: z.string().trim().min(2, "Nome precisa de ao menos 2 caracteres").max(120),
  phone: z
    .string()
    .trim()
    .min(8, "Informe um WhatsApp com DDD")
    .max(20)
    .refine(isValidBrWhatsApp, "Informe um WhatsApp com DDD (10 ou 11 dígitos)"),
  serviceId: z.string().min(1, "Escolha um serviço"),
  date: isoDate,
  time: hourMinute,
  notes: z.preprocess(
    (v) => (v === null || v === undefined ? "" : v),
    z.string().trim().max(300)
  ).transform((v) => (v === "" ? null : v)),
});

export const appointmentSchema = z.object({
  barberId: z.string().nullable().optional(),
  clientId: z.string().min(1, "Selecione um cliente"),
  serviceId: z.string().min(1, "Selecione um serviço"),
  date: isoDate,
  time: hourMinute,
  price: money,
  status: z.enum(APPOINTMENT_STATUSES),
  notes: z.preprocess(
    (v) => (v === null || v === undefined ? "" : v),
    z.string().trim().max(300)
  ).transform((v) => (v === "" ? null : v)),
});

export const productSchema = z
  .object({
    name: z.string().trim().min(2, "Nome do produto é obrigatório").max(120),
    costPrice: money,
    salePrice: money,
    stock: z.number().min(0, "Estoque não pode ser negativo"),
    minStock: z.number().min(0, "Estoque mínimo não pode ser negativo"),
    active: z.boolean(),
    category: z.enum(["produto", "bebida"]).default("bebida"),
  })
  .refine((p) => p.salePrice >= p.costPrice, {
    message: "Preço de venda não pode ser menor que o custo",
    path: ["salePrice"],
  });

export const saleSchema = z.object({
  productId: z.string().min(1, "Selecione um produto"),
  quantity: z
    .number()
    .min(0.01, "Quantidade mínima é 0,01")
    .max(999999, "Quantidade acima do limite permitido"),
  barberId: z.string().trim().min(1).nullable().optional(),
  paymentMethod: z.string().trim().optional(),
});

export const expenseSchema = z.object({
  description: z.string().trim().min(2, "Descreva a despesa").max(160),
  amount: money.refine((v) => v > 0, "Valor deve ser maior que zero"),
  kind: z.enum(["fixa", "variavel"]),
  category: z.string().trim().min(2, "Informe a categoria").max(60),
  date: isoDate,
  recurring: z.boolean().default(false),
  barberId: z.string().trim().min(1).max(60).nullish(),
});

export const loginSchema = z.object({
  email: z.string().trim().email("E-mail inválido").transform((value) => value.toLowerCase()),
  password: z.string().trim().min(8, "Senha muito curta. Use no mínimo 8 caracteres."),
});

/** Payload da rota /api/mercadopago/create-checkout (fronteira de API). */
export const checkoutSchema = z.object({
  planId: z.string().trim().min(1, "planId é obrigatório").max(120),
  customerEmail: z
    .string()
    .trim()
    .email("Informe um e-mail válido para o Mercado Pago")
    .max(160)
    .transform((value) => value.toLowerCase()),
  customerName: z.string().trim().min(2, "Informe seu nome completo").max(120).optional(),
  customerCpf: z
    .preprocess(
      (v) => (typeof v === "string" ? cleanCpf(v) : v),
      z.string().trim().refine(isValidCpf, "Informe um CPF válido"),
    )
    .optional(),
  customerPhone: z.string().trim().max(25).optional(),
  amount: z.number().positive().max(1_000_000).optional(),
  customCuts: z.number().int().min(0).optional(),
  customBeards: z.number().int().min(0).optional(),
  customEyebrows: z.number().int().min(0).optional(),
});

export const checkoutResponseSchema = z.object({
  url: z.string().url("URL de checkout inválida"),
});

/** Payload da rota /api/mercadopago/create-pix */
export const createPixPaymentSchema = z.object({
  planId: z.string().trim().min(1, "planId é obrigatório").max(120),
  customerName: z.string().trim().min(3, "Informe seu nome completo").max(120),
  customerEmail: z
    .string()
    .trim()
    .email("Informe um e-mail válido")
    .max(160)
    .transform((value) => value.toLowerCase()),
  customerCpf: z.preprocess(
    (v) => (typeof v === "string" ? cleanCpf(v) : v),
    z.string().trim().refine(isValidCpf, "Informe um CPF válido"),
  ),
  customerPhone: z.string().trim().max(20).optional(),
  amount: z.number().positive().max(1_000_000).optional(),
  customCuts: z.number().int().min(0).optional(),
  customBeards: z.number().int().min(0).optional(),
  customEyebrows: z.number().int().min(0).optional(),
});

export const pixPaymentResponseSchema = z.object({
  paymentId: z.string().min(1),
  status: z.string().min(1),
  qrCode: z.string().min(1),
  qrCodeBase64: z.string().min(1),
  ticketUrl: z.string().nullable().optional(),
  expirationDate: z.string().nullable().optional(),
  amount: z.number(),
  receiverInfo: z
    .object({
      name: z.string(),
      key: z.string(),
      bank: z.string().optional(),
    })
    .optional(),
});

export const paymentStatusResponseSchema = z.object({
  paymentId: z.string().min(1),
  status: z.string().min(1),
  statusDetail: z.string().nullable().optional(),
  approved: z.boolean(),
});

export const subscriptionPublicSchema = z.object({
  id: z.string().min(1),
  barberId: z.string().min(1),
  planId: z.string().min(1),
  customerEmail: z.string().nullable(),
  mpPayerId: z.string().nullable(),
  mpPreapprovalId: z.string().min(1),
  status: z.enum(["active", "trialing", "past_due", "canceled", "incomplete", "unpaid"]),
  rejectionCode: z.string().nullable(),
  amount: z.number(),
  nextPaymentDate: z.string().nullable(),
  chargedAmount: z.number(),
  chargedQuantity: z.number(),
  lastChargedDate: z.string().nullable(),
  customCuts: z.number().optional(),
  customBeards: z.number().optional(),
  customEyebrows: z.number().optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  cancelRequestedAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const subscriptionsResponseSchema = z.object({
  subscriptions: z.array(subscriptionPublicSchema),
});

export type ClientInput = z.infer<typeof clientSchema>;
export type PlanInput = z.infer<typeof planSchema>;
export type ServiceInput = z.infer<typeof serviceSchema>;
export type AppointmentInput = z.infer<typeof appointmentSchema>;
export type PublicBookingInput = z.infer<typeof publicBookingSchema>;
export type ProductInput = z.infer<typeof productSchema>;
export type SaleInput = z.infer<typeof saleSchema>;
export type ExpenseInput = z.infer<typeof expenseSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export const waThreadPublicSchema = z.object({
  id: z.string().uuid(),
  waIdMasked: z.string().min(4).max(32),
  profileName: z.string().nullable(),
  lastMessageAt: z.string().min(1),
  lastPreview: z.string(),
  unreadCount: z.number().int().min(0),
});

export const waMessagePublicSchema = z.object({
  id: z.string().uuid(),
  threadId: z.string().uuid(),
  direction: z.enum(["in", "out"]),
  type: z.string().min(1).max(40),
  body: z.string(),
  createdAt: z.string().min(1),
});

export const waThreadsResponseSchema = z.object({
  threads: z.array(waThreadPublicSchema),
});

export const waMessagesResponseSchema = z.object({
  messages: z.array(waMessagePublicSchema),
});

export const waStatusResponseSchema = z.object({
  configured: z.boolean(),
  hasToken: z.boolean(),
  hasPhoneNumberId: z.boolean(),
  hasVerifyToken: z.boolean(),
  hasAppSecret: z.boolean(),
  webhookUrl: z.string().min(1),
});

export const waSendSchema = z.object({
  threadId: z.string().uuid("Conversa inválida"),
  body: z.string().trim().min(1, "Digite uma mensagem").max(4096, "Mensagem longa demais"),
});

export const waMarkReadSchema = z.object({
  threadId: z.string().uuid("Conversa inválida"),
});

export const customerPortalLookupSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(8, "Informe um WhatsApp com DDD")
    .max(20)
    .refine(isValidBrWhatsApp, "Informe um WhatsApp com DDD (10 ou 11 dígitos)"),
  name: z
    .string()
    .trim()
    .min(2, "Informe seu nome completo")
    .max(120, "Nome muito longo")
    .optional()
    .or(z.literal("")),
  email: z
    .string()
    .trim()
    .email("Informe um e-mail válido")
    .max(160, "E-mail muito longo")
    .optional()
    .or(z.literal("")),
  preferredBarberId: z.string().trim().nullable().optional(),
});

export const customerPreferredBarberSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(8, "Informe um WhatsApp com DDD")
    .max(20)
    .refine(isValidBrWhatsApp, "Informe um WhatsApp com DDD (10 ou 11 dígitos)"),
  barberId: z.string().trim().min(1, "Selecione um barbeiro válido"),
});

export const customerCancelBookingSchema = z.object({
  appointmentId: z.string().min(1, "ID do agendamento é obrigatório"),
  phone: z
    .string()
    .trim()
    .min(8, "Informe o WhatsApp titular")
    .max(20)
    .refine(isValidBrWhatsApp, "Informe um WhatsApp com DDD (10 ou 11 dígitos)"),
});

export const customerCancelPlanSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(8, "Informe o WhatsApp titular")
    .max(20)
    .refine(isValidBrWhatsApp, "Informe um WhatsApp com DDD (10 ou 11 dígitos)"),
});

export const customerRescheduleBookingSchema = z.object({
  appointmentId: z.string().min(1, "ID do agendamento é obrigatório"),
  phone: z
    .string()
    .trim()
    .min(8, "Informe o WhatsApp titular")
    .max(20)
    .refine(isValidBrWhatsApp, "Informe um WhatsApp com DDD (10 ou 11 dígitos)"),
  serviceId: z.string().min(1, "Selecione o serviço"),
  date: isoDate,
  time: hourMinute,
  notes: z.string().trim().max(300, "Observações muito longas").optional().default(""),
});

export const backupMetadataSchema = z.object({
  version: z.number().int().min(1),
  exportedAt: z.string(),
  system: z.string().default("Studio Senna"),
  actor: z.string().default("Sistema"),
  counts: z.record(z.string(), z.number()).optional(),
});

export const backupAppointmentSchema = z.object({
  id: z.string(),
  clientId: z.string(),
  serviceId: z.string(),
  date: z.string(),
  time: z.string(),
  price: z.number(),
  listPrice: z.number().optional().default(0),
  priceKind: z.enum(["tabela", "desconto", "cortesia"]).optional().default("tabela"),
  status: z.enum(APPOINTMENT_STATUSES),
  notes: z.string().nullable().optional(),
  createdAt: z.string().optional(),
});

export const backupClientSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string(),
  address: z.string().optional().default(""),
  email: z.string().nullable().optional(),
  planId: z.string().nullable().optional(),
  defaultPrice: z.number().optional().default(0),
  notes: z.string().nullable().optional(),
  customCuts: z.number().optional(),
  customBeards: z.number().optional(),
  customEyebrows: z.number().optional(),
  planStartDate: z.string().nullable().optional(),
  planEndDate: z.string().nullable().optional(),
  createdAt: z.string().optional(),
});

export const backupServiceSchema = z.object({
  id: z.string(),
  name: z.string(),
  price: z.number(),
  durationMin: z.number(),
  active: z.boolean(),
});

export const backupPlanSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional().default(""),
  price: z.number(),
  cutsPerMonth: z.number().nullable().optional(),
  paymentLink: z.string().nullable().optional(),
  benefits: z.array(z.string()).optional().default([]),
  active: z.boolean().optional().default(true),
  customPrice: z.boolean().optional().default(false),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  createdAt: z.string().optional(),
});

export const backupProductSchema = z.object({
  id: z.string(),
  name: z.string(),
  costPrice: z.number(),
  salePrice: z.number(),
  stock: z.number(),
  minStock: z.number().optional().default(0),
  active: z.boolean().optional().default(true),
  createdAt: z.string().optional(),
});

export const backupSaleSchema = z.object({
  id: z.string(),
  productId: z.string(),
  quantity: z.number(),
  unitCost: z.number(),
  unitPrice: z.number(),
  soldAt: z.string(),
});

export const backupExpenseSchema = z.object({
  id: z.string(),
  description: z.string(),
  amount: z.number(),
  kind: z.enum(["fixa", "variavel"]),
  category: z.string().optional().default("Geral"),
  date: z.string(),
  recurring: z.boolean().optional().default(false),
  createdAt: z.string().optional(),
});

export const backupAuditSchema = z.object({
  id: z.string(),
  actor: z.string(),
  action: z.string(),
  entity: z.string(),
  entityId: z.string().nullable().optional(),
  details: z.string().optional().default(""),
  timestamp: z.string().optional(),
});

export const backupPayloadSchema = z.object({
  metadata: backupMetadataSchema,
  data: z.object({
    clients: z.array(backupClientSchema).default([]),
    plans: z.array(backupPlanSchema).default([]),
    services: z.array(backupServiceSchema).default([]),
    appointments: z.array(backupAppointmentSchema).default([]),
    products: z.array(backupProductSchema).default([]),
    sales: z.array(backupSaleSchema).default([]),
    expenses: z.array(backupExpenseSchema).default([]),
    audit: z.array(backupAuditSchema).default([]),
  }),
});

export const backupRestoreRequestSchema = z.object({
  mode: z.enum(["merge", "replace"]).default("merge"),
  payload: backupPayloadSchema,
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type CreatePixPaymentInput = z.infer<typeof createPixPaymentSchema>;
export type PixPaymentResponse = z.infer<typeof pixPaymentResponseSchema>;
export type PaymentStatusResponse = z.infer<typeof paymentStatusResponseSchema>;
export type WaThreadPublic = z.infer<typeof waThreadPublicSchema>;
export type WaMessagePublic = z.infer<typeof waMessagePublicSchema>;
export type WhatsAppSetupStatus = z.infer<typeof waStatusResponseSchema>;
export type WaSendInput = z.infer<typeof waSendSchema>;
export type CustomerPortalLookupInput = z.infer<typeof customerPortalLookupSchema>;
export type CustomerPreferredBarberInput = z.infer<typeof customerPreferredBarberSchema>;
export type CustomerCancelBookingInput = z.infer<typeof customerCancelBookingSchema>;
export type CustomerCancelPlanInput = z.infer<typeof customerCancelPlanSchema>;
export type CustomerRescheduleBookingInput = z.infer<typeof customerRescheduleBookingSchema>;
export type BackupPayload = z.infer<typeof backupPayloadSchema>;
export type BackupRestoreRequest = z.infer<typeof backupRestoreRequestSchema>;

/** Extrai a primeira mensagem de erro de um resultado Zod para exibir no formulário. */
export function firstZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Dados inválidos";
}


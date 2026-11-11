import { z } from "zod";

/**
 * Operação Pendente dentro do Action Card (Mutações de Domínio)
 */
export const pendingOperationSchema = z.object({
  module: z.enum(["inventory", "menu", "marketing", "finance", "agenda", "clients", "system"]),
  operation_type: z.enum(["CREATE", "UPDATE", "DELETE"]),
  payload: z.record(z.string(), z.unknown()),
});

/**
 * Card de Ação para Aprovação Humana (Human-in-the-Loop)
 */
export const actionCardSchema = z.object({
  title: z.string().min(1).max(200),
  benefits_and_risks: z.string().min(1).max(1000),
  pending_operation: pendingOperationSchema,
});

export const reapSummarySchema = z.object({
  r_reconhece: z.string(),
  e_explora: z.string(),
  a_analisa: z.string(),
  p_pergunta: z.string(),
});

/**
 * Resposta Canônica Obrigatória do Motor Cognitivo
 */
export const copilotResponseSchema = z
  .object({
    id: z.string().optional(),
    type: z
      .preprocess(
        (v) => (typeof v === "string" ? v.toLowerCase().trim() : "chat_response"),
        z.enum(["insight", "action_approval", "chat_response", "transbordo_humano"]).catch("chat_response"),
      ),
    message: z.string().min(1),
    urgency: z
      .preprocess(
        (v) => (typeof v === "string" ? v.toLowerCase().trim() : "medium"),
        z.enum(["low", "medium", "high"]).catch("medium"),
      ),
    action_card: actionCardSchema.nullable().optional().transform((v) => v ?? null),
    reap_summary: reapSummarySchema.nullable().optional(),
    is_human_handoff: z.boolean().optional(),
  })
  .transform((data) => {
    if (data.type === "action_approval" && data.action_card == null) {
      return { ...data, type: "chat_response" as const };
    }
    return data;
  });

/**
 * Decisão Executiva Direta do Agente Proativo
 */
export const executiveDecisionSchema = z.object({
  action_type: z.enum([
    "PURCHASE_ORDER",
    "PRICE_ADJUSTMENT",
    "ALERT",
    "PROMO_CAMPAIGN",
    "REENGAGE_CLIENTS",
    "EXPENSE_CREATE",
    "APPOINTMENT_CANCEL",
    "APPOINTMENT_CREATE",
    "CLIENT_UPDATE",
    "SERVICE_CREATE",
    "SERVICE_UPDATE",
  ]),
  target_entity_id: z.string().min(1),
  reasoning: z.string().min(1),
  suggested_params: z.record(z.string(), z.unknown()).default({}),
  urgency: z.enum(["High", "Medium", "Low"]),
  reap_step: z.enum(["R", "E", "A", "P"]).optional(),
});

export type PendingOperationDto = z.infer<typeof pendingOperationSchema>;
export type ActionCardDto = z.infer<typeof actionCardSchema>;
export type CopilotResponseDto = z.infer<typeof copilotResponseSchema>;
export type ExecutiveDecisionDto = z.infer<typeof executiveDecisionSchema>;
export type ReapSummaryDto = z.infer<typeof reapSummarySchema>;


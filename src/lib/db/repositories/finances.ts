import { admin, fail, writeAudit } from './core';
import type { PlanInput, ExpenseInput } from "@/lib/validation";
import type { Plan, Expense, ExpenseKind } from "@/lib/types";
import { isExpenseOwnedByBarber } from "@/lib/auth/state-scope";

export interface RawPlan {
  id: string;
  barber_id?: string | null;
  name: string;
  description: string | null;
  price: number | string;
  cuts_per_month: number | string | null;
  benefits: string[] | null;
  active: boolean;
  custom_price: boolean | null;
  payment_link?: string | null;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
}

export interface RawExpense {
  id: string;
  description: string;
  amount: number | string;
  kind: string;
  category: string;
  date: string;
  recurring: boolean;
  barber_id?: string | null;
  created_at: string;
}

export interface RawAudit {
  id: string;
  actor: string;
  action: string;
  entity: string;
  entity_id: string | null;
  details: string | null;
  created_at: string;
}

export interface PaymentFeeConfig {
  module: "shop" | "plan" | "appointment";
  method: "pix" | "debit" | "credit" | "cash";
  feePercentage: number;
}

export interface RawPaymentFeeConfig {
  module: string;
  method: string;
  fee_percentage: number | string;
}

export function mapPlan(p: RawPlan): Plan {
  return {
    id: p.id,
    barberId: p.barber_id ?? "senna",
    name: p.name,
    description: p.description ?? "",
    price: Number(p.price),
    cutsPerMonth: p.cuts_per_month != null ? Number(p.cuts_per_month) : null,
    benefits: Array.isArray(p.benefits) ? p.benefits : [],
    active: Boolean(p.active),
    customPrice: Boolean(p.custom_price),
    paymentLink: p.payment_link ?? null,
    startDate: p.start_date ?? null,
    endDate: p.end_date ?? null,
    createdAt: p.created_at,
  };
}

export function mapExpense(e: RawExpense) {
  return {
    id: e.id,
    description: e.description,
    amount: Number(e.amount),
    kind: e.kind as ExpenseKind,
    category: e.category,
    date: e.date,
    recurring: Boolean(e.recurring),
    barberId: e.barber_id ?? null,
    createdAt: e.created_at,
  };
}

const VALID_AUDIT_ENTITIES = new Set([
  "cliente", "plano", "agendamento", "produto", "venda",
  "despesa", "servico", "sessao", "agenda_closure", "settings",
]);

export function mapAudit(a: RawAudit) {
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

// ---------------------------------------------------------------------------
// Planos Base
// ---------------------------------------------------------------------------
export async function insertPlan(actor: string, input: PlanInput, id?: string): Promise<void> {
  const planId = id ?? (input as { id?: string }).id ?? `plan-${crypto.randomUUID()}`;
  const { error } = await admin().from("plans").insert({
    id: planId,
    barber_id: (input as { barberId?: string }).barberId ?? "senna",
    name: input.name,
    description: input.description,
    price: input.price,
    cuts_per_month: input.cutsPerMonth,
    benefits: input.benefits,
    active: input.active,
    custom_price: input.customPrice,
    payment_link: input.paymentLink ?? null,
    start_date: input.startDate,
    end_date: input.endDate,
  });
  if (error) fail(error, "Falha ao criar plano.");
  await writeAudit(actor, "criar", "plano", planId, `Plano "${input.name}" criado.`);
}

export async function patchPlan(actor: string, id: string, input: PlanInput): Promise<void> {
  const updatePayload: Record<string, unknown> = {
    name: input.name,
    description: input.description,
    price: input.price,
    cuts_per_month: input.cutsPerMonth,
    benefits: input.benefits,
    active: input.active,
    custom_price: input.customPrice,
    payment_link: input.paymentLink ?? null,
    start_date: input.startDate,
    end_date: input.endDate,
  };
  if ((input as { barberId?: string }).barberId) {
    updatePayload.barber_id = (input as { barberId?: string }).barberId;
  }
  const { error } = await admin().from("plans").update(updatePayload).eq("id", id);
  if (error) fail(error, "Falha ao editar plano.");
  await writeAudit(actor, "editar", "plano", id, `Plano "${input.name}" atualizado.`);
}

export async function removePlan(actor: string, id: string): Promise<void> {
  const { error } = await admin().from("plans").delete().eq("id", id);
  if (error) fail(error, "Falha ao remover plano.");
  await writeAudit(actor, "excluir", "plano", id, "Plano removido.");
}

export async function listActivePlans(barberId?: string): Promise<Plan[]> {
  let query = admin().from("plans").select("*").eq("active", true);
  if (barberId) {
    query = query.eq("barber_id", barberId);
  }
  const { data, error } = await query.order("price", { ascending: true });
  if (error || !data) return [];
  return (data as RawPlan[]).map(mapPlan);
}

export async function findActivePlan(planId: string): Promise<Plan | null> {
  const { data } = await admin().from("plans").select("*").eq("id", planId).eq("active", true).maybeSingle();
  if (!data) return null;
  return mapPlan(data as RawPlan);
}

export async function findPlan(id: string): Promise<Plan | null> {
  const { data } = await admin().from("plans").select("*").eq("id", id).maybeSingle();
  if (!data) return null;
  return mapPlan(data as RawPlan);
}

export async function canBarberAccessPlan(planId: string, barberId: string): Promise<boolean> {
  const plan = await findPlan(planId);
  if (!plan) return false;
  return (plan.barberId ?? "senna") === barberId;
}


// ---------------------------------------------------------------------------
// Despesas
// ---------------------------------------------------------------------------
export async function insertExpense(actor: string, input: ExpenseInput): Promise<void> {
  const row: Record<string, unknown> = {
    description: input.description,
    amount: input.amount,
    kind: input.kind,
    category: input.category,
    date: input.date,
    recurring: input.recurring,
  };
  if (typeof input.barberId === "string") row.barber_id = input.barberId;
  const { error } = await admin().from("expenses").insert(row);
  if (error) fail(error, "Falha ao registrar despesa.");
  await writeAudit(actor, "criar", "despesa", null, `Despesa "${input.description}" registrada (R$ ${input.amount.toFixed(2)}).`);
}

export async function patchExpense(actor: string, id: string, input: ExpenseInput): Promise<void> {
  const updatePayload: Record<string, unknown> = {
    description: input.description,
    amount: input.amount,
    kind: input.kind,
    category: input.category,
    date: input.date,
    recurring: input.recurring,
  };
  if (typeof input.barberId === "string") updatePayload.barber_id = input.barberId;
  const { error } = await admin().from("expenses").update(updatePayload).eq("id", id);
  if (error) fail(error, "Falha ao atualizar despesa.");
  await writeAudit(actor, "editar", "despesa", id, `Despesa "${input.description}" atualizada.`);
}

export async function findExpense(id: string): Promise<Expense | null> {
  const { data } = await admin().from("expenses").select("*").eq("id", id).maybeSingle();
  if (!data) return null;
  return mapExpense(data as RawExpense);
}

export async function canBarberAccessExpense(expenseId: string, barberId: string): Promise<boolean> {
  const expense = await findExpense(expenseId);
  if (!expense) return false;
  return isExpenseOwnedByBarber(expense, barberId);
}

export async function removeExpense(actor: string, id: string): Promise<void> {
  const { error } = await admin().from("expenses").delete().eq("id", id);
  if (error) fail(error, "Falha ao remover despesa.");
  await writeAudit(actor, "excluir", "despesa", id, "Despesa removida.");
}

// ---------------------------------------------------------------------------
// Configurações de Taxa de Cartão
// ---------------------------------------------------------------------------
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

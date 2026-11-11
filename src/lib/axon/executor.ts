import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { findLocalInsightById, updateLocalInsight } from "@/lib/db/localInsightsStore";
import { buildBarberFacts } from "@/lib/axon/factsAdapter";
import { captureMetricsAtApproval } from "@/lib/axon/roiEngine";
import { enforceFinancialGuardrails } from "@/lib/axon/guardrails";
import { uid } from "@/lib/utils";
import type { ActionType, InsightRecord } from "@/lib/axon/types";

export interface DecisionResult {
  readonly ok: boolean;
  readonly message: string;
  readonly record?: InsightRecord;
}

/**
 * EXECUTOR HITL — Aplica a mutação no banco de domínio após autorização humana.
 */
export async function executeInsightDecision(
  insightId: string,
  decision: "approved" | "rejected",
  decisionBy: string,
): Promise<DecisionResult> {
  const admin = getSupabaseAdmin();
  const now = Date.now();

  if (!admin) {
    const localInsight = findLocalInsightById(insightId);
    if (!localInsight) {
      return { ok: false, message: "Insight de decisão não encontrado." };
    }
    if (localInsight.status !== "pending" && localInsight.status !== "informational") {
      return {
        ok: false,
        message: `Este cartão já foi processado anteriormente com status: ${localInsight.status}.`,
      };
    }

    if (decision === "rejected") {
      const updated = updateLocalInsight(insightId, {
        status: "rejected",
        decision_by: decisionBy,
        decision_at: now,
      });
      return {
        ok: true,
        message: "Decisão recusada com sucesso. O Axon aprendeu com a recusa.",
        record: updated ?? undefined,
      };
    }

    const payload = localInsight.action_card_json?.pending_operation?.payload ?? {};
    const actionType = (localInsight.action_type || payload.action_type) as ActionType;
    try {
      enforceFinancialGuardrails(actionType, payload);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      return { ok: false, message: `Ação bloqueada pelo Guardrail Financeiro: ${errMsg}` };
    }

    const facts = await buildBarberFacts(localInsight.tenant_id);
    const metricsAtApproval = captureMetricsAtApproval(facts.kpis);
    const updated = updateLocalInsight(insightId, {
      status: "approved",
      decision_by: decisionBy,
      decision_at: now,
      executed_at: now,
      execution_result_json: { executed: true, actionType },
      metrics_at_approval_json: metricsAtApproval,
    });

    return {
      ok: true,
      message:
        "Ação aprovada e executada com sucesso! O ecossistema da barbearia já registrou a alteração.",
      record: updated ?? undefined,
    };
  }

  // 1. Busca o insight pendente no Supabase
  const { data: insight, error: fetchErr } = await admin
    .from("ai_insights_history")
    .select("*")
    .eq("id", insightId)
    .single();

  if (fetchErr || !insight) {
    return { ok: false, message: "Insight de decisão não encontrado." };
  }

  if (insight.status !== "pending") {
    return {
      ok: false,
      message: `Este cartão já foi processado anteriormente com status: ${insight.status}.`,
    };
  }

  // 2. Se foi rejeitado pelo gestor
  if (decision === "rejected") {
    await admin
      .from("ai_insights_history")
      .update({
        status: "rejected",
        decision_by: decisionBy,
        decision_at: now,
        updated_at: now,
      })
      .eq("id", insightId);

    return { ok: true, message: "Decisão recusada com sucesso. O Axon aprendeu com a recusa." };
  }

  // 3. Se foi aprovado, valida Guardrails e executa a mutação
  const actionCard = insight.action_card_json;
  const payload = actionCard?.pending_operation?.payload ?? {};
  const actionType = (insight.action_type || payload.action_type) as ActionType;

  try {
    enforceFinancialGuardrails(actionType, payload);
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return { ok: false, message: `Ação bloqueada pelo Guardrail Financeiro: ${errMsg}` };
  }

  // Captura métricas operacionais para auditoria de ROI
  const facts = await buildBarberFacts(insight.tenant_id);
  const metricsAtApproval = captureMetricsAtApproval(facts.kpis);

  let executionResult: Record<string, unknown> = { executed: true };

  // Executa mutação conforme o tipo
  if (actionType === "PURCHASE_ORDER") {
    const estimatedCost = Number(payload.estimated_total ?? payload.estimatedCost ?? 0);
    const prodName = String(payload.productName ?? payload.target_entity_id ?? "Insumo");
    const qty = Number(payload.qty ?? payload.quantity ?? 1);

    if (estimatedCost > 0) {
      const todayStr = new Date().toISOString().slice(0, 10);
      await admin.from("expenses").insert({
        description: `[Axon IA] Compra reposição ${qty}x ${prodName}`,
        amount: estimatedCost,
        kind: "variavel",
        category: "Estoque",
        date: todayStr,
        recurring: false,
      });
      executionResult = {
        action: "expense_created",
        description: `Despesa de R$ ${estimatedCost.toFixed(2)} lançada para compra de ${prodName}`,
      };
    }
  } else if (actionType === "EXPENSE_CREATE") {
    const amount = Number(payload.amount);
    const desc = String(payload.description ?? "Despesa lançada pelo Sócio Digital Axon");
    const kind = payload.kind === "fixa" ? "fixa" : "variavel";
    const category = String(payload.category ?? "Geral");
    const date = String(payload.date ?? new Date().toISOString().slice(0, 10));
    const recurring = Boolean(payload.recurring);

    const { data: expData, error: expErr } = await admin.from("expenses").insert({
      description: `[Axon IA] ${desc}`,
      amount,
      kind,
      category,
      date,
      recurring,
    }).select("id").single();

    if (expErr) {
      return { ok: false, message: `Falha ao registrar despesa no banco: ${expErr.message}` };
    }

    executionResult = {
      action: "expense_created",
      expenseId: expData?.id,
      amount,
      category,
    };
  } else if (actionType === "PRICE_ADJUSTMENT") {
    const newPrice = Number(payload.new_price ?? payload.salePrice);
    const entityId = String(payload.target_entity_id ?? payload.productId ?? payload.serviceId);

    if (newPrice > 0 && entityId) {
      await admin.from("services").update({ price: newPrice }).eq("id", entityId);
      await admin.from("products").update({ sale_price: newPrice }).eq("id", entityId);
      executionResult = { action: "price_updated", newPrice, entityId };
    }
  } else if (actionType === "SERVICE_CREATE" || actionType === "SERVICE_UPDATE") {
    const serviceId = String(payload.serviceId ?? payload.id ?? payload.target_entity_id ?? `srv_${uid()}`);
    const name = String(payload.name ?? "Combo Especial Barbearia");
    const price = Number(payload.price ?? payload.new_price ?? 50);
    const durationMin = Number(payload.durationMin ?? payload.duration_min ?? 45);

    const { error: srvErr } = await admin.from("services").upsert({
      id: serviceId,
      name,
      price,
      duration_min: durationMin,
      active: true,
    });

    if (srvErr) {
      return { ok: false, message: `Falha ao salvar serviço/combo: ${srvErr.message}` };
    }

    executionResult = { action: "service_saved", serviceId, name, price, durationMin };
  } else if (actionType === "APPOINTMENT_CANCEL") {
    const appointmentId = String(payload.appointmentId ?? payload.target_entity_id);
    const { error: cancelErr } = await admin
      .from("appointments")
      .update({ status: "cancelado" })
      .eq("id", appointmentId);

    if (cancelErr) {
      return { ok: false, message: `Falha ao cancelar agendamento: ${cancelErr.message}` };
    }

    executionResult = { action: "appointment_canceled", appointmentId };
  } else if (actionType === "APPOINTMENT_CREATE") {
    const clientId = String(payload.clientId ?? payload.client_id);
    const serviceId = String(payload.serviceId ?? payload.service_id);
    const date = String(payload.date);
    const time = String(payload.time);
    const price = Number(payload.price ?? 45);

    const { data: newApp, error: appErr } = await admin.from("appointments").insert({
      client_id: clientId,
      service_id: serviceId,
      date,
      time,
      price,
      list_price: price,
      price_kind: "tabela",
      status: "agendado",
      notes: "[Axon IA] Encaixe agendado via aprovação do Sócio-Gestor",
    }).select("id").single();

    if (appErr) {
      return { ok: false, message: `Falha ao criar agendamento: ${appErr.message}` };
    }

    executionResult = { action: "appointment_created", appointmentId: newApp?.id, date, time };
  } else if (actionType === "CLIENT_UPDATE") {
    const clientId = String(payload.clientId ?? payload.target_entity_id);
    const updateData: Record<string, unknown> = {};
    if (payload.defaultPrice !== undefined) updateData.default_price = Number(payload.defaultPrice);
    if (payload.notes !== undefined) updateData.notes = String(payload.notes);
    if (payload.phone !== undefined) updateData.phone = String(payload.phone);
    if (payload.name !== undefined) updateData.name = String(payload.name);

    const { error: clientErr } = await admin.from("clients").update(updateData).eq("id", clientId);
    if (clientErr) {
      return { ok: false, message: `Falha ao atualizar cliente: ${clientErr.message}` };
    }

    executionResult = { action: "client_updated", clientId, fields: Object.keys(updateData) };
  } else if (actionType === "REENGAGE_CLIENTS") {
    executionResult = {
      action: "reengage_dispatched",
      clientPhone: payload.phone,
      clientName: payload.clientName ?? payload.client_name,
      status: "ready_for_whatsapp",
    };
  } else if (actionType === "PROMO_CAMPAIGN") {
    executionResult = {
      action: "campaign_registered",
      discount: payload.discount_pct,
      targetDays: payload.targetDays,
      status: "campaign_active",
    };
  }

  // Grava auditoria geral no sistema
  await admin.from("audit_log").insert({
    actor: `Axon IA (${decisionBy})`,
    action: "criar",
    entity: "sessao",
    entity_id: insightId,
    details: `Aprovada ação ${actionType}: ${actionCard?.title ?? insight.message}`,
  });

  // Atualiza insight para executed
  await admin
    .from("ai_insights_history")
    .update({
      status: "approved",
      decision_by: decisionBy,
      decision_at: now,
      executed_at: now,
      execution_result_json: executionResult,
      metrics_at_approval_json: metricsAtApproval,
      updated_at: now,
    })
    .eq("id", insightId);

  return {
    ok: true,
    message: "Ação aprovada e executada com sucesso! O ecossistema da barbearia já registrou a alteração no banco.",
  };
}

import "server-only";
import type {
  BarberFactsSnapshot,
  CopilotResponse,
  ExecutiveDecision,
} from "@/lib/axon/types";

/**
 * Remove blocos de markdown ```json ... ``` ou ``` ... ``` da resposta do LLM.
 */
export function sanitizeJsonResponse(rawText: string): string {
  let cleaned = rawText.trim();
  if (cleaned.startsWith("```json")) {
    cleaned = cleaned.replace(/^```json\s*/, "").replace(/\s*```$/, "");
  } else if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```\s*/, "").replace(/\s*```$/, "");
  }
  return cleaned.trim();
}

/**
 * Chamada HTTP com timeout e tratamento defensivo para DeepSeek ou OpenAI-compatible.
 */
export async function callLlmApi(
  systemPrompt: string,
  userPrompt: string,
  temperature = 0.2,
  modelId?: string,
  history?: Array<{ role: "user" | "assistant"; content: string }>,
): Promise<string> {
  const apiKey = process.env.DEEPSEEK_API_KEY || process.env.OPENAI_API_KEY;
  const baseUrl = process.env.DEEPSEEK_BASE_URL || (process.env.OPENAI_API_KEY ? "https://api.openai.com/v1" : "https://api.deepseek.com");
  
  let model = process.env.DEEPSEEK_MODEL || (baseUrl.includes("openai") ? "gpt-4o-mini" : "deepseek-chat");
  const modelIdLower = modelId?.toLowerCase() || "";
  if (modelIdLower.includes("high")) {
    model = process.env.DEEPSEEK_MODEL_PRO || (baseUrl.includes("openai") ? "gpt-4o" : "deepseek-reasoner");
  } else if (modelIdLower.includes("low")) {
    model = process.env.DEEPSEEK_MODEL || (baseUrl.includes("openai") ? "gpt-4o-mini" : "deepseek-chat");
    temperature = 0.1;
  }

  const timeoutMs = Number(process.env.DEEPSEEK_TIMEOUT_MS || 45000);

  if (!apiKey || apiKey.trim() === "" || apiKey === "sua_chave_api_aqui") {
    throw new Error("DEEPSEEK_API_KEY_MISSING");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const formattedMessages: Array<{ role: string; content: string }> = [
    { role: "system", content: systemPrompt },
  ];

  if (history && history.length > 0) {
    // Adiciona histórico recente das últimas 8 mensagens para manter o foco e contexto
    const recentHistory = history.slice(-8);
    for (const msg of recentHistory) {
      formattedMessages.push({
        role: msg.role === "assistant" ? "assistant" : "user",
        content: msg.content,
      });
    }
  }

  formattedMessages.push({ role: "user", content: userPrompt });

  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: formattedMessages,
        temperature,
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`LLM API Error (${response.status}): ${errText}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("LLM retornou resposta vazia.");
    }

    return content;
  } finally {
    clearTimeout(timeoutId);
  }
}

import { orchestrateReapCycle } from "@/lib/axon/agents/reapOrchestrator";

/**
 * Fallback Cognitivo Heurístico Multi-Agentes de Alta Fidelidade (GRX Autonomous Heuristics)
 * Utilizado quando a chave DeepSeek ainda não foi configurada ou houver falha de rede externa.
 * Garante que o Sócio-Gestor Digital Axon IA responda com 100% de conformidade ao método R.E.A.P.
 */
export function generateHeuristicOracleResponse(
  userPrompt: string,
  facts: BarberFactsSnapshot,
  history?: Array<{ role: "user" | "assistant"; content: string }>,
): CopilotResponse {
  return orchestrateReapCycle(userPrompt, facts, history);
}

/**
 * Fallback Heurístico para o Agente Executivo Proativo.
 * Seleciona a anomalia mais crítica da barbearia e gera uma decisão executiva pronta.
 */
export function generateHeuristicExecutiveDecision(
  facts: BarberFactsSnapshot,
): ExecutiveDecision {
  // 1. Prioridade Máxima: Ruptura de Estoque
  if (facts.stock.stockAlerts.length > 0) {
    const alert = facts.stock.stockAlerts[0];
    return {
      action_type: "PURCHASE_ORDER",
      target_entity_id: alert.id,
      reasoning: `Estoque de "${alert.name}" está em ${alert.stock} un (abaixo do piso de segurança de ${alert.minStock} un). Risco iminente de perda de vendas no balcão de atendimento.`,
      suggested_params: {
        productName: alert.name,
        qty: alert.suggestedReorderQty,
        quantity: alert.suggestedReorderQty,
        costPrice: alert.costPrice,
        threshold: alert.minStock,
        estimatedCost: alert.suggestedReorderQty * alert.costPrice,
        estimated_total: alert.suggestedReorderQty * alert.costPrice,
      },
      urgency: "High",
      reap_step: "A",
    };
  }

  // 2. Prioridade 2: Clientes fiéis com risco de Churn (> 35 dias)
  if (facts.clients_intelligence.churnRisk.length > 0) {
    const client = facts.clients_intelligence.churnRisk[0];
    return {
      action_type: "REENGAGE_CLIENTS",
      target_entity_id: client.id,
      reasoning: `Cliente recorrente ${client.name} (${client.totalCuts} cortes no histórico, LTV R$ ${client.estimatedLtv.toFixed(2)}) está sem comparecer há ${client.daysSinceLastCut} dias. Ação recomendada para blindar o LTV.`,
      suggested_params: {
        client_name: client.name,
        clientName: client.name,
        phone: client.phone,
        days_inactive: client.daysSinceLastCut,
        daysSinceLastCut: client.daysSinceLastCut,
      },
      urgency: "Medium",
      reap_step: "A",
    };
  }

  // 3. Prioridade 3: Ocupação de Terça e Quarta
  return {
    action_type: "PROMO_CAMPAIGN",
    target_entity_id: "agenda_tuesday_wednesday",
    reasoning: "Taxa de ocupação de terças e quartas-feiras abaixo de 40%. Campanha de incentivo tático para elevar o faturamento semanal sem canibalizar o sábado.",
    suggested_params: {
      discount_pct: 15,
      target_days: ["terça", "quarta"],
      targetDays: ["terça", "quarta"],
    },
    urgency: "Low",
    reap_step: "P",
  };
}


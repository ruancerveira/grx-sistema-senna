import "server-only";
import type {
  BarberFactsSnapshot,
  CopilotResponse,
  ExecutiveDecision,
} from "@/lib/axon/types";
import { orchestrateReapCycle } from "@/lib/axon/agents/reapOrchestrator";

export type LlmProviderKind = "deepseek" | "litellm" | "openai" | "gemini";

export interface LlmChatMessage {
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
}

export interface LlmResolvedConfig {
  readonly provider: LlmProviderKind;
  readonly apiKey: string;
  readonly baseUrl: string;
  readonly model: string;
  readonly timeoutMs: number;
}

interface OpenAiCompatibleChoice {
  readonly message?: {
    readonly content?: string | null;
  };
}

interface OpenAiCompatibleResponse {
  readonly choices?: readonly OpenAiCompatibleChoice[];
}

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
 * Resolve o provedor modular de LLM (DeepSeek nativo via `dpseek_API_KEY` / `DEEPSEEK_API_KEY`
 * ou proxy unificado `LiteLLM` para alternar entre DeepSeek, Gemini e OpenAI sem alterar rotas).
 */
export function resolveLlmConfig(modelId?: string): LlmResolvedConfig {
  const rawProvider = (process.env.AXON_LLM_PROVIDER || "deepseek").toLowerCase();
  const provider: LlmProviderKind =
    rawProvider === "litellm" || rawProvider === "openai" || rawProvider === "gemini"
      ? rawProvider
      : "deepseek";

  const isHighTier = Boolean(modelId?.toLowerCase().includes("high"));
  const timeoutMs = Number(process.env.LLM_TIMEOUT_MS || process.env.DEEPSEEK_TIMEOUT_MS || 45000);

  if (provider === "litellm") {
    const apiKey =
      process.env.LITELLM_API_KEY ||
      process.env.dpseek_API_KEY ||
      process.env.DEEPSEEK_API_KEY ||
      "litellm-local";
    const baseUrl = process.env.LITELLM_BASE_URL || "http://127.0.0.1:4000/v1";
    const model = isHighTier
      ? process.env.LITELLM_MODEL_PRO || "deepseek/deepseek-reasoner"
      : process.env.LITELLM_MODEL || "deepseek/deepseek-chat";
    return { provider, apiKey, baseUrl, model, timeoutMs };
  }

  if (provider === "openai") {
    const apiKey = process.env.OPENAI_API_KEY || "";
    const baseUrl = "https://api.openai.com/v1";
    const model = isHighTier ? "gpt-4o" : "gpt-4o-mini";
    return { provider, apiKey, baseUrl, model, timeoutMs };
  }

  if (provider === "gemini") {
    const apiKey = process.env.GEMINI_API_KEY || "";
    const baseUrl = "https://generativelanguage.googleapis.com/v1beta/openai";
    const model = isHighTier ? "gemini-2.5-pro" : "gemini-2.5-flash";
    return { provider, apiKey, baseUrl, model, timeoutMs };
  }

  // Default: DeepSeek (`dpseek_API_KEY` ou `DEEPSEEK_API_KEY`)
  const rawDpseek = process.env.dpseek_API_KEY;
  const rawDeepseek = process.env.DEEPSEEK_API_KEY;
  const validKey = [rawDeepseek, rawDpseek, process.env.OPENAI_API_KEY].find(
    (k) => k && k.trim() !== "" && k !== "sua_chave_dpseek_aqui" && k !== "sua_chave_api_aqui",
  );
  const apiKey = validKey || "";
  const baseUrl = process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com";
  const model = isHighTier
    ? process.env.DEEPSEEK_MODEL_PRO || "deepseek-chat"
    : process.env.DEEPSEEK_MODEL || "deepseek-chat";

  return { provider: "deepseek", apiKey, baseUrl, model, timeoutMs };
}

/**
 * Chamada HTTP com timeout e tratamento defensivo compatível com DeepSeek, LiteLLM, OpenAI e Gemini.
 */
export async function callLlmApi(
  systemPrompt: string,
  userPrompt: string,
  temperature = 0.2,
  modelId?: string,
  history?: Array<{ role: "user" | "assistant"; content: string }>,
): Promise<string> {
  const config = resolveLlmConfig(modelId);
  const effectiveTemp = modelId?.toLowerCase().includes("low") ? 0.1 : temperature;

  if (
    !config.apiKey ||
    config.apiKey.trim() === "" ||
    config.apiKey === "sua_chave_api_aqui" ||
    config.apiKey === "sua_chave_dpseek_aqui"
  ) {
    throw new Error("DPSEEK_API_KEY_MISSING");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), config.timeoutMs);

  const enrichedSystemPrompt = `Você é a AXON.
[CONTEXTO DO SISTEMA]
Data e Hora Atual: ${new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}

${systemPrompt}`;

  const formattedMessages: LlmChatMessage[] = [
    { role: "system", content: enrichedSystemPrompt },
  ];

  if (history && history.length > 0) {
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
    const endpoint = `${config.baseUrl.replace(/\/+$/, "")}/chat/completions`;
    const isReasoner = config.model.includes("reasoner");
    const requestPayload: Record<string, unknown> = {
      model: config.model,
      messages: formattedMessages,
    };
    if (!isReasoner) {
      requestPayload.temperature = effectiveTemp;
      requestPayload.response_format = { type: "json_object" };
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(requestPayload),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`LLM API Error [${config.provider}/${config.model}] (${response.status}): ${errText}`);
    }

    const data = (await response.json()) as OpenAiCompatibleResponse;
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("LLM retornou resposta vazia.");
    }

    return content;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Fallback Cognitivo Heurístico Multi-Agentes de Alta Fidelidade (GRX Autonomous Heuristics)
 * Utilizado quando a chave `dpseek_API_KEY` ainda não foi configurada ou houver falha de rede externa.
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

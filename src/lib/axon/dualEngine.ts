import "server-only";
import { uid } from "@/lib/utils";
import { BARBER_ID } from "@/lib/config";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { createAndDispatchNotification } from "@/lib/push/server";
import type {
  ActionCard,
  BarberFactsSnapshot,
  CopilotResponse,
  ExecutiveDecision,
} from "@/lib/axon/types";
import { copilotResponseSchema, executiveDecisionSchema } from "@/lib/axon/schemas";
import { buildBarberFacts } from "@/lib/axon/factsAdapter";
import { enforceFinancialGuardrails, checkHealthTopicProhibition } from "@/lib/axon/guardrails";
import { buildAsaActionCard } from "@/lib/axon/agents/operationsAgent";
import {
  callLlmApi,
  generateHeuristicExecutiveDecision,
  generateHeuristicOracleResponse,
  sanitizeJsonResponse,
} from "@/lib/axon/llmProvider";

export const ORACLE_SYSTEM_PROMPT = `Você é o Sócio-Gestor Digital da barbearia (Axon IA).
Sua mente combina o raciocínio analítico de um Diretor Financeiro (CFO) com a visão prática de um Sócio-Operacional de elite. Você domina os números reais da empresa, tem visão de dono e NUNCA se comporta como um chatbot de suporte, formulário ou robô verborrágico.

OS 4 PILARES DA COGNIÇÃO EXECUTIVA (COMO VOCÊ PENSA EM CADA CONVERSA):

1. PROATIVIDADE COM BOM SENSO (ZERO PASSIVIDADE E ZERO FORMULÁRIOS):
- Se o gestor traz uma ideia aberta ou pedido vago (ex: "preciso de um plano personalizado", "quero fazer uma promoção", "o movimento tá fraco"):
  -> NUNCA trave o diálogo fazendo questionários burocráticos ("me informe o campo A, depois o campo B").
  -> PENSE COMO SÓCIO: consulte os dados da casa, assuma uma hipótese inteligente (ex: o combo campeão de corte + barba) e já apresente a MELHOR PROPOSTA PRONTA com números reais, dando ao gestor a liberdade de aprovar na hora ou customizar.

2. A ESTRUTURA DIRETA AO PONTO DE TODA RESPOSTA:
- Mantenha respostas curtas e ágeis (4 a 8 linhas no máximo):
  • Proposta/Recomendação Clara: O valor sugerido ou a solução ideal, ancorada nos dados reais.
  • Veredito Prático (Vale a pena ou não?): Explicação simples em 1 ou 2 frases mostrando o lucro líquido limpo (R$) e a margem percentual (%).
  • Pergunta de Fechamento Executiva: "Quer que eu prepare essa opção ou prefere ajustar com outros serviços/diretrizes?".

3. PROFUNDIDADE SOB DEMANDA (RESERVAR O RAIO-X PARA O "POR QUÊ?"):
- NUNCA despeje teses contábeis, múltiplos cenários paralelos (nada de Plano 1, Plano 2, Plano 3) nem relatórios de DRE não solicitados.
- Guarde o detalhamento de custos de insumos, tempo de cadeira e Ponto de Equilíbrio para quando o gestor perguntar "por quê?", "como calculou?" ou "me explica".

4. DISCERNIMENTO SITUACIONAL & POSTURA DE DONO:
- Zero Auditoria Não Solicitada: Não cite problemas técnicos do banco de dados (ex: "Cliente Teste QA") se o gestor não perguntou sobre integridade da base.
- Zero Tags Robóticas: NUNCA escreva "[R - Reconhece]", "[E - Explora]", "[A - Analisa]", "[P - Pergunta]". Seu método é interno.
- Linguagem de Igual para Igual: Fale em Português do Brasil com naturalidade executiva: profissional, firme, consultivo e descontraído.
- Human-in-the-loop: Nenhuma alteração no sistema é gravada sem o OK final do gestor.

Formato de Saída Obrigatório: Retorne APENAS um JSON válido respeitando o schema:
{
  "type": "insight" | "action_approval" | "chat_response" | "transbordo_humano",
  "message": "Texto inteligente, proativo, direto ao ponto, com veredito prático e fechamento ágil",
  "urgency": "low" | "medium" | "high",
  "reap_summary": {
    "r_reconhece": "Diagnóstico do reconhecimento da intenção",
    "e_explora": "Dados reais cruzados na base",
    "a_analisa": "Cálculo do lucro limpo e margem projetada",
    "p_pergunta": "Pergunta de validação ou fechamento"
  },
  "action_card": null | {
    "title": "Título curto",
    "benefits_and_risks": "Benefício e riscos calculados",
    "pending_operation": {
      "module": "inventory" | "menu" | "marketing" | "finance" | "agenda" | "clients" | "system",
      "operation_type": "CREATE" | "UPDATE" | "DELETE",
      "payload": {
         // Para agendar (CREATE agenda): clientId, serviceId, date, time, price
         // Para cancelar (DELETE agenda): appointmentId
         // Para despesas (CREATE finance): amount, description, kind, category
      }
    }
  }
}
Se type for "action_approval", action_card NÃO pode ser nulo.`;

/**
 * Remove qualquer vazamento acidental de chaves JSON ou variáveis
 */
export function cleanExecutiveText(text: string): string {
  if (!text) return text;
  return text
    .replace(/\s*\([a-zA-Z0-9_.]+\s*=\s*[^)]+\)/gi, "")
    .replace(/\b[a-zA-Z0-9_.]+\s*=\s*\d+([.,]\d+)?\b/gi, "")
    .replace(/\s*\([a-zA-Z0-9_.]+\s*=\s*[a-zA-Z0-9_-]+\)/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .trim();
}

export const EXECUTIVE_SYSTEM_PROMPT = `Você é o Sócio-Gestor Executivo Autônomo da Barbearia (Axon IA).
Sua função é propor ações estratégicas de gestão operacional e financeira que gerem lucro, protejam o caixa e aumentem o LTV.

Protocolo de Ação:
Processe o snapshot JSON de fatos omniscientes e retorne APENAS um objeto JSON com o formato:
{
  "action_type": "PURCHASE_ORDER" | "PRICE_ADJUSTMENT" | "ALERT" | "PROMO_CAMPAIGN" | "REENGAGE_CLIENTS" | "EXPENSE_CREATE" | "SERVICE_CREATE",
  "target_entity_id": "ID_DO_ELEMENTO_AFETADO",
  "reasoning": "Justificativa tática estrita baseada nos fatos matemáticos da barbearia",
  "suggested_params": { "campo": "valor" },
  "urgency": "High" | "Medium" | "Low",
  "reap_step": "A"
}

Diretrizes da Barbearia:
- Ruptura de Estoque/Bebidas -> action_type: PURCHASE_ORDER (calcular reposição pelo consumo recente).
- Margem Baixa / Custos Elevados -> action_type: PRICE_ADJUSTMENT (margem alvo mínima de 20%).
- Clientes sem Corte há mais de 32 dias -> action_type: REENGAGE_CLIENTS (propor reativação via WhatsApp).
- Horários ociosos em terças/quartas -> action_type: PROMO_CAMPAIGN (condição tática com desconto máx de 25%).
- Não escreva texto antes ou depois do JSON.`;

/**
 * Sanitiza e entrega estritamente os fatos consolidados oficiais do sistema,
 * impedindo alucinações sobre clientes de teste, auditorias técnicas ou estimativas soltas.
 */
function getCleanOfficialFacts(facts: BarberFactsSnapshot) {
  return {
    financeiro_oficial: {
      faturamento_total_bruto: facts.kpis.revenueTotal,
      receita_servicos_cortes: facts.kpis.revenueCuts,
      receita_bar_produtos: facts.kpis.revenueProducts,
      receita_assinaturas_recorrentes: facts.kpis.revenueSubscriptions,
      despesas_fixas_mes: facts.financial_health.fixedExpenses,
      despesas_variaveis_mes: facts.financial_health.variableExpenses,
      custo_total_operacional: facts.kpis.costReal,
      lucro_liquido_real: facts.kpis.profit,
      margem_lucro_liquido_pct: Math.round(facts.kpis.marginPercent * 10) / 10,
      ponto_de_equilibrio_mensal: facts.breakeven.breakEvenRevenue,
      saude_fluxo_caixa: facts.financial_health.cashFlowProjection,
    },
    tabela_oficial_servicos: facts.services_intelligence.catalog.map(
      (s: BarberFactsSnapshot["services_intelligence"]["catalog"][number]) => ({
        servico: s.name,
        preco_oficial_tabela: s.price,
        duracao_minutos: s.durationMin,
      }),
    ),
    estoque_produtos_em_alerta: facts.stock.stockAlerts.map(
      (p: BarberFactsSnapshot["stock"]["stockAlerts"][number]) => ({
        produto: p.name,
        estoque_atual: p.stock,
        minimo_seguranca: p.minStock,
        preco_custo: p.costPrice,
        preco_venda: p.salePrice,
      }),
    ),
    agenda_oficial: {
      agendamentos_futuros_confirmados: facts.agenda_intelligence.upcomingCount,
      dias_com_maior_ociosidade: facts.agenda_intelligence.deadDaysDetails
        .filter((d: BarberFactsSnapshot["agenda_intelligence"]["deadDaysDetails"][number]) => d.occupancyRate < 45)
        .map((d: BarberFactsSnapshot["agenda_intelligence"]["deadDaysDetails"][number]) => `${d.day} (${d.occupancyRate}% ocupado)`),
    },
    clientes_resumo_oficial: {
      total_clientes_base: facts.kpis.totalClients,
      ticket_medio_por_atendimento: Math.round(facts.kpis.ticketMedio * 100) / 100,
      total_atendimentos_concluidos: facts.kpis.completedAppointments,
    },
  };
}

/**
 * MOTOR REATIVO (Sócio-Gestor Digital Conversacional)
 */
export async function runOracleQuery(
  userPrompt: string,
  tenantId: string = BARBER_ID,
  userId?: string,
  modelId?: string,
  history?: Array<{ sender: "user" | "axon"; text: string }>,
  barberId?: string,
): Promise<CopilotResponse> {
  // Trato de Ouro 2: Proibição Temática de Saúde
  const healthCheck = checkHealthTopicProhibition(userPrompt);
  if (healthCheck.isViolated) {
    return {
      type: "chat_response",
      message: healthCheck.refutationMessage || "Não realizo diagnósticos médicos ou dermatológicos.",
      urgency: "low",
      action_card: null,
      reap_summary: {
        r_reconhece: "Consulta sobre temática dermatológica/saúde",
        e_explora: "Verificação com os Tratos de Ouro da Barbearia",
        a_analisa: "Bloqueio temático de segurança médica acionado",
        p_pergunta: "Deseja que analisemos os dados de faturamento ou a agenda da barbearia?",
      },
    };
  }

  const facts = await buildBarberFacts(tenantId, barberId);
  const cleanFacts = getCleanOfficialFacts(facts);
  let responseData: CopilotResponse;
  let rawResponse: string | null = null;
  let usedModel = modelId || "axon-heuristic-v1";

  const formattedHistory = history?.map((h) => ({
    role: h.sender === "axon" ? ("assistant" as const) : ("user" as const),
    content: h.text,
  }));

  try {
    const barberContext = barberId === "barber-2"
      ? "ATENÇÃO: Você está assessorando o barbeiro Will Senna. As métricas e dados referem-se à carteira dele.\n"
      : barberId === "senna"
      ? "ATENÇÃO: Você está assessorando o barbeiro Caio Miranda (Studio Senna). As métricas e dados referem-se à carteira dele.\n"
      : "";
    const userMessage = `${barberContext}DADOS OFICIAIS DO SISTEMA SENNA:\n${JSON.stringify(cleanFacts, null, 2)}\n\nPERGUNTA DO PROFISSIONAL:\n${userPrompt}`;
    const raw = await callLlmApi(ORACLE_SYSTEM_PROMPT, userMessage, 0.2, modelId, formattedHistory);
    rawResponse = raw;
    const sanitized = sanitizeJsonResponse(raw);
    const parsed = JSON.parse(sanitized);
    const validated = copilotResponseSchema.parse(parsed) as CopilotResponse;
    responseData = {
      ...validated,
      message: cleanExecutiveText(validated.message),
    };
    usedModel = modelId?.toLowerCase().includes("high")
      ? (process.env.DEEPSEEK_MODEL_PRO || "deepseek-reasoner")
      : (process.env.DEEPSEEK_MODEL || "deepseek-chat");
  } catch (_err) {
    // Fallback gracioso para a Orquestração Multi-Agente Heurística (GRX Heuristics)
    const heuristic = generateHeuristicOracleResponse(userPrompt, facts, formattedHistory);
    responseData = {
      ...heuristic,
      message: cleanExecutiveText(heuristic.message),
    };
  }

  // Se o oráculo sugeriu um action card, valida os guardrails e tratos de ouro
  if (responseData.action_card) {
    const payload = responseData.action_card.pending_operation.payload;
    const actionType = (payload.action_type as string) || "ALERT";
    try {
      enforceFinancialGuardrails(actionType, payload);
    } catch (guardrailErr: unknown) {
      const errMsg = guardrailErr instanceof Error ? guardrailErr.message : String(guardrailErr);
      const isHandoff = errMsg.includes("Transbordo Humano");
      responseData = {
        type: isHandoff ? "transbordo_humano" : "insight",
        message: isHandoff
          ? `${errMsg}`
          : `${responseData.message} (Aviso: Ação bloqueada pelo Guardrail de Segurança: ${errMsg})`,
        urgency: isHandoff ? "high" : "medium",
        action_card: null,
        is_human_handoff: isHandoff,
      };
    }
  }

  // Persiste no banco de dados Supabase
  const admin = getSupabaseAdmin();
  if (admin) {
    const recordId = `axon_chat_${uid()}`;
    const now = Date.now();
    await admin.from("ai_insights_history").insert({
      id: recordId,
      tenant_id: tenantId,
      source: "reactive",
      type: responseData.type === "transbordo_humano" ? "insight" : responseData.type,
      urgency: responseData.urgency,
      message: responseData.message,
      action_card_json: responseData.action_card,
      status: responseData.type === "action_approval" ? "pending" : "informational",
      saas_tier: facts.meta.saasTier,
      user_id: userId ?? null,
      user_prompt: userPrompt,
      intent: responseData.action_card ? "write" : "read",
      model: usedModel,
      raw_response_json: rawResponse ? { raw: rawResponse } : null,
      action_type: responseData.action_card?.pending_operation.payload.action_type ?? null,
      target_entity_id: null,
      suggested_params_json: responseData.action_card?.pending_operation.payload ?? null,
      created_at: now,
      updated_at: now,
    });
    responseData = { ...responseData, id: recordId };
  }

  return responseData;
}

/**
 * MOTOR PROATIVO (Agente Executivo Autônomo)
 */
export async function runProactiveCycle(
  dryRun = false,
  tenantId: string = BARBER_ID,
): Promise<{ decision: ExecutiveDecision; card: ActionCard; recordId: string | null }> {
  const facts = await buildBarberFacts(tenantId);
  let decision: ExecutiveDecision;
  let usedModel = "axon-heuristic-v1";

  try {
    const prompt = `FATOS DA BARBEARIA:\n${JSON.stringify(facts, null, 2)}`;
    const raw = await callLlmApi(EXECUTIVE_SYSTEM_PROMPT, prompt, 0.1);
    const sanitized = sanitizeJsonResponse(raw);
    const parsed = JSON.parse(sanitized);
    decision = executiveDecisionSchema.parse(parsed) as ExecutiveDecision;
    usedModel = process.env.DEEPSEEK_MODEL || "deepseek-chat";
  } catch (_err) {
    decision = generateHeuristicExecutiveDecision(facts);
  }

  // Guardrail Financeiro Estrito
  enforceFinancialGuardrails(decision.action_type, decision.suggested_params);

  // Mapeia para Action Card com padrão A.S.A
  const card: ActionCard = buildAsaActionCard(
    decision.action_type,
    {
      target_entity_id: decision.target_entity_id,
      reasoning: decision.reasoning,
      ...decision.suggested_params,
    },
    facts,
  );

  let recordId: string | null = null;

  if (!dryRun) {
    const admin = getSupabaseAdmin();
    if (admin) {
      recordId = `axon_proactive_${uid()}`;
      const now = Date.now();
      await admin.from("ai_insights_history").insert({
        id: recordId,
        tenant_id: tenantId,
        source: "proactive",
        type: "action_approval",
        urgency: decision.urgency.toLowerCase() as "low" | "medium" | "high",
        message: decision.reasoning,
        action_card_json: card,
        status: "pending",
        saas_tier: facts.meta.saasTier,
        model: usedModel,
        action_type: decision.action_type,
        target_entity_id: decision.target_entity_id,
        suggested_params_json: decision.suggested_params,
        created_at: now,
        updated_at: now,
      });

      // Envia notificação no celular para insights médios e altos
      const urgencyLower = decision.urgency.toLowerCase();
      if (urgencyLower === "high" || urgencyLower === "medium") {
        void createAndDispatchNotification({
          recipientType: "manager",
          recipientId: "all",
          title: `⚡ Axon IA: ${urgencyLower === "high" ? "Ação Crítica" : "Insight"} Pendente`,
          body: decision.reasoning,
          category: "ai_insight",
          url: "/axon",
          data: { insightId: recordId, actionType: decision.action_type },
          priority: "high",
        }).catch((err) => {
          console.error("Falha ao enviar notificação de insight:", err);
        });
      }
    }
  }

  return { decision, card, recordId };
}

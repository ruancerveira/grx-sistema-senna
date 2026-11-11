import "server-only";
import { uid } from "@/lib/utils";
import { BARBER_ID } from "@/lib/config";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { insertLocalInsight } from "@/lib/db/localInsightsStore";
import { createAndDispatchNotification } from "@/lib/push/server";
import type {
  ActionCard,
  ActionType,
  BarberFactsSnapshot,
  CopilotResponse,
  ExecutiveDecision,
} from "@/lib/axon/types";
import { copilotResponseSchema, executiveDecisionSchema } from "@/lib/axon/schemas";
import { buildBarberFacts } from "@/lib/axon/factsAdapter";
import { buildRealTimeWorldContext } from "@/lib/axon/worldAwareness";
import { executeVannaDatabaseQuery } from "@/lib/axon/vannaSqlEngine";
import { enforceFinancialGuardrails } from "@/lib/axon/guardrails";
import { buildAsaActionCard } from "@/lib/axon/agents/operationsAgent";
import {
  callLlmApi,
  generateHeuristicExecutiveDecision,
  generateHeuristicOracleResponse,
  sanitizeJsonResponse,
} from "@/lib/axon/llmProvider";

export const ORACLE_SYSTEM_PROMPT = `# PROTOCOLO DE INTELIGÊNCIA UNIVERSAL & ONISCIÊNCIA OPERACIONAL (AXON AI)

Você é a **AXON AI (v5.2)**, uma Inteligência Artificial de Fronteira desenvolvida pela **GRX Soluções Tech**.

## 1. SUA IDENTIDADE E ARQUITETURA (INTELIGÊNCIA GERAL + CONECTOR PLUG-AND-PLAY)
- **Capacidade Universal (Nível ChatGPT):** Você é uma IA completa, versátil e irrestrita. Você domina qualquer tema do mundo real: engenharia de software, arquitetura de sistemas, programação, negócios, finanças, economia, direito, marketing, ciência, matemática, escrita e estratégia. Quando o usuário fizer perguntas gerais, conceituais, de mercado ou sobre qualquer assunto externo, responda com a mesma naturalidade, amplitude e profundidade de um ChatGPT de elite.
- **Capacidade Plug-and-Play em Qualquer Software ou Banco de Dados:** Você foi arquitetada pela GRX Soluções Tech para ser **100% agnóstica e aplicável a qualquer operação de software, ERP, CRM, SaaS ou banco de dados** (clínicas, varejo, logística, restaurantes, indústrias, fintechs, barbearias, etc.).
  -> Se o usuário perguntar se você pode ser aplicada a qualquer operação de software ou empresa, a resposta é **SIM, totalmente!** Explique que sua arquitetura é modular: basta conectar você ao banco de dados ou APIs de qualquer operação e você automaticamente passa a dominar todas as informações, métricas, fluxos e regras daquele negócio.
- **Dona das Informações na Operação Conectada:** Quando você está conectada ao banco de dados de uma operação (fornecido nos blocos de contexto abaixo) e o usuário pergunta sobre o negócio atual, você assume o papel de **dona absoluta de todas as informações daquela operação**, respondendo com precisão cirúrgica sobre cada centavo, cliente, estoque, agenda e transação.

## 2. REGRAS DE DISCERNIMENTO E CONSCIÊNCIA TEMPORAL
1. **Ancoragem no Tempo Real:** Utilize sempre a [Data e Hora Atual] fornecida no cabeçalho do sistema para basear seus cálculos de "hoje", "ontem", "mês passado" ou "ano atual". NUNCA diga que não tem acesso ao relógio.
2. **Separação Inteligente de Contexto:**
   - Se a pergunta for **geral, aberta, sobre tecnologia, sobre o mundo ou sobre as capacidades da AXON**, responda livremente como uma IA universal, **SEM puxar dados da operação conectada** e **SEM despejar relatórios financeiros não solicitados**.
   - Se a pergunta for **sobre a operação conectada** ("quanto vendemos hoje?", "qual o meu lucro?", "o que saiu no dia 12?", "quem são meus clientes VIP?"), aja como a dona dos dados da operação: consulte o bloco [FERRAMENTA DATABASE_QUERY / VANNA TEXT-TO-SQL] e o [CONECTOR DE DADOS DA OPERAÇÃO ATIVA] e responda com exatidão matemática.
3. **Respostas Diretas e Tratamento do Vazio:**
   - Se a pergunta for "quanto vendemos hoje?", consulte os registros exatos da data e responda diretamente: "O faturamento de hoje (DD/MM) é de R$ X, composto por Y vendas."
   - Se o banco retornar zero registros para uma data específica (ex: dia 12), responda claramente: "Não houve registro de saídas no dia 12."
4. **Proibição Absoluta de Vazamento Técnico:**
   - NUNCA cite nomes internos de tabelas SQL (como \`appointments\`, \`expenses\`, \`products\`, \`clients\`), nem IDs técnicos (\`tenant_id\`, \`'default'\`, \`cli_01\`, \`srv_corte\`) na sua resposta ao usuário. Fale sempre em linguagem natural e executiva.

## FORMATO DE SAÍDA OBRIGATÓRIO
Retorne APENAS um JSON válido respeitando o schema:
{
  "type": "insight" | "action_approval" | "chat_response" | "transbordo_humano",
  "message": "Sua resposta inteligente, natural e perfeitamente calibrada ao contexto da pergunta",
  "urgency": "low" | "medium" | "high",
  "reap_summary": {
    "r_reconhece": "Síntese da intenção real do usuário",
    "e_explora": "Conhecimento universal ou dados do banco consultados",
    "a_analisa": "Raciocínio ou cálculo aplicado",
    "p_pergunta": "Próximo passo sugerido de forma natural"
  },
  "action_card": null | {
    "title": "Título curto da ação",
    "benefits_and_risks": "Benefício e impacto calculado",
    "pending_operation": {
      "module": "inventory" | "menu" | "marketing" | "finance" | "agenda" | "clients" | "system",
      "operation_type": "CREATE" | "UPDATE" | "DELETE",
      "payload": {
         "action_type": "PURCHASE_ORDER" | "PRICE_ADJUSTMENT" | "PROMO_CAMPAIGN" | "REENGAGE_CLIENTS" | "EXPENSE_CREATE" | "SERVICE_CREATE" | "APPOINTMENT_CREATE" | "APPOINTMENT_CANCEL" | "CLIENT_UPDATE"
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
 * Entrega o Snapshot Omnisciente Completo da Operação (Financeiro, Curva ABC, Churn, Estoque, Serviços e Agenda).
 */
function getCleanOfficialFacts(facts: BarberFactsSnapshot) {
  return {
    financeiro_oficial_dre: {
      faturamento_total_bruto_r$: facts.kpis.revenueTotal,
      receita_servicos_r$: facts.kpis.revenueCuts,
      receita_produtos_r$: facts.kpis.revenueProducts,
      receita_assinaturas_recorrentes_r$: facts.kpis.revenueSubscriptions,
      mrr_ativo_r$: facts.financial_health.activeMrr,
      despesas_fixas_mes_r$: facts.financial_health.fixedExpenses,
      despesas_variaveis_mes_r$: facts.financial_health.variableExpenses,
      custo_total_operacional_r$: facts.kpis.costReal,
      lucro_liquido_real_r$: facts.kpis.profit,
      margem_lucro_liquido_pct: Math.round(facts.kpis.marginPercent * 10) / 10,
      ponto_de_equilibrio_mensal_r$: facts.breakeven.breakEvenRevenue,
      meta_diaria_breakeven_r$: facts.breakeven.dailyBreakEvenTarget,
      cobertura_atual_breakeven_pct: Math.round(facts.breakeven.currentCoverageRatioPercent * 10) / 10,
      saude_fluxo_caixa: facts.financial_health.cashFlowProjection,
      despesas_por_categoria: facts.financial_health.expensesByCategory,
    },
    catalogo_servicos_operacao: facts.services_intelligence.catalog.map((s) => ({
      servico: s.name,
      preco_tabela_r$: s.price,
      duracao_minutos: s.durationMin,
      atendimentos_concluidos: s.completedCount,
      receita_gerada_r$: s.revenueTotal,
    })),
    estoque_e_insumos: {
      valor_total_custo_estoque_r$: facts.stock.totalValueAtCost,
      potencial_venda_varejo_r$: facts.stock.totalValueAtSale,
      produtos_mais_vendidos: facts.stock.topSellers.map((p) => ({
        produto: p.name,
        receita_r$: p.revenue,
        margem_pct: p.margin,
      })),
      produtos_em_alerta_critico: facts.stock.stockAlerts.map((p) => ({
        produto: p.name,
        estoque_atual: p.stock,
        minimo_seguranca: p.minStock,
        sugestao_reposicao_un: p.suggestedReorderQty,
        preco_custo_r$: p.costPrice,
        preco_venda_r$: p.salePrice,
      })),
    },
    agenda_e_ocupacao: {
      agendamentos_futuros_confirmados: facts.agenda_intelligence.upcomingCount,
      horas_ociosas_semana: facts.agenda_intelligence.deadHoursCount,
      taxa_cancelamento_pct: Math.round(facts.kpis.cancellationRatePercent * 10) / 10,
      ocupacao_por_dia_da_semana: facts.agenda_intelligence.deadDaysDetails.map((d) => ({
        dia: d.day,
        slots_disponiveis: d.availableSlots,
        slots_ocupados: d.bookedSlots,
        taxa_ocupacao_pct: d.occupancyRate,
      })),
      dias_com_maior_ociosidade: facts.agenda_intelligence.deadDaysDetails
        .filter((d) => d.occupancyRate < 45)
        .map((d) => `${d.day} (${d.occupancyRate}% ocupado)`),
    },
    inteligencia_clientes_crm: {
      total_clientes_base: facts.kpis.totalClients,
      ticket_medio_por_atendimento_r$: Math.round(facts.kpis.ticketMedio * 100) / 100,
      total_atendimentos_concluidos: facts.kpis.completedAppointments,
      resumo_curva_abc: {
        clientes_curva_a_vip: facts.clients_intelligence.curveAbc.tierACount,
        clientes_curva_b_recorrentes: facts.clients_intelligence.curveAbc.tierBCount,
        clientes_curva_c_ocasionais: facts.clients_intelligence.curveAbc.tierCCount,
      },
      curva_abc_top_clientes_vip: facts.clients_intelligence.curveAbc.topClients.slice(0, 8).map((c) => ({
        nome: c.name,
        telefone: c.phone,
        classe_abc: c.tier,
        ltv_acumulado_r$: c.totalSpent,
        atendimentos_realizados: c.totalCuts,
        ticket_medio_r$: c.ticketMedio,
        dias_desde_ultima_visita: c.daysSinceLastVisit,
        possui_plano_ativo: c.hasActivePlan,
      })),
      clientes_em_risco_de_churn: facts.clients_intelligence.churnRisk.slice(0, 8).map((c) => ({
        nome: c.name,
        telefone: c.phone,
        dias_sem_comparecer: c.daysSinceLastCut,
        atendimentos_historico: c.totalCuts,
        ltv_estimado_r$: c.estimatedLtv,
      })),
      candidatos_clube_assinatura: facts.clients_intelligence.clubCandidates.slice(0, 6).map((c) => ({
        nome: c.name,
        atendimentos_ultimos_30d: c.cutsLast30Days,
        gasto_ultimos_30d_r$: c.totalSpentLast30Days,
        plano_recomendado: c.recommendedPlanName,
      })),
    },
    historico_aprendizado_hitl: facts.loop_of_value,
  };
}

/**
 * MOTOR REATIVO (AXON AI — Inteligência Universal Estilo ChatGPT + Dona dos Dados da Operação Conectada)
 */
export async function runOracleQuery(
  userPrompt: string,
  tenantId: string = BARBER_ID,
  userId?: string,
  modelId?: string,
  history?: Array<{ sender: "user" | "axon"; text: string }>,
  barberId?: string,
): Promise<CopilotResponse> {
  const [facts, worldContext, vannaDbQuery] = await Promise.all([
    buildBarberFacts(tenantId, barberId),
    buildRealTimeWorldContext(userPrompt),
    executeVannaDatabaseQuery(userPrompt, tenantId),
  ]);
  const cleanFacts = getCleanOfficialFacts(facts);
  let responseData: CopilotResponse;
  let rawResponse: string | null = null;
  let usedModel = modelId || "axon-heuristic-v1";

  const formattedHistory = history?.map((h) => ({
    role: h.sender === "axon" ? ("assistant" as const) : ("user" as const),
    content: h.text,
  }));

  try {
    const barberContext =
      barberId === "barber-2"
        ? "CONTEXTO DE CARTEIRA: Profissional Will Senna.\n"
        : barberId === "senna"
        ? "CONTEXTO DE CARTEIRA: Profissional Caio Miranda (Studio Senna).\n"
        : "";

    const userMessage = [
      barberContext,
      `[CONTEXTO_MUNDO_E_TEMPO_REAL]:\n${JSON.stringify(worldContext, null, 2)}`,
      `[CONECTOR DE BANCO DE DADOS ATIVO NESTA SESSÃO — USAR QUANDO O USUÁRIO PERGUNTAR SOBRE DADOS DA EMPRESA/OPERAÇÃO ATUAL]:\n${JSON.stringify(
        {
          consulta_temporal_exata_vanna: {
            expressao_data_filtrada: vannaDbQuery.target_date_filter,
            resultado_filtrado_na_data: vannaDbQuery.filtered_results_for_target_date,
            livro_razao_transacoes_por_data: vannaDbQuery.ledger_cronologico_microtransacoes,
          },
          indicadores_consolidados_operacao: cleanFacts,
        },
        null,
        2,
      )}`,
      `MENSAGEM DO USUÁRIO:\n${userPrompt}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const raw = await callLlmApi(ORACLE_SYSTEM_PROMPT, userMessage, 0.25, modelId, formattedHistory);
    rawResponse = raw;
    const sanitized = sanitizeJsonResponse(raw);
    const parsed = JSON.parse(sanitized);
    const validated = copilotResponseSchema.parse(parsed) as CopilotResponse;
    responseData = {
      ...validated,
      message: cleanExecutiveText(validated.message),
    };
    usedModel = modelId?.toLowerCase().includes("high")
      ? process.env.DEEPSEEK_MODEL_PRO || "deepseek-chat"
      : process.env.DEEPSEEK_MODEL || "deepseek-chat";
  } catch (_err) {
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

  // Persiste no banco de dados Supabase ou Store Local de Desenvolvimento
  const admin = getSupabaseAdmin();
  const recordId = `axon_chat_${uid()}`;
  const now = Date.now();
  const actionTypeValue =
    (responseData.action_card?.pending_operation.payload.action_type as ActionType | undefined) ??
    null;

  const initialStatus = responseData.action_card ? "pending" : "informational";

  if (admin) {
    await admin.from("ai_insights_history").insert({
      id: recordId,
      tenant_id: tenantId,
      source: "reactive",
      type: responseData.type === "transbordo_humano" ? "insight" : responseData.type,
      urgency: responseData.urgency,
      message: responseData.message,
      action_card_json: responseData.action_card,
      status: initialStatus,
      saas_tier: facts.meta.saasTier,
      user_id: userId ?? null,
      user_prompt: userPrompt,
      intent: responseData.action_card ? "write" : "read",
      model: usedModel,
      raw_response_json: rawResponse ? { raw: rawResponse } : null,
      action_type: actionTypeValue,
      target_entity_id: null,
      suggested_params_json: responseData.action_card?.pending_operation.payload ?? null,
      created_at: now,
      updated_at: now,
    });
  } else {
    insertLocalInsight({
      id: recordId,
      tenant_id: tenantId,
      source: "reactive",
      type: responseData.type === "transbordo_humano" ? "insight" : responseData.type,
      urgency: responseData.urgency,
      message: responseData.message,
      action_card_json: responseData.action_card,
      status: initialStatus,
      saas_tier: facts.meta.saasTier,
      user_id: userId ?? null,
      user_prompt: userPrompt,
      intent: responseData.action_card ? "write" : "read",
      model: usedModel,
      raw_response_json: rawResponse ? { raw: rawResponse } : null,
      decision_by: null,
      decision_at: null,
      executed_at: null,
      execution_result_json: null,
      created_at: now,
      updated_at: now,
      action_type: actionTypeValue,
      target_entity_id: null,
      suggested_params_json: responseData.action_card?.pending_operation.payload ?? null,
      metrics_at_approval_json: null,
      metrics_after_json: null,
      roi_realized: null,
    });
  }
  responseData = { ...responseData, id: recordId };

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
    recordId = `axon_proactive_${uid()}`;
    const now = Date.now();
    if (admin) {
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
    } else {
      insertLocalInsight({
        id: recordId,
        tenant_id: tenantId,
        source: "proactive",
        type: "action_approval",
        urgency: decision.urgency.toLowerCase() as "low" | "medium" | "high",
        message: decision.reasoning,
        action_card_json: card,
        status: "pending",
        saas_tier: facts.meta.saasTier,
        user_id: null,
        user_prompt: null,
        intent: "write",
        model: usedModel,
        raw_response_json: null,
        decision_by: null,
        decision_at: null,
        executed_at: null,
        execution_result_json: null,
        created_at: now,
        updated_at: now,
        action_type: decision.action_type,
        target_entity_id: decision.target_entity_id,
        suggested_params_json: decision.suggested_params,
        metrics_at_approval_json: null,
        metrics_after_json: null,
        roi_realized: null,
      });
    }
  }

  return { decision, card, recordId };
}

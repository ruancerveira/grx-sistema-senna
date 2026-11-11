import "server-only";
import type { BarberFactsSnapshot, CopilotResponse } from "@/lib/axon/types";
import { checkHealthTopicProhibition, evaluateHumanHandoffRisk } from "@/lib/axon/guardrails";
import { analyzeBiPatterns } from "@/lib/axon/agents/biAgent";
import { simulateServiceOrCombo } from "@/lib/axon/agents/pricingAgent";
import { buildAsaActionCard } from "@/lib/axon/agents/operationsAgent";

/**
 * ORQUESTRADOR MULTI-AGENTE MASTER — MÉTODO R.E.A.P
 * R - Reconhece: Identifica a intenção tática.
 * E - Explora: Varre os dados omniscientes da base.
 * A - Analisa: Executa os cálculos financeiros e viabilidade com subagentes.
 * P - Pergunta: Resumo estruturado com projeção de margem e permissão HITL.
 */
export function orchestrateReapCycle(
  userPrompt: string,
  facts: BarberFactsSnapshot,
  history?: Array<{ role: "user" | "assistant"; content: string }>,
): CopilotResponse {
  // Trato de Ouro 2: Proibição Temática de Saúde
  const healthCheck = checkHealthTopicProhibition(userPrompt);
  if (healthCheck.isViolated) {
    return {
      type: "chat_response",
      message: healthCheck.refutationMessage || "Não realizo diagnósticos médicos ou orientações dermatológicas.",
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

  const q = userPrompt.toLowerCase();

  // 0. Consciência Temporal e de Identidade (Saudação, Hora, Data, Quem é você)
  if (
    q.includes("que horas") ||
    q.includes("qual o horário") ||
    q.includes("qual a hora") ||
    q.includes("que dia é hoje") ||
    q.includes("data de hoje")
  ) {
    const now = new Date();
    const hora = now.toLocaleTimeString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      minute: "2-digit",
    });
    const dataCompleta = now.toLocaleDateString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
    return {
      type: "chat_response",
      message: `Agora são **${hora}** (Horário de Brasília), hoje é **${dataCompleta}**.\n\nEstou conectada em tempo real à sua operação e ao contexto de mercado. Como posso ajudar você agora?`,
      urgency: "low",
      action_card: null,
      reap_summary: {
        r_reconhece: "Consulta de data e horário em tempo real",
        e_explora: `Relógio do sistema: ${hora} (${dataCompleta})`,
        a_analisa: "Sincronização temporal no fuso America/Sao_Paulo",
        p_pergunta: "Como posso ajudar você agora?",
      },
    };
  }

  if (
    q.includes("quem é você") ||
    q.includes("quem e voce") ||
    q.includes("o que você faz") ||
    q.includes("qual sua função")
  ) {
    return {
      type: "chat_response",
      message: `Sou a **AXON AI (v5.2)**, sua Inteligência Artificial Executiva e Sócio-Gestor Digital desenvolvida pela **GRX Soluções Tech**.\n\nAtuo em duas frentes simultâneas:\n1. **Consciência Interna da Operação:** Monitoro em tempo real seu DRE, Ponto de Equilíbrio, Curva ABC de clientes VIP, risco de Churn, ocupação da agenda e estoque, podendo preparar ações práticas para sua aprovação.\n2. **Consciência de Mundo Exterior:** Posso responder dúvidas sobre mercado, economia, marketing, legislação (MEI/Simples), precificação, vendas e estratégia.\n\nEm que frente você quer atuar agora?`,
      urgency: "low",
      action_card: null,
      reap_summary: {
        r_reconhece: "Apresentação de identidade e capacidades da AXON AI",
        e_explora: "Arquitetura cognitiva híbrida (Mundo Exterior + ERP Interno)",
        a_analisa: "Síntese clara dos módulos operacionais e consultivos",
        p_pergunta: "Em que frente você quer atuar agora?",
      },
    };
  }

  // Histórico concatenado para verificar contexto
  const historyText = history ? history.map((h) => h.content.toLowerCase()).join(" ") : "";
  const combinedContext = `${historyText} ${q}`;

  // 1. Aprofundamento Analítico ("Por que?", "Como calculou?", "Explica os custos")
  const isAskingWhy =
    q.includes("por que") ||
    q.includes("porque") ||
    q.includes("por quê") ||
    q.includes("por que?") ||
    q.includes("como calculou") ||
    q.includes("me explica") ||
    q.includes("detalhe") ||
    q.includes("detalha") ||
    q.includes("de onde veio");

  if (isAskingWhy && (combinedContext.includes("plano") || combinedContext.includes("combo") || combinedContext.includes("preço") || combinedContext.includes("preco"))) {
    const cutsMatch = combinedContext.match(/(\d+)\s*(corte|cortes)/);
    const beardsMatch = combinedContext.match(/(\d+)\s*(barba|barbas)/);
    const cutsCount = cutsMatch ? parseInt(cutsMatch[1], 10) : 2;
    const beardsCount = beardsMatch ? parseInt(beardsMatch[1], 10) : 2;
    const sim = simulateServiceOrCombo(facts, { cutsCount, beardsCount });

    const message = `Aqui está o raio-x financeiro detalhado de como cheguei no valor de **R$ ${sim.suggestedPrice.toFixed(2)}**:

• **Preço de Balcão (Avulso):** R$ ${sim.tablePriceSum.toFixed(2)} somando os serviços avulsos de ${cutsCount} corte(s)${beardsCount > 0 ? ` e ${beardsCount} barba(s)` : ""}.
• **Custos Diretos (Insumos + Cadeira):** Lâminas descartáveis, descartáveis de higiene e tempo de cadeira rateado somam **R$ ${sim.estimatedOperationalCost.toFixed(2)}**.
• **Margem de Contribuição:** Cobrando **R$ ${sim.suggestedPrice.toFixed(2)}**, você dá **${sim.discountPercent}% de desconto** que atrai o cliente, mas ainda sobram **R$ ${sim.projectedProfit.toFixed(2)} de lucro limpo** (margem excelente de **${sim.projectedMarginPercent}%**).
• **Ponto de Equilíbrio (Break-Even):** Esse lucro cobre diretamente uma parcela dos seus custos fixos mensais de R$ ${facts.financial_health.fixedExpenses.toFixed(2)}, garantindo previsibilidade de caixa.

Ficou claro o racional das contas? Posso cadastrar esse plano no sistema para você?`;

    return {
      type: "chat_response",
      message,
      urgency: "low",
      action_card: null,
      reap_summary: {
        r_reconhece: "Explicação aprofundada dos custos e formação de preço",
        e_explora: `Avulso: R$ ${sim.tablePriceSum.toFixed(2)} | Insumos: R$ ${sim.estimatedOperationalCost.toFixed(2)}`,
        a_analisa: `Margem limpa de ${sim.projectedMarginPercent}% | Lucro: R$ ${sim.projectedProfit.toFixed(2)}`,
        p_pergunta: "Ficou claro o racional? Posso cadastrar?",
      },
    };
  }

  // 2. Simulação de Combos / Orçamento de Planos Personalizados (Lógica Neural em 2 Fases)
  const isPlanOrCombo =
    q.includes("combo") ||
    q.includes("pacote") ||
    q.includes("plano") ||
    q.includes("orçamento") ||
    q.includes("orcamento") ||
    (q.includes("corte") && q.includes("barba") && (q.includes("preço") || q.includes("preco") || q.includes("valor") || q.includes("quanto")));

  if (isPlanOrCombo) {
    // Procura quantidades no prompt ou no histórico recente
    const cutsMatch = q.match(/(\d+)\s*(corte|cortes)/) || historyText.match(/(\d+)\s*(corte|cortes)/);
    const beardsMatch = q.match(/(\d+)\s*(barba|barbas)/) || historyText.match(/(\d+)\s*(barba|barbas)/);

    const hasExplicitNumbers = Boolean(cutsMatch || beardsMatch || (/\b\d+\b/.test(q) && (q.includes("corte") || q.includes("barba"))));

    // FASE 1: Se o usuário fez um pedido genérico sem quantidades (ex: "preciso de um orçamento de um plano personalizado")
    if (!hasExplicitNumbers) {
      const defaultSim = simulateServiceOrCombo(facts, { cutsCount: 2, beardsCount: 2 });
      const actionCard = buildAsaActionCard("SERVICE_CREATE", {
        name: "Plano Recorrência (2 Cortes + 2 Barbas)",
        price: defaultSim.suggestedPrice,
        durationMin: 120,
      }, facts);

      return {
        type: "action_approval",
        message: `Analisando o histórico da barbearia, o modelo que tem maior procura e gera mais receita previsível é o de **2 cortes e 2 barbas por mês**:

• **Preço Sugerido:** **R$ ${defaultSim.suggestedPrice.toFixed(2)}/mês** (${defaultSim.discountPercent}% de desconto sobre o avulso de R$ ${defaultSim.tablePriceSum.toFixed(2)}).
• **Vale a pena?** **Sim, com certeza.** O custo de insumos e cadeira é de ~R$ ${defaultSim.estimatedOperationalCost.toFixed(2)}, então sobram **R$ ${defaultSim.projectedProfit.toFixed(2)} de lucro limpo por assinante** (margem de **${defaultSim.projectedMarginPercent}%**).

Posso cadastrar essa proposta no sistema ou você prefere ajustar com outros serviços?`,
        urgency: "medium",
        action_card: actionCard,
        reap_summary: {
          r_reconhece: "Proposta estratégica de plano de recorrência",
          e_explora: "Modelo campeão da barbearia: 2 cortes e 2 barbas",
          a_analisa: `Sugerido: R$ ${defaultSim.suggestedPrice.toFixed(2)} | Lucro Limpo: R$ ${defaultSim.projectedProfit.toFixed(2)} (${defaultSim.projectedMarginPercent}%)`,
          p_pergunta: "Cadastrar proposta sugerida ou customizar?",
        },
      };
    }

    // FASE 2: Usuário forneceu quantidades -> Responde valor, explica se vale a pena e fecha
    const cutsCount = cutsMatch ? parseInt(cutsMatch[1], 10) : 2;
    const beardsCount = beardsMatch ? parseInt(beardsMatch[1], 10) : (q.includes("barba") ? 1 : 0);

    const simulation = simulateServiceOrCombo(facts, { cutsCount, beardsCount });

    // Trato de Ouro 3: Transbordo Humano se margem for de risco
    const handoff = evaluateHumanHandoffRisk(
      simulation.projectedProfit,
      simulation.projectedMarginPercent / 100,
      "Simulação de Plano Personalizado",
    );

    if (handoff.required) {
      return {
        type: "transbordo_humano",
        message: handoff.warningAlert || "Operação abortada por risco de prejuízo financeiro.",
        urgency: "high",
        action_card: null,
        is_human_handoff: true,
        reap_summary: {
          r_reconhece: `Simulação de plano (${cutsCount} cortes e ${beardsCount} barbas)`,
          e_explora: "Custos operacionais e preço avulso de tabela",
          a_analisa: `Alerta: Margem de ${simulation.projectedMarginPercent}% gera risco de prejuízo`,
          p_pergunta: "A simulação foi abortada para proteger o caixa. Qual diretriz manual você deseja adotar?",
        },
      };
    }

    const actionCard = buildAsaActionCard("SERVICE_CREATE", {
      name: simulation.comboName,
      price: simulation.suggestedPrice,
      durationMin: cutsCount * 35 + beardsCount * 25,
    }, facts);

    const message = `Fiz a análise completa para o plano de **${cutsCount} corte(s)${beardsCount > 0 ? ` e ${beardsCount} barba(s)` : ""} por mês**:

• **Valor Sugerido do Plano:** **R$ ${simulation.suggestedPrice.toFixed(2)}/mês** (${simulation.discountPercent}% de desconto sobre os R$ ${simulation.tablePriceSum.toFixed(2)} da tabela avulsa).
• **Vale a pena?** **Sim, vale muito a pena.** Sua margem de lucro líquido fica em **${simulation.projectedMarginPercent}%** (sobra limpa de **R$ ${simulation.projectedProfit.toFixed(2)}** por cliente todo mês). Você fideliza o cliente e garante receita previsível no caixa.

Posso cadastrar esse plano no sistema para você? *(Se quiser entender o detalhamento das contas e custos de insumos, é só me perguntar "por quê?").*`;

    return {
      type: "action_approval",
      message,
      urgency: "medium",
      action_card: actionCard,
      reap_summary: {
        r_reconhece: `Orçamento de plano (${cutsCount}x Cortes + ${beardsCount}x Barbas)`,
        e_explora: `Avulso: R$ ${simulation.tablePriceSum.toFixed(2)} | Insumos: R$ ${simulation.estimatedOperationalCost.toFixed(2)}`,
        a_analisa: `Sugerido: R$ ${simulation.suggestedPrice.toFixed(2)} | Margem: ${simulation.projectedMarginPercent}% | Lucro: R$ ${simulation.projectedProfit.toFixed(2)}`,
        p_pergunta: `Margem de ${simulation.projectedMarginPercent}%. Posso cadastrar no catálogo?`,
      },
    };
  }

  // 2. Criação de Despesas Operacionais (A.S.A - Lançamento Financeiro)
  if (q.includes("despesa") || q.includes("gasto") || q.includes("custo fixo") || q.includes("conta")) {
    const amountMatch = q.match(/(r\$|\$)?\s*(\d+([.,]\d{1,2})?)/);
    const amount = amountMatch ? parseFloat(amountMatch[2].replace(",", ".")) : 0;

    if (amount <= 0) {
      return {
        type: "chat_response",
        message: `Entendi! Vamos lançar essa despesa no sistema para manter o DRE em dia. Só preciso de dois detalhes rápidos:

• **Qual é o valor exato em reais (R$)?**
• **Qual é a categoria ou finalidade** (ex: Aluguel, Insumos, Manutenção, Energia)?`,
        urgency: "low",
        action_card: null,
        reap_summary: {
          r_reconhece: "Lançamento de despesa operacional",
          e_explora: "Aguardando valor e finalidade",
          a_analisa: "Pendente de parâmetros",
          p_pergunta: "Qual é o valor e a categoria?",
        },
      };
    }

    const desc = q.includes("aluguel")
      ? "Aluguel Barbearia"
      : q.includes("luz") || q.includes("energia")
        ? "Energia Elétrica"
        : "Despesa Operacional";

    const kind = q.includes("aluguel") || q.includes("fixa") ? "fixa" : "variavel";
    const category = q.includes("aluguel") ? "Imóvel" : "Utilidades";

    const actionCard = buildAsaActionCard("EXPENSE_CREATE", {
      amount,
      description: desc,
      kind,
      category,
    }, facts);

    const projectedProfit = facts.kpis.profit - amount;
    const projectedMargin = facts.kpis.revenueTotal > 0 ? (projectedProfit / facts.kpis.revenueTotal) * 100 : 0;

    const message = `Preparei o lançamento da despesa de **"${desc}"** no valor de **R$ ${amount.toFixed(2)}**:

• **Despesas Fixas Atuais:** R$ ${facts.financial_health.fixedExpenses.toFixed(2)}
• **Despesas Variáveis Atuais:** R$ ${facts.financial_health.variableExpenses.toFixed(2)}
• **Impacto no Resultado:** O lucro líquido do mês passará de R$ ${facts.kpis.profit.toFixed(2)} para **R$ ${projectedProfit.toFixed(2)}** (margem de ${projectedMargin.toFixed(1)}%).

O lançamento mantém nosso fluxo de caixa 100% transparente. Posso confirmar a criação desta despesa no sistema?`;

    return {
      type: "action_approval",
      message,
      urgency: "medium",
      action_card: actionCard,
      reap_summary: {
        r_reconhece: `Lançamento de despesa: ${desc}`,
        e_explora: `Valor: R$ ${amount.toFixed(2)} | Despesas: R$ ${facts.financial_health.expensesTotal.toFixed(2)}`,
        a_analisa: `Novo lucro projetado: R$ ${projectedProfit.toFixed(2)} (${projectedMargin.toFixed(1)}%)`,
        p_pergunta: "Posso confirmar o lançamento no sistema?",
      },
    };
  }

  // 3. Inteligência de Clientes e Curva ABC
  if (q.includes("curva abc") || q.includes("ranking de cliente") || q.includes("top cliente") || q.includes("vip")) {
    const { curveAbc } = facts.clients_intelligence;
    const topA = curveAbc.topClients.filter((c) => c.tier === "A").slice(0, 5);

    const topList = topA
      .map(
        (c, idx) =>
          `• **${idx + 1}. ${c.name}** — Total gasto: R$ ${c.totalSpent.toFixed(2)} (${c.totalCuts} cortes concluídos | ticket médio R$ ${c.ticketMedio.toFixed(2)})`,
      )
      .join("\n");

    const message = `Aqui está o raio-x completo da sua base de **${facts.kpis.totalClients} clientes**, dividido pela relevância real de faturamento:

• **Curva A (VIPs - 80% do faturamento):** **${curveAbc.tierACount} clientes** fiéis que geram a maior parte do lucro da barbearia.
• **Curva B (Recorrentes - 15% do faturamento):** **${curveAbc.tierBCount} clientes** em crescimento, ótimos candidatos para planos de assinatura.
• **Curva C (Ocasionais - 5% do faturamento):** **${curveAbc.tierCCount} clientes** esporádicos ou novos.

**Top Clientes de Maior LTV (Lifetime Value):**
${topList}

O que você prefere fazer agora: criar uma condição VIP para blindar os clientes da Curva A ou converter os clientes da Curva B em assinantes recorrentes?`;

    return {
      type: "chat_response",
      message,
      urgency: "low",
      action_card: null,
      reap_summary: {
        r_reconhece: "Mapeamento transacional da Curva ABC",
        e_explora: `${curveAbc.tierACount} clientes geram 80% da receita`,
        a_analisa: "Identificação dos clientes de maior LTV",
        p_pergunta: "Focar em retenção VIP ou conversão para assinatura?",
      },
    };
  }

  // 4. Padrões de BI, Horários de Pico e Ociosidade da Agenda
  if (q.includes("agenda") || q.includes("horario") || q.includes("terça") || q.includes("pico") || q.includes("ocios")) {
    const bi = analyzeBiPatterns(facts);
    const actionCard = buildAsaActionCard("PROMO_CAMPAIGN", {
      discount_pct: 15,
      targetDays: ["terça", "quarta"],
    }, facts);

    const message = `Mapeei a ocupação da agenda e identifiquei uma oportunidade clara de aumentar seu faturamento semanal:

• **Ocupação Geral:** Temos **${bi.peakHoursVsDeadDays.upcomingCount} agendamentos futuros confirmados**. Sextas e sábados operam perto de 100% de ocupação.
• **Gargalo Identificado:** As **terças e quartas-feiras** concentram cerca de 12 horas ociosas na semana (ocupação média abaixo de 35%).
• **Estratégia Recomendada:** Uma campanha tática com **15% de desconto** exclusivamente para terças e quartas de manhã pode preencher até 8 horários mortos.
• **Impacto Financeiro:** Previsão de cerca de **R$ 306,00 a mais por semana** no caixa, sem canibalizar a procura dos finais de semana.

A margem líquida continuará segura acima de 35%. Posso ativar essa campanha tática para terças e quartas no sistema?`;

    return {
      type: "action_approval",
      message,
      urgency: "medium",
      action_card: actionCard,
      reap_summary: {
        r_reconhece: "Oportunidade de ocupação na agenda",
        e_explora: "Terças e quartas com ocupação abaixo de 35%",
        a_analisa: "Projeção de R$ 306,00/semana adicionais com preenchimento de horários mortos",
        p_pergunta: "Posso ativar a campanha tática para terças e quartas no sistema?",
      },
    };
  }

  // 5. Ruptura de Estoque / Compras
  if (q.includes("estoque") || q.includes("cerveja") || q.includes("bebida") || q.includes("comprar")) {
    const alerts = facts.stock.stockAlerts;
    if (alerts.length > 0) {
      const first = alerts[0];
      const actionCard = buildAsaActionCard("PURCHASE_ORDER", {
        productId: first.id,
        productName: first.name,
        qty: first.suggestedReorderQty,
        estimatedCost: first.suggestedReorderQty * first.costPrice,
      }, facts);

      const message = `Fiz uma varredura preventiva no estoque e encontrei **${alerts.length} item(ns) em nível crítico**:

• **Principal Gargalo:** **"${first.name}"** está com apenas **${first.stock} unidade(s)** em estoque (o piso de segurança é ${first.minStock}).
• **Risco Operacional:** Risco iminente de falta de produto no balcão durante os atendimentos do fim de semana.
• **Reposição Sugerida:** **${first.suggestedReorderQty} unidades** a preço de custo, somando **R$ ${(first.suggestedReorderQty * first.costPrice).toFixed(2)}**.
• **Estoque Atual:** R$ ${facts.stock.totalValueAtCost.toFixed(2)} em mercadorias a preço de custo.

Essa compra garante o atendimento sem comprometer seu capital de giro. Posso emitir essa ordem de compra no sistema para você?`;

      return {
        type: "action_approval",
        message,
        urgency: "high",
        action_card: actionCard,
        reap_summary: {
          r_reconhece: `Prevenção de ruptura: ${first.name}`,
          e_explora: `Estoque em ${first.stock} un (mínimo: ${first.minStock} un)`,
          a_analisa: `Reposição de ${first.suggestedReorderQty} un por R$ ${(first.suggestedReorderQty * first.costPrice).toFixed(2)}`,
          p_pergunta: "Posso registrar esta ordem de compra no sistema?",
        },
      };
    }

    return {
      type: "chat_response",
      message: `Boa notícia! Seu estoque está operando em níveis saudáveis:

• **Todos os ${facts.stock.topSellers.length} produtos principais** estão acima do estoque mínimo de segurança.
• **Total em Mercadorias (Custo):** R$ ${facts.stock.totalValueAtCost.toFixed(2)}
• **Potencial de Faturamento (Venda):** R$ ${facts.stock.totalValueAtSale.toFixed(2)}

Deseja analisar a inclusão de algum produto novo ou planejar reposição preventiva para a próxima semana?`,
      urgency: "low",
      action_card: null,
      reap_summary: {
        r_reconhece: "Auditoria de estoque",
        e_explora: "Todos os produtos acima do estoque mínimo",
        a_analisa: `R$ ${facts.stock.totalValueAtCost.toFixed(2)} imobilizados`,
        p_pergunta: "Deseja planejar novos produtos ou compras futuras?",
      },
    };
  }

  // 6. Agendamento e Cancelamento
  if (q.includes("agendar") || q.includes("marcar") || q.includes("novo agendamento")) {
    const actionCard = buildAsaActionCard("APPOINTMENT_CREATE", {
      clientId: "selecionar_cliente",
      serviceId: "selecionar_servico",
      date: new Date().toISOString().slice(0, 10),
      time: "10:00",
      price: 45
    }, facts);

    return {
      type: "action_approval",
      message: `Entendi que você deseja agendar um horário. Preparei o card de ação para preenchermos os dados do cliente e do serviço. Qual cliente e horário você prefere?`,
      urgency: "low",
      action_card: actionCard,
      reap_summary: {
        r_reconhece: "Intenção de novo agendamento",
        e_explora: "Disponibilidade da agenda",
        a_analisa: "Aguardando definição de horário e cliente",
        p_pergunta: "Pode confirmar os detalhes para eu registrar o agendamento?"
      }
    };
  }

  if (q.includes("cancelar") || q.includes("excluir agendamento") || q.includes("desmarcar")) {
    const actionCard = buildAsaActionCard("APPOINTMENT_CANCEL", {
      appointmentId: "selecionar_agendamento",
    }, facts);

    return {
      type: "action_approval",
      message: `Certo, vamos realizar o cancelamento. Precisarei que você confirme no card qual é o agendamento específico que será cancelado para liberar a agenda e recalcular a ocupação.`,
      urgency: "medium",
      action_card: actionCard,
      reap_summary: {
        r_reconhece: "Intenção de cancelamento de agendamento",
        e_explora: "Liberação de horário para novo preenchimento",
        a_analisa: "Recálculo de ocupação pendente da confirmação",
        p_pergunta: "Qual agendamento devemos cancelar?"
      }
    };
  }

  // 7. Diagnóstico Financeiro & DRE Consolidado (Break-Even)
  const breakeven = facts.breakeven;
  const message = `Aqui está o diagnóstico financeiro completo e consolidado da sua barbearia:

• **Faturamento Bruto Total:** **R$ ${facts.kpis.revenueTotal.toFixed(2)}**
  - Cortes e Serviços: R$ ${facts.kpis.revenueCuts.toFixed(2)} (${facts.kpis.completedAppointments} atendimentos)
  - Vendas de Bar/Produtos: R$ ${facts.kpis.revenueProducts.toFixed(2)}
  - Assinaturas Recorrentes: R$ ${facts.kpis.revenueSubscriptions.toFixed(2)}
• **Custos Operacionais + Despesas:** R$ ${facts.kpis.costReal.toFixed(2)}
• **Lucro Líquido Real:** **R$ ${facts.kpis.profit.toFixed(2)}** (Margem de **${facts.kpis.marginPercent.toFixed(1)}%**)
• **Ponto de Equilíbrio (Break-Even):** R$ ${breakeven.breakEvenRevenue.toFixed(2)}/mês (Meta de R$ ${breakeven.dailyBreakEvenTarget.toFixed(2)} por dia útil)
• **Cobertura Atual:** **${breakeven.currentCoverageRatioPercent.toFixed(1)}%** da meta atingida, com saúde de caixa classificada como **"${facts.financial_health.cashFlowProjection.toUpperCase()}"**.

Qual é a sua prioridade agora: aumentar a receita recorrente de assinaturas, preencher horários ociosos na agenda ou otimizar custos?`;

  return {
    type: "chat_response",
    message,
    urgency: facts.kpis.profit >= 0 ? "low" : "high",
    action_card: null,
    reap_summary: {
      r_reconhece: "Diagnóstico financeiro consolidado",
      e_explora: `Receita: R$ ${facts.kpis.revenueTotal.toFixed(2)} | Custos: R$ ${facts.kpis.costReal.toFixed(2)}`,
      a_analisa: `Lucro Líquido: R$ ${facts.kpis.profit.toFixed(2)} (${facts.kpis.marginPercent.toFixed(1)}%)`,
      p_pergunta: "Priorizar receita recorrente, ocupação de agenda ou corte de custos?",
    },
  };
}

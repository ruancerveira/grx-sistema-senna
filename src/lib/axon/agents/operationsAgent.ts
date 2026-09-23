import "server-only";
import type { ActionCard, ActionType, BarberFactsSnapshot } from "@/lib/axon/types";
import { uid } from "@/lib/utils";

/**
 * AGENTE ESPECIALISTA OPERACIONAL A.S.A (OPERAÇÃO ONIPRESENTE)
 * Amplifica, Sistematiza e Automatiza a gestão.
 * Prepara ordens estruturadas para o backend sempre com aprovação Human-in-the-Loop.
 */
export function buildAsaActionCard(
  actionType: ActionType,
  params: Record<string, unknown>,
  _facts?: BarberFactsSnapshot,
): ActionCard {
  switch (actionType) {
    case "EXPENSE_CREATE": {
      const amount = Number(params.amount || 0);
      const desc = String(params.description || "Despesa Operacional");
      const kind = params.kind === "fixa" ? "fixa" : "variavel";
      const category = String(params.category || "Geral");

      return {
        title: `Lançar Despesa: R$ ${amount.toFixed(2)} (${desc})`,
        benefits_and_risks: `Benefício: Registra com exatidão no DRE sem mascarar o caixa da barbearia. Categoria: ${category} (${kind}).`,
        pending_operation: {
          module: "finance",
          operation_type: "CREATE",
          payload: {
            action_type: "EXPENSE_CREATE",
            amount,
            description: desc,
            kind,
            category,
            date: params.date || new Date().toISOString().slice(0, 10),
            recurring: Boolean(params.recurring),
          },
        },
      };
    }

    case "SERVICE_CREATE":
    case "SERVICE_UPDATE": {
      const name = String(params.name || "Novo Combo da Barbearia");
      const price = Number(params.price || 50);
      const durationMin = Number(params.durationMin || 45);
      const serviceId = String(params.serviceId || `combo_${uid()}`);

      return {
        title: `Cadastrar no Catálogo: ${name} (R$ ${price.toFixed(2)})`,
        benefits_and_risks: `Benefício: Disponibiliza o serviço no sistema e catálogo público para agendamento imediato com duração prevista de ${durationMin} min.`,
        pending_operation: {
          module: "menu",
          operation_type: actionType === "SERVICE_CREATE" ? "CREATE" : "UPDATE",
          payload: {
            action_type: actionType,
            serviceId,
            name,
            price,
            durationMin,
          },
        },
      };
    }

    case "PURCHASE_ORDER": {
      const prodName = String(params.productName || params.target_entity_id || "Insumo");
      const qty = Number(params.qty || params.quantity || 12);
      const estCost = Number(params.estimatedCost || params.estimated_total || 0);

      return {
        title: `Ordem de Compra: Reposição de ${prodName} (${qty} un)`,
        benefits_and_risks: `Benefício: Evita ruptura de estoque no atendimento. Risco: R$ ${estCost.toFixed(2)} alocados temporariamente em estoque.`,
        pending_operation: {
          module: "inventory",
          operation_type: "CREATE",
          payload: {
            action_type: "PURCHASE_ORDER",
            productId: params.productId || params.target_entity_id,
            productName: prodName,
            quantity: qty,
            qty,
            estimatedCost: estCost,
            estimated_total: estCost,
          },
        },
      };
    }

    case "APPOINTMENT_CANCEL": {
      const appointmentId = String(params.appointmentId || params.target_entity_id);
      const clientName = String(params.clientName || "Cliente");
      const time = String(params.time || "");

      return {
        title: `Liberar Horário na Agenda: ${clientName} (${time})`,
        benefits_and_risks: "Benefício: Libera imediatamente o slot no sistema para novos agendamentos sem duplicidade.",
        pending_operation: {
          module: "agenda",
          operation_type: "UPDATE",
          payload: {
            action_type: "APPOINTMENT_CANCEL",
            appointmentId,
            target_entity_id: appointmentId,
          },
        },
      };
    }

    case "APPOINTMENT_CREATE": {
      const clientId = String(params.clientId || params.client_id || "");
      const serviceId = String(params.serviceId || params.service_id || "");
      const date = String(params.date || "");
      const time = String(params.time || "");
      const price = Number(params.price || 0);

      return {
        title: `Novo Agendamento: ${date} às ${time}`,
        benefits_and_risks: "Benefício: Registra agendamento imediatamente garantindo receita e prevenindo choques de horário.",
        pending_operation: {
          module: "agenda",
          operation_type: "CREATE",
          payload: {
            action_type: "APPOINTMENT_CREATE",
            clientId,
            serviceId,
            date,
            time,
            price,
          },
        },
      };
    }

    case "CLIENT_UPDATE": {
      const clientId = String(params.clientId || params.target_entity_id);
      const clientName = String(params.clientName || "Cliente");
      const defaultPrice = Number(params.defaultPrice || 0);

      return {
        title: `Atualizar Cadastro de Cliente: ${clientName}`,
        benefits_and_risks: `Benefício: Registra preço padrão negociado de R$ ${defaultPrice.toFixed(2)} e notas estratégicas no perfil do cliente.`,
        pending_operation: {
          module: "clients",
          operation_type: "UPDATE",
          payload: {
            action_type: "CLIENT_UPDATE",
            clientId,
            clientName,
            defaultPrice,
            notes: params.notes,
          },
        },
      };
    }

    case "REENGAGE_CLIENTS": {
      const clientName = String(params.clientName || params.client_name || "Cliente");
      const phone = String(params.phone || "");
      const days = Number(params.daysSinceLastCut || params.days_inactive || 30);

      return {
        title: `Reengajamento Ativo WhatsApp: ${clientName}`,
        benefits_and_risks: `Benefício: Reativa cliente ausente há ${days} dias para blindar o LTV. Custo zero de publicidade paga.`,
        pending_operation: {
          module: "marketing",
          operation_type: "CREATE",
          payload: {
            action_type: "REENGAGE_CLIENTS",
            clientName,
            phone,
            daysSinceLastCut: days,
            suggestedMessage: params.suggestedMessage || `Olá ${clientName}! Sentimos sua falta na barbearia. Que tal renovar o corte esta semana?`,
          },
        },
      };
    }

    case "PROMO_CAMPAIGN":
    default: {
      const discount = Number(params.discount_pct || 15);
      const days = Array.isArray(params.targetDays) ? params.targetDays.join(", ") : "terças e quartas";

      return {
        title: `Campanha de Ocupação: Horários de ${days}`,
        benefits_and_risks: `Benefício: Preenche horários ociosos com incentivo controlado de ${discount}%, respeitando a margem mínima.`,
        pending_operation: {
          module: "marketing",
          operation_type: "CREATE",
          payload: {
            action_type: "PROMO_CAMPAIGN",
            discount_pct: discount,
            targetDays: params.targetDays || ["terça", "quarta"],
          },
        },
      };
    }
  }
}

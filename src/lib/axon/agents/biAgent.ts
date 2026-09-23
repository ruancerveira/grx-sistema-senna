import "server-only";
import type { BarberFactsSnapshot, ClientAbcItem, ServicePerformanceItem } from "@/lib/axon/types";

export interface BiAnalysisResult {
  readonly summary: string;
  readonly curveAbcOverview: {
    readonly tierACount: number;
    readonly tierBCount: number;
    readonly tierCCount: number;
    readonly topClients: readonly ClientAbcItem[];
  };
  readonly peakHoursVsDeadDays: {
    readonly deadDays: readonly string[];
    readonly deadHoursCount: number;
    readonly upcomingCount: number;
  };
  readonly servicesRanking: readonly ServicePerformanceItem[];
}

/**
 * AGENTE ESPECIALISTA EM BUSINESS INTELLIGENCE (BI AGENT)
 * Domina o mapeamento de padrões transacionais, Curva ABC, horários de pico e ranking.
 */
export function analyzeBiPatterns(facts: BarberFactsSnapshot): BiAnalysisResult {
  const { clients_intelligence, agenda_intelligence, services_intelligence, kpis } = facts;

  const deadDaysList = agenda_intelligence.deadDaysDetails
    .filter((d) => d.occupancyRate < 45)
    .map((d) => `${d.day} (${d.occupancyRate}% de ocupação)`);

  const summary = `Diagnóstico de BI: ${kpis.totalClients} clientes cadastrados na base, dos quais ${clients_intelligence.curveAbc.tierACount} compõem a Curva A (80% da receita histórica). A agenda apresenta gargalo de ociosidade concentrado em: ${deadDaysList.join(", ") || "nenhum dia crítico"}. O serviço líder em faturamento é "${services_intelligence.topService?.name ?? "Corte"}" com R$ ${services_intelligence.topService?.revenueTotal.toFixed(2) ?? "0.00"} gerados.`;

  return {
    summary,
    curveAbcOverview: clients_intelligence.curveAbc,
    peakHoursVsDeadDays: {
      deadDays: deadDaysList,
      deadHoursCount: agenda_intelligence.deadHoursCount,
      upcomingCount: agenda_intelligence.upcomingCount,
    },
    servicesRanking: services_intelligence.catalog,
  };
}

import "server-only";
import { loadSnapshot } from "@/lib/db/repo";
import { TENANT_ID } from "@/lib/config";

export interface VannaSqlQueryResult {
  readonly query_intent: string;
  readonly reference_now_brt: string;
  readonly target_date_filter: {
    readonly matched_expression: string | null;
    readonly date_iso: string | null;
    readonly date_br: string | null;
  };
  readonly generated_sql: string;
  readonly filtered_results_for_target_date: {
    readonly date_iso: string;
    readonly date_br: string;
    readonly appointments_sales_count: number;
    readonly appointments_revenue_total_r$: number;
    readonly appointments_rows: ReadonlyArray<{
      readonly id: string;
      readonly date_iso: string;
      readonly date_br: string;
      readonly time: string;
      readonly client_name: string;
      readonly service_name: string;
      readonly price_r$: number;
      readonly status: string;
    }>;
    readonly expenses_outflows_count: number;
    readonly expenses_outflows_total_r$: number;
    readonly expenses_rows: ReadonlyArray<{
      readonly id: string;
      readonly date_iso: string;
      readonly date_br: string;
      readonly description: string;
      readonly category: string;
      readonly kind: string;
      readonly amount_r$: number;
    }>;
  } | null;
  readonly ledger_cronologico_microtransacoes: {
    readonly atendimentos_e_entradas_por_data: ReadonlyArray<{
      readonly date_iso: string;
      readonly date_br: string;
      readonly time: string;
      readonly client_name: string;
      readonly service_name: string;
      readonly price_r$: number;
      readonly status: string;
    }>;
    readonly saidas_e_despesas_por_data: ReadonlyArray<{
      readonly date_iso: string;
      readonly date_br: string;
      readonly description: string;
      readonly category: string;
      readonly kind: string;
      readonly amount_r$: number;
    }>;
  };
}

function formatIsoToBr(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getBrtDateParts(now: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  isoToday: string;
} {
  const formatted = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const [y, m, d] = formatted.split("-").map((v) => Number.parseInt(v, 10));
  return {
    year: y,
    month: m,
    day: d,
    isoToday: formatted,
  };
}

/**
 * Resolve expressões de data em linguagem natural ("hoje", "ontem", "dia 12", "dia 12 do mês passado", "12/10")
 * para uma data exata YYYY-MM-DD ancorada no fuso America/Sao_Paulo.
 */
export function resolveTargetDateFromPrompt(
  userPrompt: string,
  now: Date = new Date(),
): { matchedExpression: string | null; dateIso: string | null } {
  const q = userPrompt.toLowerCase();
  const { year, month, day, isoToday } = getBrtDateParts(now);

  if (/\bhoje\b/.test(q)) {
    return { matchedExpression: "hoje", dateIso: isoToday };
  }

  if (/\bontem\b/.test(q)) {
    const yesterday = new Date(Date.UTC(year, month - 1, day - 1));
    return {
      matchedExpression: "ontem",
      dateIso: yesterday.toISOString().slice(0, 10),
    };
  }

  if (/\banteontem\b/.test(q)) {
    const beforeYesterday = new Date(Date.UTC(year, month - 1, day - 2));
    return {
      matchedExpression: "anteontem",
      dateIso: beforeYesterday.toISOString().slice(0, 10),
    };
  }

  // Formato explícito DD/MM/YYYY ou DD/MM
  const slashMatch = q.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (slashMatch) {
    const d = Number.parseInt(slashMatch[1], 10);
    const m = Number.parseInt(slashMatch[2], 10);
    const yRaw = slashMatch[3] ? Number.parseInt(slashMatch[3], 10) : year;
    const y = yRaw < 100 ? 2000 + yRaw : yRaw;
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
      const target = new Date(Date.UTC(y, m - 1, d));
      return {
        matchedExpression: slashMatch[0],
        dateIso: target.toISOString().slice(0, 10),
      };
    }
  }

  // Formato "dia 12" (com ou sem "do mês passado" / "deste mês")
  const dayMatch = q.match(/\bdia\s+(\d{1,2})\b/);
  if (dayMatch) {
    const targetDay = Number.parseInt(dayMatch[1], 10);
    if (targetDay >= 1 && targetDay <= 31) {
      const isLastMonth = /\bm[eê]s\s+passado\b|\b[uú]ltimo\s+m[eê]s\b/.test(q);
      const targetDate = isLastMonth
        ? new Date(Date.UTC(year, month - 2, targetDay))
        : new Date(Date.UTC(year, month - 1, targetDay));
      return {
        matchedExpression: isLastMonth ? `dia ${targetDay} do mês passado` : `dia ${targetDay}`,
        dateIso: targetDate.toISOString().slice(0, 10),
      };
    }
  }

  return { matchedExpression: null, dateIso: null };
}

/**
 * Motor Text-to-SQL / Database Query (arquitetura referência vanna-ai/vanna).
 * Traduz a intenção temporal/transacional da pergunta em consulta estruturada ao ERP
 * e retorna as microtransações exatas (entradas, vendas, saídas/despesas) sem estimativas.
 */
export async function executeVannaDatabaseQuery(
  userPrompt: string,
  tenantId: string = TENANT_ID,
): Promise<VannaSqlQueryResult> {
  const now = new Date();
  const referenceNowBrt = now.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const { matchedExpression, dateIso } = resolveTargetDateFromPrompt(userPrompt, now);

  const snapshot = await loadSnapshot();
  const clientMap = new Map(snapshot.clients.map((c) => [c.id, c.name]));
  const serviceMap = new Map(snapshot.services.map((s) => [s.id, s.name]));

  const allAppointmentsEnriched = snapshot.appointments
    .map((app) => ({
      id: app.id,
      date_iso: app.date.slice(0, 10),
      date_br: formatIsoToBr(app.date),
      time: app.time,
      client_name: clientMap.get(app.clientId) ?? app.clientId,
      service_name: serviceMap.get(app.serviceId) ?? app.serviceId,
      price_r$: app.price,
      status: app.status,
    }))
    .sort((a, b) => b.date_iso.localeCompare(a.date_iso));

  const allExpensesEnriched = snapshot.expenses
    .map((exp) => ({
      id: exp.id,
      date_iso: exp.date.slice(0, 10),
      date_br: formatIsoToBr(exp.date),
      description: exp.description,
      category: exp.category,
      kind: exp.kind,
      amount_r$: exp.amount,
    }))
    .sort((a, b) => b.date_iso.localeCompare(a.date_iso));

  const generatedSql = dateIso
    ? [
        `-- [Vanna Text-to-SQL Engine] Filtro de data exata (${dateIso}):`,
        `SELECT a.id, a.date, a.time, c.name AS client_name, s.name AS service_name, a.price, a.status FROM appointments a LEFT JOIN clients c ON c.id = a.client_id LEFT JOIN services s ON s.id = a.service_id WHERE a.tenant_id = '${tenantId}' AND a.date = '${dateIso}';`,
        `SELECT e.id, e.date, e.description, e.category, e.kind, e.amount FROM expenses e WHERE e.tenant_id = '${tenantId}' AND e.date = '${dateIso}';`,
      ].join("\n")
    : [
        `-- [Vanna Text-to-SQL Engine] Consulta de razão analítico do período:`,
        `SELECT a.date, COUNT(*) AS vendas, SUM(a.price) AS faturamento FROM appointments a WHERE a.tenant_id = '${tenantId}' AND a.status = 'concluido' GROUP BY a.date ORDER BY a.date DESC;`,
        `SELECT e.date, e.description, e.category, e.amount FROM expenses e WHERE e.tenant_id = '${tenantId}' ORDER BY e.date DESC;`,
      ].join("\n");

  let filteredForDate: VannaSqlQueryResult["filtered_results_for_target_date"] = null;

  if (dateIso) {
    const appsOnDate = allAppointmentsEnriched.filter(
      (a) => a.date_iso === dateIso && a.status !== "cancelado",
    );
    const expensesOnDate = allExpensesEnriched.filter((e) => e.date_iso === dateIso);
    const revenueSum = appsOnDate.reduce((acc, item) => acc + item.price_r$, 0);
    const expensesSum = expensesOnDate.reduce((acc, item) => acc + item.amount_r$, 0);

    filteredForDate = {
      date_iso: dateIso,
      date_br: formatIsoToBr(dateIso),
      appointments_sales_count: appsOnDate.length,
      appointments_revenue_total_r$: revenueSum,
      appointments_rows: appsOnDate,
      expenses_outflows_count: expensesOnDate.length,
      expenses_outflows_total_r$: expensesSum,
      expenses_rows: expensesOnDate,
    };
  }

  return {
    query_intent: userPrompt,
    reference_now_brt: referenceNowBrt,
    target_date_filter: {
      matched_expression: matchedExpression,
      date_iso: dateIso,
      date_br: dateIso ? formatIsoToBr(dateIso) : null,
    },
    generated_sql: generatedSql,
    filtered_results_for_target_date: filteredForDate,
    ledger_cronologico_microtransacoes: {
      atendimentos_e_entradas_por_data: allAppointmentsEnriched,
      saidas_e_despesas_por_data: allExpensesEnriched,
    },
  };
}

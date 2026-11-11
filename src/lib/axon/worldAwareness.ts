import "server-only";

export interface RealTimeWorldContext {
  readonly currentTimeFormatted: string;
  readonly currentDateFormatted: string;
  readonly weekdayPtBr: string;
  readonly dayPeriod: "madrugada" | "manhã" | "tarde" | "noite";
  readonly timezone: string;
  readonly isoTimestamp: string;
  readonly daysRemainingInMonth: number;
  readonly commercialSeasonalityHint: string;
  readonly liveExternalData?: Record<string, unknown> | null;
}

/**
 * Calcula o contexto temporal, calendário comercial e sazonalidade em tempo real (Fuso de Brasília).
 */
export function buildTemporalContext(now: Date = new Date()): Omit<RealTimeWorldContext, "liveExternalData"> {
  const timeZone = "America/Sao_Paulo";

  const currentTimeFormatted = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(now);

  const currentDateFormatted = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(now);

  const weekdayPtBr = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    weekday: "long",
  }).format(now);

  const hourStr = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    hour: "2-digit",
    hour12: false,
  }).format(now);
  const hour = Number.parseInt(hourStr, 10) || now.getHours();

  const dayPeriod: "madrugada" | "manhã" | "tarde" | "noite" =
    hour < 5 ? "madrugada" : hour < 12 ? "manhã" : hour < 18 ? "tarde" : "noite";

  const year = now.getFullYear();
  const month = now.getMonth();
  const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
  const daysRemainingInMonth = Math.max(0, lastDayOfMonth - now.getDate());

  const dayOfMonth = now.getDate();
  let commercialSeasonalityHint = "Meio de mês comercial (foco em retenção, recorrência e preenchimento de agenda).";
  if (dayOfMonth <= 10) {
    commercialSeasonalityHint =
      "Início de mês / período de recebimento de salários (quinto dia útil): momento de maior liquidez dos clientes para venda de combos, planos de assinatura e produtos de bar/barbearia.";
  } else if (dayOfMonth >= 24) {
    commercialSeasonalityHint =
      "Reta final de fechamento de mês: foco em bater o Ponto de Equilíbrio (Break-Even), reativar clientes ausentes há >30 dias e girar estoque parado.";
  }

  return {
    currentTimeFormatted,
    currentDateFormatted,
    weekdayPtBr,
    dayPeriod,
    timezone: "America/Sao_Paulo (Horário de Brasília - BRT/UTC-3)",
    isoTimestamp: now.toISOString(),
    daysRemainingInMonth,
    commercialSeasonalityHint,
  };
}

/**
 * Detecta se a pergunta do usuário pede dados externos em tempo real (cotações, câmbio, clima, etc.)
 * e busca com timeout curto (1.8s) para não degradar a latência do chat.
 */
export async function fetchLiveWorldFactsIfNeeded(
  userPrompt: string,
): Promise<Record<string, unknown> | null> {
  const q = userPrompt.toLowerCase();
  const liveFacts: Record<string, unknown> = {};

  const wantsCurrencyOrEconomy =
    /\b(d[oó]lar|euro|bitcoin|btc|c[aâ]mbio|cotac[aã]o|moeda|selic|economia)\b/i.test(q);
  const wantsWeather =
    /\b(clima|tempo|chuva|temperatura|previs[aã]o do tempo|frio|calor)\b/i.test(q);

  const tasks: Array<Promise<void>> = [];

  if (wantsCurrencyOrEconomy) {
    tasks.push(
      (async () => {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 1800);
          const res = await fetch(
            "https://economia.awesomeapi.com.br/last/USD-BRL,EUR-BRL,BTC-BRL",
            { signal: controller.signal },
          );
          clearTimeout(timer);
          if (res.ok) {
            const data = (await res.json()) as Record<
              string,
              { name?: string; bid?: string; pctChange?: string }
            >;
            liveFacts.cotacoes_tempo_real = {
              dolar_brl: data.USDBRL ? `R$ ${Number(data.USDBRL.bid).toFixed(2)} (${data.USDBRL.pctChange}%)` : undefined,
              euro_brl: data.EURBRL ? `R$ ${Number(data.EURBRL.bid).toFixed(2)} (${data.EURBRL.pctChange}%)` : undefined,
              bitcoin_brl: data.BTCBRL ? `R$ ${Number(data.BTCBRL.bid).toLocaleString("pt-BR")}` : undefined,
            };
          }
        } catch {
          // Ignora falha de rede externa
        }
      })(),
    );
  }

  if (wantsWeather) {
    tasks.push(
      (async () => {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 1800);
          const res = await fetch(
            "https://api.open-meteo.com/v1/forecast?latitude=-23.5505&longitude=-46.6333&current=temperature_2m,relative_humidity_2m,precipitation&timezone=America%2FSao_Paulo",
            { signal: controller.signal },
          );
          clearTimeout(timer);
          if (res.ok) {
            const data = (await res.json()) as {
              current?: {
                temperature_2m?: number;
                relative_humidity_2m?: number;
                precipitation?: number;
              };
            };
            if (data.current) {
              liveFacts.clima_atual_referencia_sp = {
                temperatura_c: `${data.current.temperature_2m}°C`,
                umidade_pct: `${data.current.relative_humidity_2m}%`,
                precipitacao_mm: data.current.precipitation,
              };
            }
          }
        } catch {
          // Ignora falha de rede externa
        }
      })(),
    );
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }

  return Object.keys(liveFacts).length > 0 ? liveFacts : null;
}

/**
 * Monta o pacote completo de Consciência de Mundo + Tempo Real.
 */
export async function buildRealTimeWorldContext(
  userPrompt: string,
): Promise<RealTimeWorldContext> {
  const temporal = buildTemporalContext(new Date());
  const liveExternalData = await fetchLiveWorldFactsIfNeeded(userPrompt);
  return {
    ...temporal,
    liveExternalData,
  };
}

/** Utilitários puros compartilhados por toda a aplicação. */

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function formatBRL(value: number): string {
  return brl.format(value);
}

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const BRAZIL_TIMEZONE = "America/Sao_Paulo";

interface BrazilDateTimeParts {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
}

export function getBrazilDateTimeParts(now: Date = new Date()): BrazilDateTimeParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: BRAZIL_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  let year = "";
  let month = "";
  let day = "";
  let hour = "00";
  let minute = "00";

  for (const part of parts) {
    if (part.type === "year") year = part.value;
    else if (part.type === "month") month = part.value;
    else if (part.type === "day") day = part.value;
    else if (part.type === "hour") {
      // Formatter en-US pode retornar 24 para meia-noite em alguns ambientes
      hour = part.value === "24" ? "00" : part.value.padStart(2, "0");
    } else if (part.type === "minute") {
      minute = part.value.padStart(2, "0");
    }
  }

  return { year, month, day, hour, minute };
}

/** Retorna yyyy-MM-dd no fuso oficial do Brasil (America/Sao_Paulo). */
export function toISODate(date: Date): string {
  const { year, month, day } = getBrazilDateTimeParts(date);
  return `${year}-${month}-${day}`;
}

export function todayISO(now: Date = new Date()): string {
  return toISODate(now);
}

export function tomorrowISO(now: Date = new Date()): string {
  const parts = getBrazilDateTimeParts(now);
  const d = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
  d.setUTCDate(d.getUTCDate() + 1);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Chave de mês yyyy-MM a partir de uma data ISO yyyy-MM-dd. */
export function monthKeyOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export function currentMonthKey(): string {
  return todayISO().slice(0, 7);
}

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const;

/** "2026-08" -> "Agosto 2026" */
export function formatMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split("-");
  const index = Number(month) - 1;
  const name = MONTH_NAMES[index] ?? monthKey;
  return `${name} ${year}`;
}

/** "2026-08-13" -> "13/08/2026" */
export function formatISODate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

/** Desloca uma chave de mês em N meses (delta pode ser negativo). */
export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const date = new Date(y, m - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** Timestamp ISO completo do momento atual. */
export function nowISO(): string {
  return new Date().toISOString();
}

/** Horário ainda não passou no fuso oficial do Brasil (America/Sao_Paulo). */
export function isFutureSlot(date: string, time: string, now: Date = new Date()): boolean {
  const { year, month, day, hour, minute } = getBrazilDateTimeParts(now);
  const today = `${year}-${month}-${day}`;
  if (date > today) return true;
  if (date < today) return false;
  const currentHM = `${hour}:${minute}`;
  return time > currentHM;
}

/** "2026-08-13T18:00:00.000Z" -> "13/08/2026 15:00" (fuso local) */
export function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString("pt-BR");
  const time = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `${date} ${time}`;
}

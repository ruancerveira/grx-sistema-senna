import { getBrazilDateTimeParts } from "./utils";

export const BRAZIL_TIMEZONE = "America/Sao_Paulo";

export interface StrictWeekRange {
  /** Início da semana: Segunda-feira (yyyy-MM-dd) */
  startIso: string;
  /** Fim da semana: Domingo (yyyy-MM-dd) */
  endIso: string;
  /** Data/Hora ISO com offset brasileiro para o início exato (00:00:00) */
  startDateTimeIso: string;
  /** Data/Hora ISO com offset brasileiro para o final exato (23:59:59) */
  endDateTimeIso: string;
}

/**
 * Retorna o intervalo estrito de Segunda-feira (00:00:00) a Domingo (23:59:59)
 * no fuso horário oficial 'America/Sao_Paulo' a partir de uma data de referência (ou hoje).
 */
export function getStrictWeekRange(referenceDate?: Date | string): StrictWeekRange {
  let refYear: number;
  let refMonth: number;
  let refDay: number;

  if (typeof referenceDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(referenceDate)) {
    const [y, m, d] = referenceDate.slice(0, 10).split("-").map(Number);
    refYear = y;
    refMonth = m;
    refDay = d;
  } else {
    const d = referenceDate instanceof Date ? referenceDate : new Date();
    const parts = getBrazilDateTimeParts(d);
    refYear = Number(parts.year);
    refMonth = Number(parts.month);
    refDay = Number(parts.day);
  }

  // Cria a data no meio-dia UTC para evitar problemas de drift de fuso
  const dateObj = new Date(Date.UTC(refYear, refMonth - 1, refDay, 12, 0, 0));
  const dayOfWeek = dateObj.getUTCDay(); // 0 = Domingo, 1 = Segunda, ..., 6 = Sábado

  // Segunda-feira = início (offset para segunda)
  // Se domingo (0), volta 6 dias. Senão, volta (dayOfWeek - 1) dias.
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const mondayObj = new Date(dateObj);
  mondayObj.setUTCDate(dateObj.getUTCDate() + diffToMonday);

  // Domingo = fim (+6 dias a partir de segunda)
  const sundayObj = new Date(mondayObj);
  sundayObj.setUTCDate(mondayObj.getUTCDate() + 6);

  const formatUtcIso = (d: Date): string => {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  const startIso = formatUtcIso(mondayObj);
  const endIso = formatUtcIso(sundayObj);

  return {
    startIso,
    endIso,
    startDateTimeIso: `${startIso}T00:00:00-03:00`,
    endDateTimeIso: `${endIso}T23:59:59-03:00`,
  };
}

/**
 * Valida se uma data ISO (yyyy-MM-dd) pertence à semana fiscal corrente (Segunda a Domingo).
 */
export function isDateInFiscalWeek(dateIso: string, referenceDate?: Date | string): boolean {
  const { startIso, endIso } = getStrictWeekRange(referenceDate);
  const target = dateIso.slice(0, 10);
  return target >= startIso && target <= endIso;
}

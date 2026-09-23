import { AGENDA_CONFIG } from "@/lib/agenda/config";
import { parseISODate, shiftISODate } from "@/lib/agenda/time";
import { toISODate, todayISO } from "@/lib/utils";

export const WEEKDAY_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"] as const;
export const WEEKDAY_LONG = [
  "domingo",
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
] as const;

const MONTH_SHORT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
] as const;

export interface WeekDay {
  iso: string;
  dayNumber: number;
  weekdayIndex: number;
  weekdayShort: (typeof WEEKDAY_SHORT)[number];
  weekdayLong: (typeof WEEKDAY_LONG)[number];
  isToday: boolean;
}

export function startOfWeekMonday(iso: string): string {
  const date = parseISODate(iso);
  const weekday = date.getDay();
  const offset = weekday === 0 ? -6 : AGENDA_CONFIG.weekStartsOn - weekday;
  date.setDate(date.getDate() + offset);
  return toISODate(date);
}

export function buildWeekDays(anchorIso: string, today: string = todayISO()): WeekDay[] {
  const monday = startOfWeekMonday(anchorIso);
  return Array.from({ length: AGENDA_CONFIG.weekLength }, (_, index) => {
    const iso = shiftISODate(monday, index);
    const date = parseISODate(iso);
    const weekdayIndex = date.getDay();
    return {
      iso,
      dayNumber: date.getDate(),
      weekdayIndex,
      weekdayShort: WEEKDAY_SHORT[weekdayIndex],
      weekdayLong: WEEKDAY_LONG[weekdayIndex],
      isToday: iso === today,
    };
  });
}

export function shiftWeek(anchorIso: string, deltaWeeks: number): string {
  return shiftISODate(startOfWeekMonday(anchorIso), deltaWeeks * AGENDA_CONFIG.weekLength);
}

export function formatWeekRange(days: WeekDay[]): string {
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) return "";
  const start = parseISODate(first.iso);
  const end = parseISODate(last.iso);
  const startLabel = `${first.dayNumber} ${MONTH_SHORT[start.getMonth()]}`;
  const endLabel = `${last.dayNumber} ${MONTH_SHORT[end.getMonth()]}`;
  return `${startLabel} – ${endLabel}`;
}

export function isSameWeek(isoA: string, isoB: string): boolean {
  return startOfWeekMonday(isoA) === startOfWeekMonday(isoB);
}

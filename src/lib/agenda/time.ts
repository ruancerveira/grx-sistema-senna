import { AGENDA_CONFIG } from "@/lib/agenda/config";
import { toISODate } from "@/lib/utils";

export function parseISODate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function minutesToTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function addMinutesToTime(time: string, minutes: number): string {
  return minutesToTime(timeToMinutes(time) + minutes);
}

export function buildTimeSlots(
  openTime: string = AGENDA_CONFIG.openTime,
  closeTime: string = AGENDA_CONFIG.closeTime,
  slotMinutes: number = AGENDA_CONFIG.slotMinutes,
): string[] {
  const start = timeToMinutes(openTime);
  const end = timeToMinutes(closeTime);
  const slots: string[] = [];
  for (let cursor = start; cursor < end; cursor += slotMinutes) {
    slots.push(minutesToTime(cursor));
  }
  return slots;
}

export function slotsNeeded(durationMin: number, slotMinutes: number = AGENDA_CONFIG.slotMinutes): number {
  return Math.max(1, Math.ceil(durationMin / slotMinutes));
}

export function isWithinBusinessHours(
  time: string,
  durationMin: number,
  openTime: string = AGENDA_CONFIG.openTime,
  closeTime: string = AGENDA_CONFIG.closeTime,
): boolean {
  const start = timeToMinutes(time);
  const end = start + durationMin;
  return start >= timeToMinutes(openTime) && end <= timeToMinutes(closeTime);
}

export function shiftISODate(iso: string, deltaDays: number): string {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + deltaDays);
  return toISODate(date);
}

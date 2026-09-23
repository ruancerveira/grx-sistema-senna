import { AGENDA_CONFIG } from "@/lib/agenda/config";
import {
  addMinutesToTime,
  buildTimeSlots,
  isWithinBusinessHours,
  slotsNeeded,
  timeToMinutes,
} from "@/lib/agenda/time";
import type { Appointment, ID, Service } from "@/lib/types";

export type SlotCheck = { ok: true } | { ok: false; error: string };

export interface TimeInterval {
  start: number;
  end: number;
}

/** Campos suficientes para conflito de horário — sem nome, telefone, notas ou preço. */
export type SlotOccupancy = Pick<Appointment, "id" | "date" | "time" | "serviceId" | "status">;

export type TimelineItem =
  | { kind: "free"; start: string; end: string }
  | {
      kind: "busy";
      start: string;
      end: string;
      appointment: Appointment;
      spanSlots: number;
    }
  | {
      kind: "closure";
      start: string;
      end: string;
      spanSlots: number;
      reason: string | null;
    };

/** Grade pública: ocupado sem payload de agendamento. */
export type PublicTimelineItem =
  | { kind: "free"; start: string; end: string }
  | { kind: "busy"; start: string; end: string; spanSlots: number }
  | { kind: "closure"; start: string; end: string; spanSlots: number; reason: string | null };

type DayBlock<T extends SlotOccupancy> =
  | { kind: "free"; start: string; end: string }
  | { kind: "busy"; start: string; end: string; spanSlots: number; record: T }
  | { kind: "closure"; start: string; end: string; spanSlots: number; reason: string | null };

const BLOCKING_STATUS: ReadonlySet<Appointment["status"]> = new Set([
  "agendado",
  "confirmado",
  "concluido",
]);

export function toSlotOccupancy(appointment: Appointment): SlotOccupancy {
  return {
    id: appointment.id,
    date: appointment.date,
    time: appointment.time,
    serviceId: appointment.serviceId,
    status: appointment.status,
  };
}

export function isBlockingAppointment(appointment: SlotOccupancy): boolean {
  return BLOCKING_STATUS.has(appointment.status);
}

export function resolveDuration(serviceId: ID, services: Service[]): number | null {
  const service = services.find((item) => item.id === serviceId);
  return service?.durationMin ?? null;
}

export function toInterval(time: string, durationMin: number): TimeInterval {
  const start = timeToMinutes(time);
  return { start, end: start + durationMin };
}

export function intervalsOverlap(left: TimeInterval, right: TimeInterval): boolean {
  return left.start < right.end && right.start < left.end;
}

export function activeAppointmentsOnDate<T extends SlotOccupancy>(
  date: string,
  appointments: T[],
  ignoreAppointmentId?: ID,
): T[] {
  return appointments.filter((appointment) => {
    if (appointment.date !== date) return false;
    if (!isBlockingAppointment(appointment)) return false;
    if (ignoreAppointmentId !== undefined && appointment.id === ignoreAppointmentId) {
      return false;
    }
    return true;
  });
}

export function appointmentInterval(
  appointment: SlotOccupancy,
  services: Service[],
): TimeInterval | null {
  const durationMin = resolveDuration(appointment.serviceId, services);
  if (durationMin === null) return null;
  return toInterval(appointment.time, durationMin);
}

export function canStartServiceAt(params: {
  date: string;
  time: string;
  durationMin: number;
  appointments: SlotOccupancy[];
  services: Service[];
  ignoreAppointmentId?: ID;
  closures?: import("@/lib/types").AgendaClosure[];
}): SlotCheck {
  if (!isWithinBusinessHours(params.time, params.durationMin)) {
    return {
      ok: false,
      error: `Horário fora do expediente (${AGENDA_CONFIG.openTime}–${AGENDA_CONFIG.closeTime}).`,
    };
  }

  const candidate = toInterval(params.time, params.durationMin);

  // Verificação de fechamentos
  if (params.closures) {
    for (const closure of params.closures) {
      if (closure.date === params.date) {
        const closureStart = timeToMinutes(closure.startTime);
        const closureEnd = timeToMinutes(closure.endTime);
        if (intervalsOverlap(candidate, { start: closureStart, end: closureEnd })) {
          return { ok: false, error: "Este horário está bloqueado pelo gestor." };
        }
      }
    }
  }

  const occupied = activeAppointmentsOnDate(
    params.date,
    params.appointments,
    params.ignoreAppointmentId,
  );

  for (const appointment of occupied) {
    const interval = appointmentInterval(appointment, params.services);
    if (interval !== null && intervalsOverlap(candidate, interval)) {
      return { ok: false, error: "Esse horário já está ocupado." };
    }
  }

  return { ok: true };
}

export function listAvailableStarts(params: {
  date: string;
  durationMin: number;
  appointments: SlotOccupancy[];
  services: Service[];
  ignoreAppointmentId?: ID;
  closures?: import("@/lib/types").AgendaClosure[];
}): string[] {
  return buildTimeSlots().filter((time) => {
    const check = canStartServiceAt({ ...params, time });
    return check.ok;
  });
}

export function countDayAppointments(date: string, appointments: SlotOccupancy[]): number {
  return activeAppointmentsOnDate(date, appointments).length;
}

function sortByTime(left: SlotOccupancy, right: SlotOccupancy): number {
  return left.time.localeCompare(right.time);
}

function collectDayBlocks<T extends SlotOccupancy>(
  date: string,
  occupancy: T[],
  services: Service[],
  closures?: import("@/lib/types").AgendaClosure[],
): DayBlock<T>[] {
  const slots = buildTimeSlots();
  const occupied = activeAppointmentsOnDate(date, occupancy).slice().sort(sortByTime);
  const todaysClosures = closures?.filter(c => c.date === date) || [];
  const consumed = new Set<string>();
  const items: DayBlock<T>[] = [];

  for (const slot of slots) {
    if (consumed.has(slot)) continue;

    const slotMinutes = timeToMinutes(slot);

    // Check if slot falls into any closure
    const closure = todaysClosures.find(c => {
      const cStart = timeToMinutes(c.startTime);
      const cEnd = timeToMinutes(c.endTime);
      return slotMinutes >= cStart && slotMinutes < cEnd;
    });

    if (closure) {
      // Calculamos o tamanho visual do bloqueio em slots de 30min
      const cStart = timeToMinutes(closure.startTime);
      const cEnd = timeToMinutes(closure.endTime);
      // SpanSlots depends on how many slots it covers from this point on
      const remainingMinutes = cEnd - slotMinutes;
      const span = Math.ceil(remainingMinutes / AGENDA_CONFIG.slotMinutes);
      
      const end = addMinutesToTime(slot, span * AGENDA_CONFIG.slotMinutes);
      markConsumedSlots(slots, slot, span, consumed);
      items.push({ kind: "closure", start: slot, end, spanSlots: span, reason: closure.reason });
      continue;
    }

    const starting = occupied.find((appointment) => appointment.time === slot);
    if (starting) {
      const durationMin = resolveDuration(starting.serviceId, services) ?? AGENDA_CONFIG.slotMinutes;
      const span = slotsNeeded(durationMin);
      const end = addMinutesToTime(slot, durationMin);
      markConsumedSlots(slots, slot, span, consumed);
      items.push({ kind: "busy", start: slot, end, spanSlots: span, record: starting });
      continue;
    }

    items.push({
      kind: "free",
      start: slot,
      end: addMinutesToTime(slot, AGENDA_CONFIG.slotMinutes),
    });
  }

  return items;
}

export function buildDayTimeline(
  date: string,
  appointments: Appointment[],
  services: Service[],
  closures?: import("@/lib/types").AgendaClosure[],
): TimelineItem[] {
  return collectDayBlocks(date, appointments, services, closures).map((block) => {
    if (block.kind === "free") {
      return { kind: "free", start: block.start, end: block.end };
    }
    if (block.kind === "closure") {
      return { kind: "closure", start: block.start, end: block.end, spanSlots: block.spanSlots, reason: block.reason };
    }
    return {
      kind: "busy",
      start: block.start,
      end: block.end,
      spanSlots: block.spanSlots,
      appointment: block.record,
    };
  });
}

export function buildPublicDayTimeline(
  date: string,
  occupancy: SlotOccupancy[],
  services: Service[],
  closures?: import("@/lib/types").AgendaClosure[],
): PublicTimelineItem[] {
  return collectDayBlocks(date, occupancy, services, closures).map((block) => {
    if (block.kind === "free") {
      return { kind: "free", start: block.start, end: block.end };
    }
    if (block.kind === "closure") {
      return { kind: "closure", start: block.start, end: block.end, spanSlots: block.spanSlots, reason: block.reason };
    }
    return {
      kind: "busy",
      start: block.start,
      end: block.end,
      spanSlots: block.spanSlots,
    };
  });
}

function markConsumedSlots(
  slots: string[],
  start: string,
  span: number,
  consumed: Set<string>,
): void {
  const startIndex = slots.indexOf(start);
  if (startIndex < 0) return;
  for (let offset = 1; offset < span; offset += 1) {
    const next = slots[startIndex + offset];
    if (next) consumed.add(next);
  }
}

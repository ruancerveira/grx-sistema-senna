/**
 * Motor da agenda — puro, sem React.
 * A tela admin e a futura tela pública de booking devem importar daqui.
 *
 * Fluxo previsto da tela pública:
 * 1. buildWeekDays(today) → filtro "10 seg / 11 ter / …"
 * 2. listAvailableStarts({ date, durationMin, appointments, services })
 * 3. canStartServiceAt(...) antes de persistir
 */
export { AGENDA_CONFIG, SERVICE_DURATION_MIN } from "@/lib/agenda/config";
export type { AgendaConfig, ServiceDurationKey } from "@/lib/agenda/config";

export {
  addMinutesToTime,
  buildTimeSlots,
  isWithinBusinessHours,
  minutesToTime,
  parseISODate,
  shiftISODate,
  slotsNeeded,
  timeToMinutes,
} from "@/lib/agenda/time";

export {
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
  buildWeekDays,
  formatWeekRange,
  isSameWeek,
  shiftWeek,
  startOfWeekMonday,
} from "@/lib/agenda/week";
export type { WeekDay } from "@/lib/agenda/week";

export {
  activeAppointmentsOnDate,
  appointmentInterval,
  buildDayTimeline,
  buildPublicDayTimeline,
  canStartServiceAt,
  countDayAppointments,
  isBlockingAppointment,
  listAvailableStarts,
  resolveDuration,
  toSlotOccupancy,
} from "@/lib/agenda/occupancy";
export type {
  PublicTimelineItem,
  SlotCheck,
  SlotOccupancy,
  TimeInterval,
  TimelineItem,
} from "@/lib/agenda/occupancy";

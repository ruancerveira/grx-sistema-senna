/**
 * Contrato operacional da agenda.
 * Fonte única para a tela admin e para a futura tela pública de booking.
 * Trocar expediente ou o tamanho do slot aqui reflete nas duas UIs.
 */
export const AGENDA_CONFIG = {
  /** Semana de 7 dias começando na segunda (seg → dom). */
  weekLength: 7,
  /** 0 = domingo, 1 = segunda. */
  weekStartsOn: 1,
  openTime: "09:00",
  closeTime: "21:00",
  /** Grade base: corte e corte+sobrancelha cabem em 1 slot. */
  slotMinutes: 30,
} as const;

export type AgendaConfig = typeof AGENDA_CONFIG;

/**
 * Durações oficiais de atendimento (minutos).
 * Barba no combo estende o bloco para 60 min; sobrancelha sozinha não.
 */
export const SERVICE_DURATION_MIN = {
  corte: 30,
  corteBarba: 60,
  corteSobrancelha: 30,
  corteSobrancelhaBarba: 60,
  barba: 30,
  sobrancelha: 30,
  luzes: 120,
} as const;

export type ServiceDurationKey = keyof typeof SERVICE_DURATION_MIN;

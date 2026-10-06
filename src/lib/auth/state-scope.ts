import type { Appointment, Plan, Service, Expense, Client } from "@/lib/types";

export interface SnapshotLike {
  appointments?: Appointment[];
  occupancy?: Array<{ barberId?: string; [key: string]: unknown }>;
  plans?: Plan[];
  services?: Service[];
  expenses?: Expense[];
  audit?: unknown[];
  clients?: Client[];
}

/**
 * Identificador do barbeiro fundador / legado para resolução de clientes pré-existentes.
 * Clientes históricos que não possuem preferredBarberId explícito e não possuem
 * agendamentos com novos parceiros pertencem à carteira original da barbearia ("senna").
 */
export const DEFAULT_LEGACY_BARBER_ID = "senna";

/**
 * Determina se um cliente pertence ao escopo de um barbeiro específico:
 * 1. Se preferredBarberId estiver definido, respeita estritamente a preferência.
 * 2. Se preferredBarberId for nulo/indefinido:
 *    - Se possuir agendamento com este barbeiro, pertence a ele.
 *    - Se possuir agendamento com outro barbeiro, NÃO pertence a este.
 *    - Se não possuir histórico de agendamentos, recai no barbeiro fundador (DEFAULT_LEGACY_BARBER_ID).
 */
function isClientOfBarber(
  client: Client,
  barberId: string,
  appointments: Appointment[],
): boolean {
  if (client.preferredBarberId) {
    return client.preferredBarberId === barberId;
  }

  const hasApptWithBarber = appointments.some(
    (a) => a.clientId === client.id && a.barberId === barberId,
  );
  if (hasApptWithBarber) return true;

  const hasApptWithOther = appointments.some(
    (a) => a.clientId === client.id && Boolean(a.barberId) && a.barberId !== barberId,
  );
  if (hasApptWithOther) return false;

  return barberId === DEFAULT_LEGACY_BARBER_ID;
}


/**
 * Escopo por Papel da Sessão:
 * - Se o usuário for barbeiro parceiro (role: "barbeiro" e barberId definido),
 *   filtra e entrega apenas seus próprios agendamentos, ocupação, planos, serviços e clientes.
 *   Esvazia completamente despesas corporativas e auditoria da barbearia.
 *   Preserva produtos e vendas compartilhadas (Senna Shop).
 * - Se o usuário for administrador/gestor (role: "admin"),
 *   entrega a visão global consolidada com todos os dados da barbearia.
 */
export function scopeSnapshotForSession<T extends SnapshotLike>(
  snapshot: T,
  session: { role?: string; barberId?: string },
): T {
  if (session.role === "barbeiro" && session.barberId) {
    const barberId = session.barberId;
    const allAppointments = snapshot.appointments ?? [];

    return {
      ...snapshot,
      appointments:
        snapshot.appointments?.filter((a) => a.barberId === barberId) ?? [],
      occupancy:
        snapshot.occupancy?.filter((o) => o.barberId === barberId) ?? [],
      plans:
        snapshot.plans?.filter(
          (p) => (p.barberId ?? "senna") === barberId,
        ) ?? [],
      services:
        snapshot.services?.filter(
          (s) => (s.barberId ?? "senna") === barberId,
        ) ?? [],
      clients:
        snapshot.clients?.filter((c) =>
          isClientOfBarber(c, barberId, allAppointments),
        ) ?? [],
      expenses: [],
      audit: [],
    };
  }
  return snapshot;
}


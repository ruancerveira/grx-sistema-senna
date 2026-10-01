import type { Appointment, Plan, Service, Expense } from "@/lib/types";

export interface SnapshotLike {
  appointments?: Appointment[];
  occupancy?: Array<{ barberId?: string; [key: string]: unknown }>;
  plans?: Plan[];
  services?: Service[];
  expenses?: Expense[];
  audit?: unknown[];
}

/**
 * Escopo por Papel da Sessão:
 * - Se o usuário for barbeiro parceiro (role: "barbeiro" e barberId definido),
 *   filtra e entrega apenas seus próprios agendamentos, ocupação, planos e serviços.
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
    return {
      ...snapshot,
      appointments:
        snapshot.appointments?.filter((a) => a.barberId === session.barberId) ?? [],
      occupancy:
        snapshot.occupancy?.filter((o) => o.barberId === session.barberId) ?? [],
      plans:
        snapshot.plans?.filter(
          (p) => (p.barberId ?? "senna") === session.barberId,
        ) ?? [],
      services:
        snapshot.services?.filter(
          (s) => (s.barberId ?? "senna") === session.barberId,
        ) ?? [],
      expenses: [],
      audit: [],
    };
  }
  return snapshot;
}

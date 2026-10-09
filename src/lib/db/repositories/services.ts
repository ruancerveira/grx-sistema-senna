import { admin, fail, writeAudit } from './core';
import type { ServiceInput } from "@/lib/validation";

export interface RawService {
  id: string;
  barber_id: string;
  name: string;
  price: number | string;
  duration_min: number | string;
  active: boolean;
}

export function mapService(s: RawService) {
  return {
    id: s.id,
    barberId: s.barber_id,
    name: s.name,
    price: Number(s.price),
    durationMin: Number(s.duration_min),
    active: Boolean(s.active),
  };
}

export async function insertService(actor: string, input: ServiceInput): Promise<void> {
  // services.id é text NOT NULL sem DEFAULT: o id precisa ser gerado aqui.
  const { error } = await admin().from("services").insert({
    id: `srv-${crypto.randomUUID()}`,
    barber_id: input.barberId ?? 'senna',
    name: input.name,
    price: input.price,
    duration_min: input.durationMin,
    active: input.active,
  });
  if (error) fail(error, "Falha ao criar serviço.");
  await writeAudit(actor, "criar", "servico", null, `Serviço "${input.name}" criado.`);
}

export async function patchService(actor: string, id: string, input: ServiceInput): Promise<void> {
  const updatePayload: Record<string, unknown> = {
    name: input.name,
    price: input.price,
    duration_min: input.durationMin,
    active: input.active,
  };
  if (input.barberId) {
    updatePayload.barber_id = input.barberId;
  }
  const { error } = await admin().from("services").update(updatePayload).eq("id", id);
  if (error) fail(error, "Falha ao editar serviço.");
  await writeAudit(actor, "editar", "servico", id, `Serviço "${input.name}" atualizado.`);
}

export async function removeService(actor: string, id: string): Promise<void> {
  const { error } = await admin().from("services").delete().eq("id", id);
  if (error) fail(error, "Falha ao remover serviço.");
  await writeAudit(actor, "excluir", "servico", id, "Serviço removido.");
}

export async function findService(
  id: string,
): Promise<{ id: string; barberId: string; name: string; price: number; durationMin: number; active: boolean } | null> {
  const { data } = await admin().from("services").select("*").eq("id", id).maybeSingle();
  if (!data) return null;
  return mapService(data as RawService);
}

export async function canBarberAccessService(serviceId: string, barberId: string): Promise<boolean> {
  const service = await findService(serviceId);
  if (!service) return false;
  return (service.barberId ?? "senna") === barberId;
}


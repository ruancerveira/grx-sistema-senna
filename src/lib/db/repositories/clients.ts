import 'server-only';
import type { ClientInput } from '@/lib/validation';
import type { Client } from '@/lib/types';
import { admin, writeAudit, fail, type RawClient } from './core';
import { DEFAULT_LEGACY_BARBER_ID } from '@/lib/auth/state-scope';

export function mapClient(c: RawClient) {
  return {
    id: c.id,
    name: c.name,
    phone: c.phone,
    address: c.address ?? "",
    email: c.email ?? null,
    planId: c.plan_id ?? null,
    defaultPrice: Number(c.default_price ?? 0),
    notes: c.notes ?? null,
    customCuts: c.custom_cuts != null ? Number(c.custom_cuts) : undefined,
    customBeards: c.custom_beards != null ? Number(c.custom_beards) : undefined,
    customEyebrows: c.custom_eyebrows != null ? Number(c.custom_eyebrows) : undefined,
    planStartDate: c.plan_start_date ?? undefined,
    planEndDate: c.plan_end_date ?? undefined,
    planCanceledAt: c.plan_canceled_at ?? undefined,
    preferredBarberId: c.preferred_barber_id ?? null,
    active: c.active,
    birthDate: c.birth_date ?? null,
    createdAt: c.created_at,
  };
}

export async function insertClient(
  actor: string,
  input: ClientInput,
  id?: string,
): Promise<void> {
  const db = admin();
  const phoneDigits = input.phone.replace(/\D/g, "");
  const normSuffix = phoneDigits.slice(-8);

  // Verifica se já existe um cliente com o mesmo telefone (mesmo inativo/arquivado)
  const { data: allClients } = await db.from("clients").select("id, phone, active");
  const existing = (allClients as { id: string; phone: string; active?: boolean }[] | null)?.find((c) => {
    const cDigits = (c.phone || "").replace(/\D/g, "");
    if (!cDigits || !phoneDigits) return false;
    return (
      cDigits === phoneDigits ||
      (cDigits.length >= 8 && phoneDigits.length >= 8 &&
        (cDigits.endsWith(normSuffix) || phoneDigits.endsWith(cDigits.slice(-8))))
    );
  });

  const payload: Record<string, unknown> = {
    name: input.name,
    phone: input.phone,
    address: input.address,
    email: input.email,
    plan_id: input.planId,
    default_price: input.defaultPrice,
    notes: input.notes,
    custom_cuts: input.customCuts ?? 0,
    custom_beards: input.customBeards ?? 0,
    custom_eyebrows: input.customEyebrows ?? 0,
    plan_start_date: input.planStartDate ?? null,
    plan_end_date: input.planEndDate ?? null,
    preferred_barber_id: input.preferredBarberId ?? null,
    birth_date: input.birthDate ?? null,
    active: true,
  };

  if (existing) {
    // Reativa o cliente existente e atualiza seus dados, evitando duplicatas e erros no banco
    const { error } = await db.from("clients").update(payload).eq("id", existing.id);
    if (error) fail(error, "Falha ao recadastrar cliente.");
    await writeAudit(actor, "recadastrar", "cliente", existing.id, `Cliente "${input.name}" recadastrado e reativado.`);
    return;
  }

  if (id) payload.id = id;

  const { data, error } = await db.from("clients").insert(payload).select("id").single();
  if (error) fail(error, "Falha ao criar cliente.");
  await writeAudit(actor, "criar", "cliente", data?.id ?? null, `Cliente "${input.name}" cadastrado.`);
}

export async function patchClient(
  actor: string,
  id: string,
  input: Partial<ClientInput>,
): Promise<void> {
  const updatePayload: Record<string, unknown> = {};
  if (input.name !== undefined) updatePayload.name = input.name;
  if (input.phone !== undefined) updatePayload.phone = input.phone;
  if (input.address !== undefined) updatePayload.address = input.address;
  if (input.email !== undefined) updatePayload.email = input.email;
  if (input.planId !== undefined) updatePayload.plan_id = input.planId;
  if (input.defaultPrice !== undefined) updatePayload.default_price = input.defaultPrice;
  if (input.notes !== undefined) updatePayload.notes = input.notes;
  if (input.customCuts !== undefined) updatePayload.custom_cuts = input.customCuts;
  else if (input.name !== undefined) updatePayload.custom_cuts = 0;
  if (input.customBeards !== undefined) updatePayload.custom_beards = input.customBeards;
  else if (input.name !== undefined) updatePayload.custom_beards = 0;
  if (input.customEyebrows !== undefined) updatePayload.custom_eyebrows = input.customEyebrows;
  else if (input.name !== undefined) updatePayload.custom_eyebrows = 0;
  if (input.planStartDate !== undefined) updatePayload.plan_start_date = input.planStartDate;
  if (input.planEndDate !== undefined) updatePayload.plan_end_date = input.planEndDate;
  if (input.preferredBarberId !== undefined) updatePayload.preferred_barber_id = input.preferredBarberId;
  if (input.birthDate !== undefined) updatePayload.birth_date = input.birthDate;

  const { error } = await admin().from("clients").update(updatePayload).eq("id", id);
  if (error) fail(error, "Falha ao atualizar cliente.");
  await writeAudit(actor, "editar", "cliente", id, `Cliente atualizado.`);
}

export async function removeClient(actor: string, id: string): Promise<void> {
  const db = admin();
  // Se o cliente possuir agendamentos históricos, arquiva (active: false) limpando planos pendentes/antigos
  // para preservar a integridade referencial contábil (RESTRICT)
  const { data: appts } = await db.from("appointments").select("id").eq("client_id", id).limit(1);
  if (appts && appts.length > 0) {
    const { error } = await db
      .from("clients")
      .update({
        active: false,
        plan_id: null,
        plan_start_date: null,
        plan_end_date: null,
        plan_canceled_at: null,
        cancel_requested_at: null,
      })
      .eq("id", id);
    if (error) fail(error, "Falha ao arquivar cliente.");
    await writeAudit(actor, "arquivar", "cliente", id, "Cliente arquivado (histórico contábil preservado).");
    return;
  }
  const { error } = await db.from("clients").delete().eq("id", id);
  if (error) fail(error, "Falha ao remover cliente.");
  await writeAudit(actor, "excluir", "cliente", id, "Cliente removido.");
}

export async function archiveClient(actor: string, id: string): Promise<void> {
  const { error } = await admin().from("clients").update({
    active: false,
    plan_id: null,
    plan_start_date: null,
    plan_end_date: null,
    plan_canceled_at: null,
    cancel_requested_at: null,
  }).eq("id", id);
  if (error) fail(error, "Falha ao arquivar cliente.");
  await writeAudit(actor, "arquivar", "cliente", id, "Cliente arquivado.");
}

export async function getBirthdaysToday(month: number, day: number): Promise<Client[]> {
  const { data, error } = await admin().rpc("get_active_birthdays", { p_month: month, p_day: day });
  if (error) fail(error, "Erro ao buscar aniversariantes");
  if (!data) return [];
  return (data as RawClient[]).map(mapClient);
}

export async function findClientByPhone(phone: string): Promise<Client | null> {
  const query = admin().from("clients").select("*").eq("phone", phone);
  const res = await (typeof (query as any).maybeSingle === "function" ? (query as any).maybeSingle() : query);
  const data = (res as any)?.data;
  const error = (res as any)?.error;
  if (error) fail(error, "Erro ao buscar cliente por telefone");
  if (!data) return null;
  if (Array.isArray(data)) {
    if (data.length === 0) return null;
    const sorted = [...(data as RawClient[])].sort((a, b) => {
      if (Boolean(a.active) !== Boolean(b.active)) return a.active ? -1 : 1;
      return (b.created_at || "").localeCompare(a.created_at || "");
    });
    return mapClient(sorted[0]);
  }
  return mapClient(data as RawClient);
}

export async function findClientById(id: string): Promise<Client | null> {
  const { data, error } = await admin().from("clients").select("*").eq("id", id).maybeSingle();
  if (error) fail(error, "Erro ao buscar cliente por ID");
  if (!data) return null;
  return mapClient(data as RawClient);
}

export async function canBarberAccessClient(clientId: string, barberId: string): Promise<boolean> {
  const client = await findClientById(clientId);
  if (!client) return false;

  if (client.preferredBarberId) {
    return client.preferredBarberId === barberId;
  }

  const { data: appts } = await admin()
    .from("appointments")
    .select("barber_id")
    .eq("client_id", clientId);

  const list = (appts ?? []) as { barber_id?: string | null }[];
  if (list.some((a) => a.barber_id === barberId)) return true;
  if (list.some((a) => a.barber_id && a.barber_id !== barberId)) return false;

  return barberId === DEFAULT_LEGACY_BARBER_ID;
}

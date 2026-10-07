import 'server-only';
import { admin, fail } from './core';
import type { Barber } from '@/lib/types';

export interface RawBarber {
  id: string;
  name: string;
  slug: string;
  email: string | null;
  phone: string | null;
  avatar_url: string | null;
  active: boolean;
  created_at?: string;
}

export function mapBarber(raw: RawBarber): Barber {
  return {
    id: raw.id,
    name: raw.name,
    slug: raw.slug,
    email: raw.email ?? null,
    phone: raw.phone ?? null,
    avatarUrl: raw.avatar_url ?? null,
    active: Boolean(raw.active),
  };
}

// Nota de infraestrutura: 'barbers' é resolvido no schema configurado pelo client admin()
// via SUPABASE_DB_SCHEMA ('staging' em staging/testes e 'public' em produção).
export async function listBarbers(): Promise<Barber[]> {
  const db = admin();
  const { data, error } = await db
    .from('barbers')
    .select('*')
    .order('name');

  if (error) fail(error, 'Erro ao listar barbeiros');
  return ((data ?? []) as RawBarber[]).map(mapBarber);
}

export async function findBarber(id: string): Promise<Barber | null> {
  try {
    const db = admin();
    const tableRef = db?.from?.('barbers');
    if (!tableRef || typeof tableRef.select !== 'function') return null;

    const { data, error } = await tableRef
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) fail(error, 'Erro ao buscar barbeiro');
    if (!data) return null;
    return mapBarber(data as RawBarber);
  } catch {
    return null;
  }
}

export interface BarberProfilePatch {
  name: string;
  phone: string | null;
  avatarUrl: string | null;
}

/**
 * Atualiza nome, telefone e avatar exclusivamente da linha do barbeiro informado.
 * Retorna false se nenhuma linha foi afetada.
 */
export async function updateBarberProfile(
  id: string,
  patch: BarberProfilePatch,
): Promise<boolean> {
  const { data, error } = await admin()
    .from('barbers')
    .update({
      name: patch.name,
      phone: patch.phone,
      avatar_url: patch.avatarUrl,
    })
    .eq('id', id)
    .select('id');

  if (error) fail(error, 'Erro ao atualizar perfil do barbeiro');
  return Array.isArray(data) && data.length > 0;
}


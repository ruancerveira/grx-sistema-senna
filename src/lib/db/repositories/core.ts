import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createAndDispatchNotification, type DispatchNotificationParams } from '@/lib/push/server';

export class DbError extends Error {
  status: number;
  constructor(message: string, status: number = 500) {
    super(message);
    this.status = status;
    this.name = 'DbError';
  }
}

let _adminClient: SupabaseClient | null = null;
export function admin(): SupabaseClient {
  if (_adminClient) return _adminClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new DbError('Credenciais de servidor Supabase ausentes.', 503);
  _adminClient = createClient(url, key, { auth: { persistSession: false }, db: { schema: (process.env.SUPABASE_DB_SCHEMA || 'public') as 'public' } });
  return _adminClient;
}

export async function safeNotify(params: DispatchNotificationParams): Promise<void> {
  try {
    await createAndDispatchNotification(params);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('[Notifications] Falha silenciosa ao despachar push:', message);
  }
}

export function fail(error: unknown, msg: string): never {
  console.error('DB ERROR', error);
  throw new DbError(msg, 500);
}


// Importamos tipos do validation
import type { ID, AuditAction, AuditEntity } from '@/lib/types';

// Tipos Raw do BD
export interface RawClient {
  id: string;
  name: string;
  phone: string;
  address: string | null;
  email: string | null;
  plan_id: string | null;
  default_price: number | string;
  notes: string | null;
  custom_cuts: number | string | null;
  custom_beards: number | string | null;
  custom_eyebrows: number | string | null;
  plan_start_date: string | null;
  plan_end_date: string | null;
  plan_canceled_at: string | null;
  payment_method: string | null;
  fee_amount: number | string | null;
  net_price: number | string | null;
  preferred_barber_id?: string | null;
  active: boolean;
  birth_date?: string | null;
  created_at: string;
}

export async function writeAudit(
  actor: string,
  action: AuditAction,
  entity: AuditEntity,
  entityId: ID | null,
  details: string,
): Promise<void> {
  const db = admin();
  const row = {
    actor,
    action,
    entity,
    entity_id: entityId,
    details,
  };
  const { error } = await db.from('audit_log').insert(row);
  if (error) {
    console.error('[Audit] Falha ao registrar log:', error);
  }
}


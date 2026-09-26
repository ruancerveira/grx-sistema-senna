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
  _adminClient = createClient(url, key, { auth: { persistSession: false } });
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


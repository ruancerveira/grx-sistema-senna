import 'server-only';

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Client Supabase com service_role (server-only). Usado exclusivamente
 * pelo webhook do Mercado Pago para persistir assinaturas ignorando o RLS.
 * NUNCA importe isto em código client-side.
 */

let cached: SupabaseClient | null = null;

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

export function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return null;
  }
  if (cached === null) {
    cached = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cached;
}

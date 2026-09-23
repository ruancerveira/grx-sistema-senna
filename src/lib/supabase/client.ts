import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Client Supabase para o deploy na Vercel.
 *
 * Agenda, clientes e financeiro ainda persistem no navegador (Zustand).
 * Webhook do Mercado Pago usa o admin client (src/lib/supabase/admin.ts).
 * Quando NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY
 * estiverem na Vercel, getSupabase() retorna um client válido.
 * Schema: supabase/schema.sql + seed.sql.
 */

let cached: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (cached === null) {
    cached = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL as string,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
    );
  }
  return cached;
}

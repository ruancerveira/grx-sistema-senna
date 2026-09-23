import { type NextRequest, type NextResponse } from "next/server";
import {
  issueStaffToken,
  STAFF_COOKIE,
  staffCookieOptions,
} from "@/lib/auth/staff-cookie";
import { isStaffLoginConfigured, verifyStaffLogin } from "@/lib/auth/staff-credentials";
import { clientIp, jsonFail, jsonOk, rateLimitLogin } from "@/lib/api/http";
import { firstZodError, loginSchema } from "@/lib/validation";
import { isSupabaseAdminConfigured, getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!rateLimitLogin(clientIp(request))) {
    return jsonFail("Muitas tentativas. Aguarde alguns minutos.", 429);
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonFail("Corpo inválido.", 400);
  }
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return jsonFail(firstZodError(parsed.error), 400);
  }
  if (!isSupabaseAdminConfigured()) {
    return jsonFail("Login indisponível. Configure o servidor (Supabase não encontrado).", 503);
  }

  const { email, password } = parsed.data;
  let authEmail = email.trim().toLowerCase();
  
  // Integração com Supabase Auth (C1)
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: authEmail,
      password: password,
    });

    if (authError || !authData.user) {
      // Fallback Temporário de Migração
      // Se a conta ainda não foi migrada/criada no Supabase, tenta o antigo .env
      if (!isStaffLoginConfigured() || !verifyStaffLogin(authEmail, password)) {
        return jsonFail("E-mail ou senha inválidos.", 401);
      }
    } else {
      // Se logou via Supabase Auth com sucesso
      authEmail = authData.user.email ?? authEmail;
    }
  } else if (!isStaffLoginConfigured() || !verifyStaffLogin(authEmail, password)) {
    return jsonFail("E-mail ou senha inválidos.", 401);
  }
  const name = displayNameFromEmail(authEmail);
  const token = issueStaffToken(authEmail, name, "admin");
  if (token === null) {
    return jsonFail("Sessão indisponível. Configure o servidor.", 503);
  }
  const response = jsonOk({ email: authEmail, name, role: "admin" });
  response.cookies.set(STAFF_COOKIE, token, staffCookieOptions());
  return response;
}

function displayNameFromEmail(email: string): string {
  const raw = email.split("@")[0]?.replace(/[._-]/g, " ") ?? "Gestor";
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

import { type NextRequest, type NextResponse } from "next/server";
import {
  issueStaffToken,
  STAFF_COOKIE,
  staffCookieOptions,
} from "@/lib/auth/staff-cookie";
import {
  isStaffLoginConfigured,
  resolveStaffRole,
  verifyStaffLogin,
} from "@/lib/auth/staff-credentials";
import { listBarbers } from "@/lib/db/repo";
import { clientIp, jsonFail, jsonOk, rateLimitLogin } from "@/lib/api/http";
import { firstZodError, loginSchema } from "@/lib/validation";
import {
  isSupabaseAdminConfigured,
  getSupabaseAdmin,
} from "@/lib/supabase/admin";
import type { UserRole } from "@/lib/types";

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
    return jsonFail(
      "Login indisponível. Configure o servidor (Supabase não encontrado).",
      503,
    );
  }

  const { email, password } = parsed.data;
  let authEmail = email.trim().toLowerCase();

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return jsonFail("Servidor mal configurado.", 503);
  }

  // 1. Authenticate with Supabase Auth
  const { data: authData, error: authError } =
    await supabase.auth.signInWithPassword({
      email: authEmail,
      password: password,
    });

  console.log("[LOGIN] AuthError:", authError?.message, "Email:", authEmail);
  if (authError || !authData.user) {
    console.log("[LOGIN] isStaffConfigured:", isStaffLoginConfigured(), "verifyStaff:", verifyStaffLogin(authEmail, password));
    // Fallback Temporário de Migração (.env)
    if (!isStaffLoginConfigured() || !verifyStaffLogin(authEmail, password)) {
      return jsonFail("E-mail ou senha inválidos.", 401);
    }
  } else {
    authEmail = authData.user.email ?? authEmail;
  }

  // 2. Identify Role & Barber ID
  let role: UserRole;
  let barberId: string | undefined;
  let name = displayNameFromEmail(authEmail);

  try {
    const barbers = await listBarbers();
    const resolved = resolveStaffRole(
      authEmail,
      barbers,
      process.env.STAFF_EMAIL ?? "",
    );
    role = resolved.role;
    barberId = resolved.barberId;
    if (barberId) {
      const barber = barbers.find((b) => b.id === barberId);
      if (barber?.name) {
        name = barber.name;
      }
    }
  } catch {
    return jsonFail("Acesso restrito à equipe.", 401);
  }

  const token = issueStaffToken(authEmail, name, role, null, null, barberId);
  if (token === null) {
    return jsonFail("Sessão indisponível. Configure o servidor.", 503);
  }
  const responseData: Record<string, unknown> = {
    email: authEmail,
    name,
    role,
  };
  if (barberId !== undefined) {
    responseData.barberId = barberId;
  }
  const response = jsonOk(responseData);
  response.cookies.set(STAFF_COOKIE, token, staffCookieOptions());
  return response;
}

function displayNameFromEmail(email: string): string {
  const raw = email.split("@")[0]?.replace(/[._-]/g, " ") ?? "Gestor";
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

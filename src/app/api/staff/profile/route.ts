import { type NextRequest, type NextResponse } from "next/server";
import { z } from "zod";
import {
  requireStaffSession,
  issueStaffToken,
  STAFF_COOKIE,
  staffCookieOptions,
} from "@/lib/auth/staff-cookie";
import { jsonFail, jsonOk } from "@/lib/api/http";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { findBarber, updateBarberProfile } from "@/lib/db/repositories/barbers";

export const runtime = "nodejs";

const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "Nome deve ter pelo menos 2 caracteres").max(120),
  phone: z.string().trim().max(30).nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  studioName: z.string().trim().min(2).max(100).optional(),
  soundEnabled: z.boolean().optional(),
});

export async function GET(): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (!session) {
    return jsonFail("Não autorizado.", 401);
  }

  let studioName = "Studio Senna";
  let managerName = session.name;
  let managerEmail = session.email;
  let managerPhone = session.phone ?? null;
  let managerAvatarUrl = session.avatarUrl ?? null;
  let soundEnabled = true;
  const isPartnerBarber = session.role === "barbeiro" && Boolean(session.barberId);

  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { data } = await supabase
        .from("app_settings")
        .select("*")
        .eq("id", "default")
        .maybeSingle();

      if (data) {
        if (data.studio_name) studioName = data.studio_name;
        if (typeof data.sound_enabled === "boolean") soundEnabled = data.sound_enabled;
        // Identidade (nome/telefone/avatar) do gestor só vale para admin.
        // Barbeiros parceiros usam a própria linha em `barbers`.
        if (!isPartnerBarber) {
          if (data.manager_name) managerName = data.manager_name;
          if (data.manager_email) managerEmail = data.manager_email;
          if (data.manager_phone) managerPhone = data.manager_phone;
          if (data.manager_avatar_url) managerAvatarUrl = data.manager_avatar_url;
        }
      }
    }

    if (isPartnerBarber && session.barberId) {
      const barber = await findBarber(session.barberId);
      if (barber) {
        managerName = barber.name;
        managerPhone = barber.phone ?? null;
        managerAvatarUrl = barber.avatarUrl ?? null;
      }
    }
  } catch (err) {
    console.warn("[api/staff/profile] Erro ao ler perfil:", err);
  }

  return jsonOk({
    studioName,
    managerName,
    managerEmail,
    managerPhone,
    managerAvatarUrl,
    soundEnabled,
  });
}

export async function PUT(request: NextRequest): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (!session) {
    return jsonFail("Não autorizado.", 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonFail("Corpo da requisição inválido.", 400);
  }

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return jsonFail(parsed.error.issues[0]?.message || "Dados inválidos.", 400);
  }

  const { name, phone, avatarUrl, studioName, soundEnabled } = parsed.data;
  const isPartnerBarber = session.role === "barbeiro" && Boolean(session.barberId);

  try {
    if (isPartnerBarber && session.barberId) {
      // Barbeiro parceiro: altera apenas a própria identidade. Nome do estúdio e
      // preferências globais permanecem sob controle do administrador.
      const updated = await updateBarberProfile(session.barberId, {
        name,
        phone: phone ?? null,
        avatarUrl: avatarUrl ?? null,
      });
      if (!updated) {
        return jsonFail("Perfil de profissional não encontrado.", 404);
      }
    } else {
      const supabase = getSupabaseAdmin();
      if (supabase) {
        await supabase.from("app_settings").upsert({
          id: "default",
          manager_name: name,
          manager_phone: phone ?? null,
          manager_avatar_url: avatarUrl ?? null,
          studio_name: studioName ?? "Studio Senna",
          sound_enabled: typeof soundEnabled === "boolean" ? soundEnabled : true,
          updated_at: new Date().toISOString(),
        });
      }
    }
  } catch (err) {
    console.error("[api/staff/profile] Erro ao salvar no banco:", err);
    return jsonFail("Não foi possível salvar o perfil.", 500);
  }

  // Reemitir token de sessão atualizado, preservando o barberId do escopo.
  const updatedToken = issueStaffToken(
    session.email,
    name,
    session.role,
    avatarUrl ?? null,
    phone ?? null,
    session.barberId || undefined,
  );

  const res = jsonOk({
    success: true,
    user: {
      id: session.id,
      email: session.email,
      name,
      role: session.role,
      barberId: session.barberId || undefined,
      avatarUrl: avatarUrl ?? null,
      phone: phone ?? null,
    },
    studioName: studioName ?? "Studio Senna",
    soundEnabled: typeof soundEnabled === "boolean" ? soundEnabled : true,
  });

  if (updatedToken) {
    res.cookies.set(STAFF_COOKIE, updatedToken, staffCookieOptions());
  }

  return res;
}

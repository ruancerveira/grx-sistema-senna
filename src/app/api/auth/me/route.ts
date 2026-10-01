import { NextResponse } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { jsonFail, jsonOk } from "@/lib/api/http";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function GET(): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (session === null) {
    return jsonFail("Não autorizado.", 401);
  }

  let finalName = session.name;
  let avatarUrl = session.avatarUrl ?? null;
  let phone = session.phone ?? null;

  if (session.role === "admin") {
    try {
      const supabase = getSupabaseAdmin();
      if (supabase) {
        const { data } = await supabase
          .from("app_settings")
          .select("manager_name, manager_avatar_url, manager_phone")
          .eq("id", "default")
          .maybeSingle();

        if (data) {
          if (data.manager_name) finalName = data.manager_name;
          if (data.manager_avatar_url) avatarUrl = data.manager_avatar_url;
          if (data.manager_phone) phone = data.manager_phone;
        }
      }
    } catch (err) {
      console.warn("[api/auth/me] Falha ao consultar app_settings:", err);
    }
  }

  return jsonOk({
    id: session.id,
    email: session.email,
    name: finalName,
    role: session.role,
    avatarUrl,
    phone,
    barberId: session.barberId,
  });
}

import { NextResponse } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { listLocalInsights } from "@/lib/db/localInsightsStore";
import { BARBER_ID } from "@/lib/config";

export async function GET(): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (session === null) return jsonFail("Não autorizado.", 401);

  const admin = getSupabaseAdmin();

  try {
    if (!admin) {
      const pending = listLocalInsights(BARBER_ID, "pending").slice(0, 20);
      const response = jsonOk({ pendingInsights: pending });
      response.headers.set("Cache-Control", "no-store");
      return response;
    }

    const { data, error } = await admin
      .from("ai_insights_history")
      .select("*")
      .eq("tenant_id", BARBER_ID)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) {
      return jsonFail(error.message, 500);
    }

    const response = jsonOk({ pendingInsights: data ?? [] });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

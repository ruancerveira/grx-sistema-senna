import { NextResponse } from "next/server";
import { jsonOk } from "@/lib/api/http";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function GET(): Promise<NextResponse> {
  return jsonOk({ database: isSupabaseAdminConfigured() });
}

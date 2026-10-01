import { type NextRequest, NextResponse } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { loadSnapshot } from "@/lib/db/repo";
import { autoRunRemindersBackground } from "@/lib/notifications/reminders";

import { scopeSnapshotForSession } from "@/lib/auth/state-scope";

export const runtime = "nodejs";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (session === null) return jsonFail("Não autorizado.", 401);

  // Automação autônoma do sistema: varredura em background
  autoRunRemindersBackground();

  try {
    const fresh = request.nextUrl.searchParams.get("fresh") === "1";
    console.log(`[API/STATE] Fetching state... fresh=${fresh}`);
    const rawSnapshot = await loadSnapshot(fresh);
    const snapshot = scopeSnapshotForSession(rawSnapshot, session);

    console.log(
      `[API/STATE] Snapshot loaded successfully. Returning OK. Appts: ${snapshot.appointments?.length}`,
    );
    const response = jsonOk(snapshot);
    response.headers.set(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, proxy-revalidate",
    );
    return response;
  } catch (error) {
    console.error("[API/STATE] ERROR:", error);
    return jsonFromUnknown(error);
  }
}

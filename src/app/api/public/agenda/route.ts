import { type NextRequest, NextResponse } from "next/server";
import { jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { loadPublicCatalog } from "@/lib/db/repo";
import { autoRunRemindersBackground } from "@/lib/notifications/reminders";

export const runtime = "nodejs";

export async function GET(request: NextRequest): Promise<NextResponse> {
  // Automação autônoma: verifica e dispara lembretes em background se necessário
  autoRunRemindersBackground();

  try {
    const { searchParams } = new URL(request.url);
    const barberId = searchParams.get("barberId") || undefined;
    const catalog = await loadPublicCatalog(false, barberId);
    const response = jsonOk(catalog);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return jsonFromUnknown(error);
  }
}


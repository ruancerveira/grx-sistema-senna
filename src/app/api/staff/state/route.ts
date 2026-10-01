import { type NextRequest, NextResponse } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { loadSnapshot } from "@/lib/db/repo";
import { autoRunRemindersBackground } from "@/lib/notifications/reminders";

export const runtime = "nodejs";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (session === null) return jsonFail("Não autorizado.", 401);

  // Automação autônoma do sistema: varredura em background
  autoRunRemindersBackground();

  try {
    const fresh = request.nextUrl.searchParams.get("fresh") === "1";
    console.log(`[API/STATE] Fetching state... fresh=${fresh}`);
    const snapshot = await loadSnapshot(fresh);

    // Escopo por Papel: se o usuário logado for barbeiro, entrega apenas os dados dele
    if (session.role === "barbeiro" && session.barberId) {
      snapshot.appointments = snapshot.appointments.filter(
        (a) => a.barberId === session.barberId,
      );
      snapshot.occupancy = snapshot.occupancy.filter(
        (o) => (o as { barberId?: string }).barberId === session.barberId,
      );
      // Planos próprios do barbeiro
      snapshot.plans = snapshot.plans.filter(
        (p) => (p.barberId ?? "senna") === session.barberId,
      );
      // Serviços próprios do barbeiro
      snapshot.services = snapshot.services.filter(
        (s) => (s.barberId ?? "senna") === session.barberId,
      );
      // Despesas corporativas da barbearia e auditoria global não são expostas ao barbeiro
      snapshot.expenses = [];
      snapshot.audit = [];
    }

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

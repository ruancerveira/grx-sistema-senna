import { NextRequest, NextResponse } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { runProactiveCycle } from "@/lib/axon/dualEngine";
import { BARBER_ID } from "@/lib/config";

export const runtime = "nodejs";

export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await requireStaffSession();
  // Permite execução via Vercel Cron com Authorization Bearer ou via sessão de staff
  const authHeader = req.headers.get("authorization");
  const isCronAuth =
    process.env.CRON_SECRET &&
    authHeader === `Bearer ${process.env.CRON_SECRET}`;

  if (session === null && !isCronAuth) {
    return jsonFail("Não autorizado.", 401);
  }

  try {
    let dryRun = false;
    try {
      const body = await req.json();
      dryRun = body?.dryRun === true;
    } catch {
      // Body vazio é aceitável para cron
    }

    const result = await runProactiveCycle(dryRun, BARBER_ID);
    return jsonOk({
      success: true,
      dryRun,
      decision: result.decision,
      actionCard: result.card,
      recordId: result.recordId,
      timestamp: Date.now(),
    });
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

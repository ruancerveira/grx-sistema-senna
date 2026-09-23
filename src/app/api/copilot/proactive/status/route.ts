import { NextResponse } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { BARBER_ID } from "@/lib/config";

export const runtime = "nodejs";

export async function GET(): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (session === null) return jsonFail("Não autorizado.", 401);

  try {
    const tier = process.env.SAAS_TIER || "inicial";
    const enabled = process.env.COPILOT_PROACTIVE_ENABLED !== "false";
    const cronSchedule =
      tier === "plus" ? "0 * * * *" : tier === "pro" ? "0 */4 * * *" : "0 6 * * *";

    const response = jsonOk({
      enabled,
      tenantId: BARBER_ID,
      saasTier: tier,
      cronSchedule,
      status: "active",
      engine: "Dual Engine (DeepSeek / GRX Autonomous Heuristics)",
      roiWindowDays: Number(process.env.COPILOT_ROI_WINDOW_DAYS || 7),
    });

    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

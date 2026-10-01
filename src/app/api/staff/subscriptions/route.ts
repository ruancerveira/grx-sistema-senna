import { NextResponse } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { BARBER_ID } from "@/lib/config";
import { listSubscriptions } from "@/lib/db/repo";

export const runtime = "nodejs";

export async function GET(): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (session === null) return jsonFail("Não autorizado.", 401);
  try {
    const barberScope =
      session.role === "barbeiro" && session.barberId
        ? session.barberId
        : undefined;
    const subscriptions = await listSubscriptions(barberScope);
    const response = jsonOk({ subscriptions });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

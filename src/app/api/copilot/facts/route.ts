import { NextResponse } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { buildBarberFacts } from "@/lib/axon/factsAdapter";
import { BARBER_ID } from "@/lib/config";

export const runtime = "nodejs";

export async function GET(): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (session === null) return jsonFail("Não autorizado.", 401);

  try {
    const facts = await buildBarberFacts(BARBER_ID, session.barberId || undefined);
    const response = jsonOk(facts);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

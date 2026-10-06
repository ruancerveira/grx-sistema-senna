import { type NextRequest, NextResponse } from "next/server";
import { jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { listActivePlans } from "@/lib/db/repo";

export const runtime = "nodejs";

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const { searchParams } = new URL(request.url);
    const barberId = searchParams.get("barberId") || undefined;
    const plans = await listActivePlans(barberId);
    const response = jsonOk({ ok: true, data: plans, plans });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

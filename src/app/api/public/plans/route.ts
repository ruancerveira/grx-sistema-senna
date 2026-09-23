import { NextResponse } from "next/server";
import { jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { listActivePlans } from "@/lib/db/repo";

export const runtime = "nodejs";

export async function GET(): Promise<NextResponse> {
  try {
    const plans = await listActivePlans();
    const response = jsonOk({ ok: true, data: plans, plans });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

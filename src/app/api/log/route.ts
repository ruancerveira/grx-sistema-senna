import { NextResponse, type NextRequest } from "next/server";
import { clientIp, rateLimitTelemetry } from "@/lib/api/http";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!rateLimitTelemetry(clientIp(request))) {
    return NextResponse.json({ ok: false, error: "Rate limit exceeded" }, { status: 429 });
  }

  try {
    const raw = await request.text();
    if (raw.length > 4096) {
      return NextResponse.json({ ok: false, error: "Payload too large" }, { status: 413 });
    }
    const body = JSON.parse(raw);
    console.log("[TELEMETRY]", JSON.stringify(body).slice(0, 500));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}

import { type NextResponse } from "next/server";
import { STAFF_COOKIE, staffCookieOptions } from "@/lib/auth/staff-cookie";
import { jsonOk } from "@/lib/api/http";

export const runtime = "nodejs";

export async function POST(): Promise<NextResponse> {
  const response = jsonOk({ ok: true });
  response.cookies.set(STAFF_COOKIE, "", { ...staffCookieOptions(), maxAge: 0 });
  return response;
}

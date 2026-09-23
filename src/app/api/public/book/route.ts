import { type NextRequest, NextResponse } from "next/server";
import { clientIp, jsonFail, jsonFromUnknown, jsonOk, rateLimitBook } from "@/lib/api/http";
import { bookPublic } from "@/lib/db/repo";
import { firstZodError, publicBookingSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!rateLimitBook(clientIp(request))) {
    return jsonFail("Muitas tentativas. Aguarde um pouco.", 429);
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonFail("Corpo inválido.", 400);
  }
  const parsed = publicBookingSchema.safeParse(body);
  if (!parsed.success) {
    return jsonFail(firstZodError(parsed.error), 400);
  }
  try {
    const result = await bookPublic(parsed.data);
    if (!result.ok) return jsonFail(result.error, 409);
    return jsonOk({ ok: true });
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

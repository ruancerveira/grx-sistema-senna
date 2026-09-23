import { type NextRequest, NextResponse } from "next/server";
import { clientIp, jsonFail, jsonFromUnknown, jsonOk, rateLimitCustomerReschedule } from "@/lib/api/http";
import { rescheduleCustomerAppointment } from "@/lib/db/repo";
import { customerRescheduleBookingSchema, firstZodError } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!rateLimitCustomerReschedule(clientIp(request))) {
    return jsonFail("Muitas tentativas de remarcação. Aguarde um momento.", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonFail("Corpo da requisição inválido.", 400);
  }

  const parsed = customerRescheduleBookingSchema.safeParse(body);
  if (!parsed.success) {
    return jsonFail(firstZodError(parsed.error), 400);
  }

  try {
    const result = await rescheduleCustomerAppointment(parsed.data);
    if (!result.ok) {
      return jsonFail(result.error, 400);
    }
    return jsonOk({ ok: true });
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

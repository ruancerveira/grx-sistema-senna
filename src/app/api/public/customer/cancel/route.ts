import { type NextRequest, NextResponse } from "next/server";
import { clientIp, jsonFail, jsonFromUnknown, jsonOk, rateLimitCustomerCancel } from "@/lib/api/http";
import { cancelCustomerAppointment } from "@/lib/db/repo";
import { customerCancelBookingSchema, firstZodError } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!rateLimitCustomerCancel(clientIp(request))) {
    return jsonFail("Muitas tentativas de cancelamento. Aguarde um momento.", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonFail("Corpo da requisição inválido.", 400);
  }

  const parsed = customerCancelBookingSchema.safeParse(body);
  if (!parsed.success) {
    return jsonFail(firstZodError(parsed.error), 400);
  }

  try {
    const result = await cancelCustomerAppointment(
      parsed.data.appointmentId,
      parsed.data.phone,
    );
    if (!result.ok) {
      return jsonFail(result.error, 400);
    }
    return jsonOk({ ok: true });
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

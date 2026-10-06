import { type NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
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

  let cookiePhone = request.cookies.get("grx_client_portal_phone")?.value;
  if (!cookiePhone) {
    try {
      const cookieStore = await cookies();
      cookiePhone = cookieStore?.get?.("grx_client_portal_phone")?.value;
    } catch {
      // fallback
    }
  }

  if (!cookiePhone) {
    return jsonFail("Identificação da sessão do portal ausente ou expirada.", 401);
  }

  const pCookie = cookiePhone.replace(/\D/g, "");
  const pBody = parsed.data.phone.replace(/\D/g, "");
  const match =
    pCookie === pBody ||
    (pCookie.length >= 8 &&
      pBody.length >= 8 &&
      (pCookie.endsWith(pBody.slice(-8)) || pBody.endsWith(pCookie.slice(-8))));
  if (!match) {
    return jsonFail("Telefone informado diverge da sessão ativa do portal.", 403);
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

import { type NextRequest, NextResponse } from "next/server";
import { clientIp, jsonFail, jsonFromUnknown, jsonOk, rateLimitCustomerPortal } from "@/lib/api/http";
import { loadCustomerPortalData } from "@/lib/db/repo";
import { customerPortalLookupSchema, firstZodError } from "@/lib/validation";
import { autoRunRemindersBackground } from "@/lib/notifications/reminders";

export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<NextResponse> {
  // Automação autônoma do sistema
  autoRunRemindersBackground();

  if (!rateLimitCustomerPortal(clientIp(request))) {
    return jsonFail("Muitas tentativas. Aguarde um momento.", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonFail("Corpo da requisição inválido.", 400);
  }

  const parsed = customerPortalLookupSchema.safeParse(body);
  if (!parsed.success) {
    return jsonFail(firstZodError(parsed.error), 400);
  }

  try {
    const data = await loadCustomerPortalData(
      parsed.data.phone,
      parsed.data.name,
      parsed.data.email,
      parsed.data.preferredBarberId,
    );
    const response = jsonOk(data);
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set("grx_client_portal_phone", parsed.data.phone, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
    return response;
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

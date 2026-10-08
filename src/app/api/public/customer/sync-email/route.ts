import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, jsonFail, jsonFromUnknown, jsonOk, rateLimitCustomerPortal } from "@/lib/api/http";
import { syncCustomerEmailPlan } from "@/lib/db/repo";
import { syncMercadoPagoByEmail } from "@/lib/mercadopago/sync";

export const runtime = "nodejs";

const schema = z.object({
  phone: z.string().min(8, "Telefone obrigatório"),
  email: z.string().email("E-mail inválido"),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!rateLimitCustomerPortal(clientIp(request))) {
    return jsonFail("Muitas tentativas. Aguarde um momento.", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonFail("Corpo da requisição inválido.", 400);
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return jsonFail(parsed.error.issues[0]?.message ?? "Dados inválidos.", 400);
  }

  try {
    // Busca e sincroniza pagamentos/assinaturas ativas diretamente no Mercado Pago via API
    await syncMercadoPagoByEmail(parsed.data.email);

    const result = await syncCustomerEmailPlan(parsed.data.phone, parsed.data.email);
    if (!result.ok) {
      return jsonFail(result.error, 400);
    }
    return jsonOk({ ok: true as const, planName: result.data.planName });
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

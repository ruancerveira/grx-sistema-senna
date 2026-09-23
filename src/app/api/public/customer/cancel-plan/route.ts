import { type NextRequest, NextResponse } from "next/server";
import { clientIp, jsonFail, jsonFromUnknown, jsonOk, rateLimitCustomerCancel } from "@/lib/api/http";
import { cancelCustomerPlan } from "@/lib/db/repo";
import { customerCancelPlanSchema, firstZodError } from "@/lib/validation";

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

  const parsed = customerCancelPlanSchema.safeParse(body);
  if (!parsed.success) {
    return jsonFail(firstZodError(parsed.error), 400);
  }

  try {
    const result = await cancelCustomerPlan(parsed.data.phone);
    if (!result.ok) {
      return jsonFail(result.error ?? "Não foi possível cancelar o plano.", 400);
    }
    return jsonOk({
      ok: true,
      requested: result.requested ?? false,
      message: result.message ?? null,
    });
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

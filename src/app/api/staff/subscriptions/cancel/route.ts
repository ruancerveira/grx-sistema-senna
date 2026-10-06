import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { cancelSubscriptionStaff } from "@/lib/db/repo";

export const runtime = "nodejs";

const cancelSchema = z.object({
  type: z.enum(["mercadopago", "manual"]),
  targetId: z.string().min(1, "Identificador obrigatório"),
});

export async function POST(
  request: NextRequest,
): Promise<NextResponse<{ ok: true } | { error: string }>> {
  const session = await requireStaffSession();
  if (session === null) return jsonFail("Não autorizado.", 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonFail("Corpo da requisição inválido.", 400);
  }

  const parsed = cancelSchema.safeParse(body);
  if (!parsed.success) {
    return jsonFail(parsed.error.issues[0]?.message ?? "Dados inválidos.", 400);
  }

  try {
    const barberScope =
      session.role === "barbeiro" && session.barberId
        ? session.barberId
        : undefined;
    const result = await cancelSubscriptionStaff(session.name, parsed.data, barberScope);
    if (!result.ok) {
      return jsonFail(result.error, 400);
    }
    return jsonOk({ ok: true as const });

  } catch (error) {
    return jsonFromUnknown(error);
  }
}

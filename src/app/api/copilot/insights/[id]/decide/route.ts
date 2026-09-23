import { NextRequest, NextResponse } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { executeInsightDecision } from "@/lib/axon/executor";
import { z } from "zod";

export const runtime = "nodejs";

const decideSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (session === null) return jsonFail("Não autorizado.", 401);

  try {
    const { id } = await context.params;
    if (!id || id.trim() === "") {
      return jsonFail("ID do insight ausente.", 400);
    }

    const body = await req.json();
    const parsed = decideSchema.safeParse(body);
    if (!parsed.success) {
      return jsonFail("Decisão inválida. Use 'approved' ou 'rejected'.", 400);
    }

    const result = await executeInsightDecision(
      id,
      parsed.data.decision,
      session.name || session.email,
    );

    if (!result.ok) {
      return jsonFail(result.message, 422);
    }

    return jsonOk(result);
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

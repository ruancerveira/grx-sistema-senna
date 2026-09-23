import { NextRequest, NextResponse } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { jsonFail, jsonFromUnknown, jsonOk } from "@/lib/api/http";
import { runOracleQuery } from "@/lib/axon/dualEngine";
import { BARBER_ID } from "@/lib/config";
import { z } from "zod";

export const runtime = "nodejs";

const chatRequestSchema = z.object({
  prompt: z.string().min(1).max(4000),
  model: z.string().optional(),
  messages: z
    .array(
      z.object({
        sender: z.enum(["user", "axon"]),
        text: z.string(),
      })
    )
    .optional(),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (session === null) return jsonFail("Não autorizado.", 401);
  if (session.role !== "admin") return jsonFail("Acesso restrito. Apenas administradores podem utilizar a IA.", 403);

  try {
    const body = await req.json();
    const parsed = chatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return jsonFail("Prompt inválido ou ausente.", 400);
    }

    const response = await runOracleQuery(
      parsed.data.prompt,
      BARBER_ID,
      session.id,
      parsed.data.model,
      parsed.data.messages,
    );
    return jsonOk(response);
  } catch (error) {
    return jsonFromUnknown(error);
  }
}

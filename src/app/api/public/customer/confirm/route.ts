import { NextResponse, type NextRequest } from "next/server";
import { confirmCustomerPresence } from "@/lib/notifications/reminders";
import { z } from "zod";

export const runtime = "nodejs";

const confirmSchema = z
  .object({
    appointmentId: z.string().min(1),
    phone: z.string().optional(),
    clientPhone: z.string().optional(),
  })
  .refine((data) => Boolean(data.phone || data.clientPhone), {
    message: "Telefone do cliente é obrigatório.",
  });

export async function POST(request: NextRequest): Promise<NextResponse> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = confirmSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  }

  const clientPhone = parsed.data.clientPhone || parsed.data.phone || "";
  const result = await confirmCustomerPresence(parsed.data.appointmentId, clientPhone);
  if (!result.ok) {
    return NextResponse.json({ error: result.error || "Não foi possível confirmar presença." }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}

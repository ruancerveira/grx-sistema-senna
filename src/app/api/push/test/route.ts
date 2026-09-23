import { NextResponse, type NextRequest } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { createAndDispatchNotification } from "@/lib/push/server";
import { z } from "zod";

export const runtime = "nodejs";

const testSchema = z.object({
  recipientType: z.enum(["manager", "client", "all"]),
  recipientId: z.string().min(1),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = testSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  }

  const { recipientType, recipientId } = parsed.data;

  // Testes para gestor exigem sessão administrativa
  if (recipientType === "manager") {
    const session = await requireStaffSession();
    if (!session) {
      return NextResponse.json({ error: "Acesso não autorizado." }, { status: 401 });
    }
  }

  const result = await createAndDispatchNotification({
    recipientType,
    recipientId,
    title: "⚡ Studio Senna — Teste de Notificação",
    body: "Excelente! As notificações em tempo real estão ativas no seu dispositivo.",
    category: "system",
    url: recipientType === "manager" ? "/" : "/agendar",
    priority: "high",
  });

  return NextResponse.json({
    ok: true,
    dispatchedCount: result.dispatchedCount,
  });
}

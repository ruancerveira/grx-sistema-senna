import { NextResponse, type NextRequest } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { dispatchDailyReminders, dispatchBroadcastPromo } from "@/lib/notifications/reminders";
import { z } from "zod";

export const runtime = "nodejs";

async function assertCronAuthorized(request: NextRequest): Promise<NextResponse | null> {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json({ error: "CRON_SECRET não configurado." }, { status: 401 });
  }
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Acesso não autorizado." }, { status: 401 });
  }
  return null;
}

async function assertPostAuthorized(request: NextRequest): Promise<NextResponse | null> {
  // Permite chamada com Bearer CRON_SECRET
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return null;
  }

  // Ou disparo manual pelo gestor no painel de configurações (role: admin)
  const session = await requireStaffSession();
  if (session && session.role === "admin") {
    return null;
  }

  return NextResponse.json({ error: "Acesso não autorizado." }, { status: 401 });
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const denied = await assertCronAuthorized(request);
  if (denied) return denied;

  const result = await dispatchDailyReminders();
  return NextResponse.json(result);
}

const actionSchema = z.object({
  action: z.enum(["remind", "promo"]),
  title: z.string().optional(),
  body: z.string().optional(),
  message: z.string().optional(),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const denied = await assertPostAuthorized(request);
  if (denied) return denied;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = actionSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  }

  if (parsed.data.action === "remind") {
    const result = await dispatchDailyReminders();
    return NextResponse.json(result);
  }

  if (parsed.data.action === "promo") {
    const title = parsed.data.title || "⭐ Novidade no Studio Senna!";
    const body = parsed.data.body || parsed.data.message || "Conheça nossos planos de assinatura e garanta cortes ilimitados com desconto.";
    const result = await dispatchBroadcastPromo({ title, body });
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: "Ação não suportada." }, { status: 400 });
}

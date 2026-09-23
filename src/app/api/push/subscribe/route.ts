import { NextResponse, type NextRequest } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { clientIp } from "@/lib/api/http";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { z } from "zod";

export const runtime = "nodejs";

const deleteRateLimitMap = new Map<string, { count: number; resetAt: number }>();

function isDeleteRateLimited(ip: string): boolean {
  if (ip === "unknown" || ip === "127.0.0.1" || ip === "::1") return false;
  const now = Date.now();
  const entry = deleteRateLimitMap.get(ip);
  if (!entry || entry.resetAt < now) {
    deleteRateLimitMap.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return false;
  }
  if (entry.count >= 20) return true;
  entry.count += 1;
  return false;
}

const subscribeSchema = z.object({
  recipientType: z.enum(["manager", "client", "all"]),
  recipientId: z.string().min(1),
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
  userAgent: z.string().optional(),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const db = getSupabaseAdmin();
  if (!db) {
    return NextResponse.json({ error: "Banco de dados não disponível." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = subscribeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Dados inválidos." }, { status: 400 });
  }

  if (parsed.data.recipientType === "manager") {
    const session = await requireStaffSession();
    if (!session) {
      return NextResponse.json({ error: "Acesso não autorizado." }, { status: 401 });
    }
  }

  const { recipientType, recipientId, endpoint, keys, userAgent } = parsed.data;

  let actualRecipientId = recipientId;
  if (recipientType === "client" && recipientId !== "*" && recipientId !== "all") {
    actualRecipientId = recipientId.replace(/\D/g, "");
    if (actualRecipientId.startsWith("55") && actualRecipientId.length >= 12) {
      actualRecipientId = actualRecipientId.slice(2);
    }
  }

  // Upsert com base no endpoint
  const { error } = await db.from("push_subscriptions").upsert(
    {
      recipient_type: recipientType,
      recipient_id: actualRecipientId,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      user_agent: userAgent || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "endpoint" }
  );

  if (error) {
    console.error("[API Push Subscribe] Erro ao salvar subscrição:", error);
    return NextResponse.json({ error: "Erro ao salvar subscrição." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  if (isDeleteRateLimited(clientIp(request))) {
    return NextResponse.json({ error: "Muitas tentativas. Aguarde alguns minutos." }, { status: 429 });
  }

  const db = getSupabaseAdmin();
  if (!db) {
    return NextResponse.json({ error: "Banco de dados não disponível." }, { status: 503 });
  }

  try {
    const body = await request.json();
    if (typeof body.endpoint === "string") {
      await db.from("push_subscriptions").delete().eq("endpoint", body.endpoint);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Falha ao remover." }, { status: 400 });
  }
}

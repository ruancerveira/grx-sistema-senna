import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { createAndDispatchNotification } from "@/lib/push/server";
import type { AppNotification, NotificationCategory, RecipientType } from "@/lib/notifications/types";
import { z } from "zod";

export const runtime = "nodejs";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const db = getSupabaseAdmin();
  if (!db) {
    return NextResponse.json({ notifications: [] });
  }

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode");

  // Modo administrativo: listagem geral para o gestor gerenciar / editar / apagar
  if (mode === "manage") {
    const session = await requireStaffSession();
    if (!session) {
      return NextResponse.json({ error: "Acesso não autorizado." }, { status: 401 });
    }

    let query = db
      .from("notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(80);

    if (session.role === "barbeiro" && session.barberId) {
      const barberEmail = session.email;
      const barberId = session.barberId;
      query = query.or(
        `recipient_id.eq.${barberEmail},recipient_id.eq.${barberId},recipient_id.eq.all,recipient_id.eq.*`
      );
    }

    const { data, error } = await query;

    if (error || !data) {
      console.error("[API Notifications Manage] Erro ao listar:", error);
      return NextResponse.json({ notifications: [] });
    }

    const notifications: AppNotification[] = data.map((row: any) => ({
      id: row.id,
      recipientType: row.recipient_type,
      recipientId: row.recipient_id,
      title: row.title,
      body: row.body,
      category: row.category,
      data: row.data || {},
      read: row.read,
      createdAt: row.created_at,
    }));

    return NextResponse.json({ notifications });
  }

  // Modo padrão do portal do cliente / sino do gestor
  const recipientType = searchParams.get("type") as RecipientType | null;

  // Notificações do gestor / barbeiro exigem sessão autenticada e ignoram id forjado na URL
  if (recipientType === "manager") {
    const session = await requireStaffSession();
    if (!session) {
      return NextResponse.json({ error: "Acesso não autorizado." }, { status: 401 });
    }

    const sessionEmail = session.email;
    const sessionBarberId = session.barberId;

    const filterConditions = [
      `recipient_type.eq.all`,
      `recipient_id.eq.all`,
      `recipient_id.eq.*`,
    ];

    if (sessionEmail) {
      filterConditions.push(`recipient_id.eq.${sessionEmail}`);
    }
    if (sessionBarberId) {
      filterConditions.push(`recipient_id.eq.${sessionBarberId}`);
    }

    const query = db
      .from("notifications")
      .select("*")
      .or(filterConditions.join(","))
      .order("created_at", { ascending: false })
      .limit(40);

    const { data, error } = await query;

    if (error || !data) {
      console.error("[API Notifications] Erro ao buscar:", error);
      return NextResponse.json({ notifications: [] });
    }

    const notifications: AppNotification[] = data.map((row: any) => ({
      id: row.id,
      recipientType: row.recipient_type,
      recipientId: row.recipient_id,
      title: row.title,
      body: row.body,
      category: row.category,
      data: row.data || {},
      read: row.read,
      createdAt: row.created_at,
    }));

    return NextResponse.json({ notifications });
  }

  const recipientId = searchParams.get("id");

  if (!recipientType || !recipientId) {
    return NextResponse.json({ error: "Parâmetros type e id são obrigatórios." }, { status: 400 });
  }

  let actualRecipientId = recipientId;
  if (recipientType === "client" && recipientId !== "*" && recipientId !== "all") {
    actualRecipientId = recipientId.replace(/\D/g, "");
    if (actualRecipientId.startsWith("55") && actualRecipientId.length >= 12) {
      actualRecipientId = actualRecipientId.slice(2);
    }
  }

  const filterConditions = [
    `recipient_type.eq.all`,
    `recipient_id.eq.${actualRecipientId}`,
    `recipient_id.eq.*`,
  ];

  if (recipientType === "client") {
    // Suporte a variações de telefone brasileiro (10 dígitos e 11 dígitos com nono dígito)
    if (actualRecipientId.length === 10) {
      const withNine = `${actualRecipientId.slice(0, 2)}9${actualRecipientId.slice(2)}`;
      filterConditions.push(`recipient_id.eq.${withNine}`);
    } else if (actualRecipientId.length === 11 && actualRecipientId[2] === "9") {
      const withoutNine = `${actualRecipientId.slice(0, 2)}${actualRecipientId.slice(3)}`;
      filterConditions.push(`recipient_id.eq.${withoutNine}`);
    }
    if (recipientId !== actualRecipientId) {
      filterConditions.push(`recipient_id.eq.${recipientId}`);
    }
  }

  const query = db
    .from("notifications")
    .select("*")
    .or(filterConditions.join(","))
    .order("created_at", { ascending: false })
    .limit(40);


  const { data, error } = await query;

  if (error || !data) {
    console.error("[API Notifications] Erro ao buscar:", error);
    return NextResponse.json({ notifications: [] });
  }

  const notifications: AppNotification[] = data.map((row: any) => ({
    id: row.id,
    recipientType: row.recipient_type,
    recipientId: row.recipient_id,
    title: row.title,
    body: row.body,
    category: row.category,
    data: row.data || {},
    read: row.read,
    createdAt: row.created_at,
  }));

  return NextResponse.json({ notifications });
}

const postNotificationSchema = z.object({
  title: z.string().min(1, "Título obrigatório").max(140),
  body: z.string().min(1, "Mensagem obrigatória").max(1000),
  category: z.enum([
    "appointment_created",
    "appointment_canceled",
    "appointment_rescheduled",
    "appointment_reminder",
    "ai_insight",
    "system",
    "plan_created",
    "plan_payment_approved",
    "plan_payment_due",
    "plan_cancellation_requested",
  ]).default("system"),
  recipientMode: z.enum(["all", "specific"]),
  recipientIds: z.array(z.string()).optional(),
  url: z.string().optional(),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (!session) {
    return NextResponse.json({ error: "Acesso não autorizado." }, { status: 401 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = postNotificationSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dados inválidos.", details: parsed.error.format() },
      { status: 400 }
    );
  }

  const { title, body, category, recipientMode, recipientIds, url } = parsed.data;

  if (recipientMode === "all") {
    const result = await createAndDispatchNotification({
      recipientType: "client",
      recipientId: "*",
      title,
      body,
      category,
      url: url || "/agendar",
    });

    return NextResponse.json({
      success: true,
      mode: "all",
      dispatchedCount: result.dispatchedCount,
    });
  }

  // Clientes específicos
  if (!recipientIds || recipientIds.length === 0) {
    return NextResponse.json(
      { error: "Selecione pelo menos um cliente para enviar." },
      { status: 400 }
    );
  }

  let totalDispatched = 0;
  for (const phone of recipientIds) {
    const res = await createAndDispatchNotification({
      recipientType: "client",
      recipientId: phone,
      title,
      body,
      category,
      url: url || "/agendar",
    });
    totalDispatched += res.dispatchedCount;
  }

  return NextResponse.json({
    success: true,
    mode: "specific",
    targetCount: recipientIds.length,
    dispatchedCount: totalDispatched,
  });
}

const putNotificationSchema = z.object({
  id: z.string().uuid("ID inválido"),
  title: z.string().min(1).max(140),
  body: z.string().min(1).max(1000),
  category: z.enum([
    "appointment_created",
    "appointment_canceled",
    "appointment_rescheduled",
    "appointment_reminder",
    "ai_insight",
    "system",
    "plan_created",
    "plan_payment_approved",
    "plan_payment_due",
    "plan_cancellation_requested",
  ]).optional(),
});

export async function PUT(request: NextRequest): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (!session) {
    return NextResponse.json({ error: "Acesso não autorizado." }, { status: 401 });
  }

  const db = getSupabaseAdmin();
  if (!db) {
    return NextResponse.json({ error: "Banco não configurado." }, { status: 503 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = putNotificationSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const updateData: { title: string; body: string; category?: NotificationCategory } = {
    title: parsed.data.title,
    body: parsed.data.body,
  };
  if (parsed.data.category) {
    updateData.category = parsed.data.category;
  }

  const { error } = await db
    .from("notifications")
    .update(updateData)
    .eq("id", parsed.data.id);

  if (error) {
    console.error("[API Notifications PUT] Erro ao atualizar:", error);
    return NextResponse.json({ error: "Falha ao atualizar comunicado." }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const session = await requireStaffSession();
  if (!session) {
    return NextResponse.json({ error: "Acesso não autorizado." }, { status: 401 });
  }

  const db = getSupabaseAdmin();
  if (!db) {
    return NextResponse.json({ error: "Banco não configurado." }, { status: 503 });
  }

  let id: string | null = null;
  const { searchParams } = new URL(request.url);
  id = searchParams.get("id");

  if (!id) {
    try {
      const json = await request.json() as { id?: string };
      id = json?.id ?? null;
    } catch {
      // Ignore
    }
  }

  if (!id) {
    return NextResponse.json({ error: "ID da notificação é obrigatório." }, { status: 400 });
  }

  const { error } = await db.from("notifications").delete().eq("id", id);
  if (error) {
    console.error("[API Notifications DELETE] Erro ao deletar:", error);
    return NextResponse.json({ error: "Falha ao apagar comunicado." }, { status: 500 });
  }

  return NextResponse.json({ success: true, deletedId: id });
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const db = getSupabaseAdmin();
  if (!db) {
    return NextResponse.json({ error: "Banco não configurado." }, { status: 503 });
  }

  let body: { id?: string; markAll?: boolean; recipientId?: string; recipientType?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  // Marcação de notificações do gestor exige sessão
  let session: Awaited<ReturnType<typeof requireStaffSession>> = null;
  if (body.recipientType === "manager") {
    session = await requireStaffSession();
    if (!session) {
      return NextResponse.json({ error: "Acesso não autorizado." }, { status: 401 });
    }
  }


  if (body.markAll && body.recipientId) {
    let actualRecipientId = body.recipientId;
    if (body.recipientType === "client" && body.recipientId !== "*" && body.recipientId !== "all") {
      actualRecipientId = body.recipientId.replace(/\D/g, "");
      if (actualRecipientId.startsWith("55") && actualRecipientId.length >= 12) {
        actualRecipientId = actualRecipientId.slice(2);
      }
    }

    if (body.recipientType === "manager") {
      const managerConditions = [
        `recipient_id.eq.all`,
        `recipient_id.eq.*`,
      ];
      if (session?.email) {
        managerConditions.push(`recipient_id.eq.${session.email}`);
      }
      if (session?.barberId) {
        managerConditions.push(`recipient_id.eq.${session.barberId}`);
      }
      await db
        .from("notifications")
        .update({ read: true })
        .or(managerConditions.join(","));
      return NextResponse.json({ ok: true });
    }

    const filterConditions = [
      `recipient_id.eq.${actualRecipientId}`,
      `recipient_type.eq.all`,
      `recipient_id.eq.*`,
    ];

    await db
      .from("notifications")
      .update({ read: true })
      .or(filterConditions.join(","));
    return NextResponse.json({ ok: true });

  }

  if (body.id) {
    await db.from("notifications").update({ read: true }).eq("id", body.id);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Operação não especificada." }, { status: 400 });
}

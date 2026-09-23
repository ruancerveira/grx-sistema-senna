import { NextRequest, NextResponse } from "next/server";
import { requireStaffSession } from "@/lib/auth/staff-cookie";
import { jsonFail, jsonOk } from "@/lib/api/http";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { createAndDispatchNotification } from "@/lib/push/server";
import { formatISODate } from "@/lib/utils";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const session = await requireStaffSession();
  if (!session) return jsonFail("Não autorizado", 401);

  let body;
  try {
    body = await req.json();
  } catch {
    return jsonFail("Corpo inválido", 400);
  }

  const { date, startTime, endTime, reason } = body;
  if (!date || !startTime || !endTime || !reason) {
    return jsonFail("Parâmetros incompletos", 400);
  }

  const db = getSupabaseAdmin();
  if (!db) return jsonFail("Banco indisponível", 503);

  // Get all clients with plans or all clients
  // If no WhatsApp integration is active for broadcast, we'll dispatch via Push to the dashboard or to the clients if they have it
  // Given the project's push configuration, we'll simulate the broadcast by registering the notification
  
  const { data: clients, error } = await db.from("clients").select("id, name, phone");
  if (error || !clients) {
    return jsonFail("Erro ao buscar clientes", 500);
  }

  const title = "Aviso de Fechamento de Agenda";
  const messageBody = `Olá! Informamos que no dia ${formatISODate(date)} das ${startTime} às ${endTime} nossa agenda estará fechada.\nMotivo: ${reason}`;

  let successCount = 0;

  for (const client of clients) {
    // In a real scenario, this could hit a WhatsApp API via createAndDispatchNotification with a specific category
    // For now, we will dispatch it to the Push service which supports "client" recipientType
    await createAndDispatchNotification({
      recipientType: "client",
      recipientId: client.phone,
      title,
      body: messageBody,
      category: "system",
      priority: "high"
    });
    successCount++;
  }

  return jsonOk({ ok: true, disparos: successCount });
}

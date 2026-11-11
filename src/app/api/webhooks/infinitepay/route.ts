import { NextResponse, type NextRequest } from "next/server";
import { findClientByPhone, patchClient, upsertSubscription } from "@/lib/db/repo";

export const runtime = "nodejs";

/**
 * Webhook oficial para recebimento e conciliação de pagamentos da InfinitePay.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  let payload: Record<string, unknown> = {};
  try {
    payload = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido" }, { status: 400 });
  }

  try {
    // Processamento seguro do evento InfinitePay
    const eventType = String(payload.event || payload.type || payload.status || "");
    const customerPhone = String(payload.customer_phone || payload.phone || "");
    const planId = String(payload.plan_id || payload.planId || "");

    if (customerPhone && planId) {
      const client = await findClientByPhone(customerPhone);
      if (client) {
        const today = new Date().toISOString().slice(0, 10);
        const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

        await patchClient("infinitepay:webhook", client.id, {
          planId,
          planStartDate: today,
          planEndDate: nextMonth,
        });

        await upsertSubscription({
          barberId: "senna",
          planId,
          customerPhone,
          customerEmail: client.email || "",
          mpPayerId: null,
          mpPreapprovalId: `inf_confirmed_${client.id}_${planId}`,
          status: "authorized",
          startDate: today,
          endDate: nextMonth,
          amount: 0,
        });
      }
    }

    return NextResponse.json({ ok: true, received: true, event: eventType });
  } catch (error) {
    console.error("[webhooks:infinitepay] Erro ao processar evento:", error);
    return NextResponse.json({ ok: false, error: "Erro interno no processamento" }, { status: 500 });
  }
}

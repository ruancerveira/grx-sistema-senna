import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { createAndDispatchNotification } from "@/lib/push/server";
import { todayISO, tomorrowISO } from "@/lib/utils";
import { normalizePhone } from "@/lib/phone";
import { findBarber, listBarbers } from "@/lib/db/repositories/barbers";

export interface RemindersDispatchResult {
  success: boolean;
  tomorrowRemindersSent: number;
  todayRemindersSent: number;
  totalClientsNotified: number;
}

// Chave em memória para evitar reprocessamento na mesma instância ativa
const sentRemindersToday = new Set<string>();
let lastAutoCheckTimestamp = 0;
const AUTO_CHECK_INTERVAL_MS = 15 * 60 * 1000; // 15 minutos entre varreduras automáticas

/**
 * Disparador autônomo e invisível do sistema.
 * É executado em segundo plano quando o sistema recebe requisições,
 * garantindo que mesmo sem ação do gestor, a varredura ocorra no automático.
 */
export function autoRunRemindersBackground(): void {
  const now = Date.now();
  if (now - lastAutoCheckTimestamp < AUTO_CHECK_INTERVAL_MS) {
    return;
  }
  lastAutoCheckTimestamp = now;
  void dispatchDailyReminders().catch((err) => {
    console.error("[AutoReminders] Erro na varredura automática em background:", err);
  });
}

export async function dispatchDailyReminders(): Promise<RemindersDispatchResult> {
  const db = getSupabaseAdmin();
  if (!db) {
    return { success: false, tomorrowRemindersSent: 0, todayRemindersSent: 0, totalClientsNotified: 0 };
  }

  const today = todayISO();
  const tomorrow = tomorrowISO();

  let tomorrowCount = 0;
  let todayCount = 0;

  let barbersMap = new Map<string, { id: string; name: string }>();
  try {
    const barbers = await listBarbers();
    barbersMap = new Map(barbers.map((b) => [b.id, b]));
  } catch {
    // fallback seguro caso ocorra erro ao listar
  }

  // 1. Lembretes D-1 (Amanhã)
  const { data: tomorrowAppts } = await db
    .from("appointments")
    .select("id, date, time, status, barber_id, clients(name, phone), services(name)")
    .eq("date", tomorrow)
    .in("status", ["agendado", "confirmado"]);

  if (tomorrowAppts && tomorrowAppts.length > 0) {
    for (const appt of tomorrowAppts) {
      const client = appt.clients as any;
      const service = appt.services as any;
      const phone = client?.phone;
      if (!phone) continue;

      const dedupeKey = `remind_d1_${appt.id}_${today}`;
      if (sentRemindersToday.has(dedupeKey)) continue;

      const normPhone = normalizePhone(phone);
      // Verificação persistente no banco para evitar disparos duplicados após cold starts
      const { data: alreadySent } = await db
        .from("notifications")
        .select("id")
        .in("recipient_id", [phone, normPhone])
        .eq("category", "appointment_reminder")
        .gte("created_at", `${today}T00:00:00Z`)
        .contains("data", { appointmentId: appt.id, reminderType: "d1" })
        .maybeSingle();

      if (alreadySent) {
        sentRemindersToday.add(dedupeKey);
        continue;
      }

      const clientName = client.name ? client.name.split(" ")[0] : "Cliente";
      const serviceName = service?.name || "Corte";
      const barberName = barbersMap.get(appt.barber_id ?? "senna")?.name || "Studio Senna";

      const res = await createAndDispatchNotification({
        recipientType: "client",
        recipientId: phone,
        title: "✂️ Studio Senna: Seu corte é amanhã!",
        body: `Olá, ${clientName}! Seu horário para ${serviceName} com ${barberName} é amanhã às ${appt.time}. Toque para confirmar sua presença.`,
        category: "appointment_reminder",
        url: "/agendar?tab=appointments",
        data: {
          appointmentId: appt.id,
          date: appt.date,
          time: appt.time,
          reminderType: "d1",
          clientPhone: phone,
          barberId: appt.barber_id ?? "senna",
        },
        priority: "high",
      });

      if (res.success) {
        sentRemindersToday.add(dedupeKey);
        tomorrowCount++;
      }
    }
  }

  // 2. Lembretes D-0 (Hoje)
  const { data: todayAppts } = await db
    .from("appointments")
    .select("id, date, time, status, barber_id, clients(name, phone), services(name)")
    .eq("date", today)
    .in("status", ["agendado", "confirmado"]);

  if (todayAppts && todayAppts.length > 0) {
    for (const appt of todayAppts) {
      const client = appt.clients as any;
      const service = appt.services as any;
      const phone = client?.phone;
      if (!phone) continue;

      const dedupeKey = `remind_d0_${appt.id}_${today}`;
      if (sentRemindersToday.has(dedupeKey)) continue;

      const normPhone = normalizePhone(phone);
      // Verificação persistente no banco para o dia de hoje
      const { data: alreadySent } = await db
        .from("notifications")
        .select("id")
        .in("recipient_id", [phone, normPhone])
        .eq("category", "appointment_reminder")
        .gte("created_at", `${today}T00:00:00Z`)
        .contains("data", { appointmentId: appt.id, reminderType: "d0" })
        .maybeSingle();

      if (alreadySent) {
        sentRemindersToday.add(dedupeKey);
        continue;
      }

      const clientName = client.name ? client.name.split(" ")[0] : "Cliente";
      const serviceName = service?.name || "Corte";
      const barberName = barbersMap.get(appt.barber_id ?? "senna")?.name || "Studio Senna";

      const res = await createAndDispatchNotification({
        recipientType: "client",
        recipientId: phone,
        title: "💈 Studio Senna: Seu corte é hoje!",
        body: `Olá, ${clientName}! Seu horário para ${serviceName} com ${barberName} está confirmado para hoje às ${appt.time}. Estamos te aguardando!`,
        category: "appointment_reminder",
        url: "/agendar?tab=appointments",
        data: {
          appointmentId: appt.id,
          date: appt.date,
          time: appt.time,
          reminderType: "d0",
          clientPhone: phone,
          barberId: appt.barber_id ?? "senna",
        },
        priority: "high",
      });

      if (res.success) {
        sentRemindersToday.add(dedupeKey);
        todayCount++;
      }
    }
  }

  // 3. Pagamentos pendentes SOMENTE NO DIA DO VENCIMENTO
  const duePlansCount = await checkAndDispatchDuePlanPayments();

  return {
    success: true,
    tomorrowRemindersSent: tomorrowCount,
    todayRemindersSent: todayCount,
    totalClientsNotified: tomorrowCount + todayCount + duePlansCount,
  };
}

/**
 * Notifica o gestor sobre pagamentos e mensalidades pendentes
 * REGRA ESTRITA: SOMENTE NO DIA EXATO DO VENCIMENTO (due_date === today).
 * Inclui deduplicação no banco para garantir no máximo 1 alerta por assinante/dia.
 */
export async function checkAndDispatchDuePlanPayments(): Promise<number> {
  const db = getSupabaseAdmin();
  if (!db) return 0;

  const today = todayISO();
  let dueCount = 0;

  try {
    // 1. Carregar planos para ter nomes e valores
    const { data: plansData } = await db.from("plans").select("id, name, price, barber_id");
    const plansMap = new Map((plansData ?? []).map((p) => [p.id, p]));

    // 2. Verificar assinaturas do Mercado Pago com vencimento/renovação HOJE e pagamento pendente
    const { data: subsData } = await db
      .from("subscriptions")
      .select("*")
      .neq("status", "canceled");

    if (subsData && subsData.length > 0) {
      for (const sub of subsData) {
        // Vencimento strictly HOJE
        const dueDate = sub.next_payment_date || (sub.end_date ? String(sub.end_date).slice(0, 10) : null);
        if (dueDate !== today) continue;

        // Verifica se está com status pendente de confirmação de renovação (past_due ou pending)
        const isPending = sub.status === "past_due" || sub.status === "pending";

        if (!isPending) continue;

        const dedupeKey = `due_sub_${sub.id}_${today}`;
        if (sentRemindersToday.has(dedupeKey)) continue;

        // Checagem persistente no banco para evitar disparo duplicado
        const { data: alreadySent } = await db
          .from("notifications")
          .select("id")
          .eq("recipient_type", "manager")
          .eq("category", "plan_payment_due")
          .gte("created_at", `${today}T00:00:00Z`)
          .contains("data", { subId: sub.id, dueDate: today })
          .maybeSingle();

        if (alreadySent) {
          sentRemindersToday.add(dedupeKey);
          continue;
        }

        const plan = plansMap.get(sub.plan_id);
        const planName = plan?.name || "Plano Recorrente";
        const amount = Number(sub.amount) || Number(plan?.price ?? 0);
        const payerEmail = sub.customer_email || "Cliente MP";

        // Tenta achar nome do cliente pelo e-mail ou telefone
        let clientName = payerEmail.split("@")[0];
        let clientPhone = sub.customer_phone || "";
        if (sub.customer_email) {
          const { data: client } = await db
            .from("clients")
            .select("name, phone")
            .ilike("email", sub.customer_email.trim())
            .maybeSingle();
          if (client?.name) clientName = client.name;
          if (client?.phone && !clientPhone) clientPhone = client.phone;
        }

        const barberId = (sub.barber_id === "barbearia-caio" ? "senna" : sub.barber_id) || "senna";
        const barber = await findBarber(barberId);
        const barberEmail = barber?.email || "all";

        const res = await createAndDispatchNotification({
          recipientType: "manager",
          recipientId: barberEmail,
          title: "⚠️ Mensalidade Pendente - Vence Hoje",

          body: `O pagamento do plano "${planName}" de ${clientName} (R$ ${amount.toFixed(2).replace(".", ",")}) vence hoje e está pendente no Mercado Pago.`,
          category: "plan_payment_due",
          url: "/planos?tab=recorrentistas",
          data: {
            subId: sub.id,
            planId: sub.plan_id,
            planName,
            clientName,
            clientPhone,
            amount,
            dueDate: today,
            paymentMethod: "mercadopago",
          },
          priority: "high",
        });

        if (res.success) {
          sentRemindersToday.add(dedupeKey);
          dueCount++;
        }
      }
    }

    // 3. Verificar clientes com plano manual / PIX vencendo HOJE
    const { data: clientsWithPlan } = await db
      .from("clients")
      .select("id, name, phone, email, plan_id, default_price, plan_end_date, preferred_barber_id")
      .not("plan_id", "is", null);

    if (clientsWithPlan && clientsWithPlan.length > 0) {
      for (const client of clientsWithPlan) {
        if (!client.plan_end_date) continue;
        const endDateStr = String(client.plan_end_date).slice(0, 10);
        
        // REGRA ESTRITA: SOMENTE NO DIA DO VENCIMENTO
        if (endDateStr !== today) continue;

        const dedupeKey = `due_client_${client.id}_${today}`;
        if (sentRemindersToday.has(dedupeKey)) continue;

        // Checa se já não disparou hoje
        const { data: alreadySent } = await db
          .from("notifications")
          .select("id")
          .eq("recipient_type", "manager")
          .eq("category", "plan_payment_due")
          .gte("created_at", `${today}T00:00:00Z`)
          .contains("data", { clientId: client.id, dueDate: today })
          .maybeSingle();

        if (alreadySent) {
          sentRemindersToday.add(dedupeKey);
          continue;
        }

        const plan = plansMap.get(client.plan_id);
        const planName = plan?.name || "Plano de Assinatura";
        const amount = Number(client.default_price) || Number(plan?.price ?? 0);

        const clientBarberId = client.preferred_barber_id || plan?.barber_id || "senna";
        const barber = await findBarber(clientBarberId);
        const barberEmail = barber?.email || "all";

        const res = await createAndDispatchNotification({
          recipientType: "manager",
          recipientId: barberEmail,
          title: "⚠️ Mensalidade Pendente - Vence Hoje",

          body: `O plano "${planName}" de ${client.name} (R$ ${amount.toFixed(2).replace(".", ",")}) vence hoje e aguarda renovação via PIX/Balcão.`,
          category: "plan_payment_due",
          url: "/planos?tab=recorrentistas",
          data: {
            clientId: client.id,
            planId: client.plan_id,
            planName,
            clientName: client.name,
            clientPhone: client.phone,
            amount,
            dueDate: today,
            paymentMethod: "pix_manual",
          },
          priority: "high",
        });

        if (res.success) {
          sentRemindersToday.add(dedupeKey);
          dueCount++;
        }
      }
    }
  } catch (err) {
    console.error("[checkAndDispatchDuePlanPayments] Erro ao processar vencimentos:", err);
  }

  return dueCount;
}

export async function dispatchBroadcastPromo(params: {
  title: string;
  body: string;
  target?: "all" | "non_subscribers" | "subscribers";
}): Promise<{ success: boolean; dispatchedCount: number }> {
  const db = getSupabaseAdmin();
  if (!db) {
    return { success: false, dispatchedCount: 0 };
  }

  const result = await createAndDispatchNotification({
    recipientType: "client",
    recipientId: "*",
    title: params.title,
    body: params.body,
    category: "system",
    url: "/agendar",
    priority: "normal",
  });

  return { success: true, dispatchedCount: result.dispatchedCount };
}

export async function confirmCustomerPresence(
  appointmentId: string,
  phone: string
): Promise<{ ok: boolean; error?: string }> {
  const db = getSupabaseAdmin();
  if (!db) {
    return { ok: false, error: "Banco de dados não disponível." };
  }

  const phoneKey = normalizePhone(phone);
  const { data: appt, error: findErr } = await db
    .from("appointments")
    .select("id, date, time, status, barber_id, clients(id, name, phone), services(name)")
    .eq("id", appointmentId)
    .maybeSingle();

  if (findErr || !appt) {
    return { ok: false, error: "Agendamento não encontrado." };
  }

  const client = appt.clients as any;
  const clientPhone = client?.phone || "";
  const pReq = phoneKey;
  const pAppt = normalizePhone(clientPhone);
  const phoneMatch =
    pReq === pAppt ||
    (pReq.length >= 8 &&
      pAppt.length >= 8 &&
      (pReq.endsWith(pAppt.slice(-8)) || pAppt.endsWith(pReq.slice(-8))));

  if (!phoneMatch) {
    return { ok: false, error: "Você não tem permissão para confirmar este horário." };
  }

  const { error: updateErr } = await db
    .from("appointments")
    .update({ status: "confirmado" })
    .eq("id", appointmentId);

  if (updateErr) {
    return { ok: false, error: "Falha ao confirmar presença." };
  }

  const clientName = client?.name || "Cliente";
  const barber = await findBarber(appt.barber_id ?? "senna");
  const barberName = barber?.name || "Studio Senna";
  const barberEmail = barber?.email || "all";

  // Notificação instantânea para o barbeiro responsável no sistema e no celular
  try {
    await createAndDispatchNotification({
      recipientType: "manager",
      recipientId: barberEmail,
      title: "✅ Presença Confirmada!",
      body: `${clientName} confirmou presença para o corte em ${appt.date} às ${appt.time} com ${barberName}.`,
      category: "appointment_created",
      url: "/agendamentos",
      data: {
        appointmentId,
        date: appt.date,
        time: appt.time,
        clientName,
        status: "confirmado",
        barberId: appt.barber_id ?? "senna",
      },
      priority: "high",
    });
  } catch (err) {
    console.error("[confirmCustomerPresence] Erro ao disparar notificação push:", err);
  }

  return { ok: true };
}

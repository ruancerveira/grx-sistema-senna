import { admin, fail, writeAudit, safeNotify } from "./core";
import type { AgendaClosureInput } from "@/lib/validation";

/**
 * Insere fechamento de agenda em lote único (batch insert) particionado em blocos de 30 min.
 * Cancela agendamentos conflitantes em um único batch update atômico e notifica os clientes
 * de forma assíncrona/resiliente via Promise.allSettled, eliminando timeouts na interface.
 */
export async function insertAgendaClosure(
  actor: string,
  input: AgendaClosureInput,
): Promise<void> {
  const [sH, sM] = input.startTime.split(":").map(Number);
  const [eH, eM] = input.endTime.split(":").map(Number);
  let currentMin = sH * 60 + sM;
  const endMin = eH * 60 + eM;

  const rows: Array<{
    date: string;
    start_time: string;
    end_time: string;
    reason: string | null;
  }> = [];

  while (currentMin < endMin) {
    const nextMin = currentMin + 30;
    if (nextMin > endMin) break;
    const startStr = `${String(Math.floor(currentMin / 60)).padStart(2, "0")}:${String(
      currentMin % 60,
    ).padStart(2, "0")}`;
    const endStr = `${String(Math.floor(nextMin / 60)).padStart(2, "0")}:${String(
      nextMin % 60,
    ).padStart(2, "0")}`;
    rows.push({
      date: input.date,
      start_time: startStr,
      end_time: endStr,
      reason: input.reason ?? null,
    });
    currentMin = nextMin;
  }

  if (rows.length === 0) return;

  const db = admin();

  // 1. Inserção em lote único dos slots de fechamento
  const { error } = await db.from("agenda_closures").insert(rows);
  if (error) fail(error, "Falha ao fechar agenda.");

  await writeAudit(
    actor,
    "criar",
    "agenda_closure",
    null,
    `Agenda fechada em ${input.date} das ${input.startTime} às ${input.endTime}.`,
  );

  // 2. Detecção e cancelamento em lote de agendamentos conflitantes
  const { data: conflicts } = await db
    .from("appointments")
    .select(`
      id, time, date,
      clients ( name, phone )
    `)
    .eq("date", input.date)
    .in("status", ["agendado", "confirmado"]);

  if (conflicts && conflicts.length > 0) {
    const sMin = sH * 60 + sM;
    const eMin = eH * 60 + eM;

    const conflictingAppts = conflicts.filter((appt) => {
      if (!appt.time) return false;
      const [aH, aM] = appt.time.split(":").map(Number);
      const apptMin = aH * 60 + aM;
      return apptMin >= sMin && apptMin < eMin;
    });

    if (conflictingAppts.length > 0) {
      const conflictIds = conflictingAppts.map((a) => a.id);

      // Batch update atômico: cancela todos os agendamentos de uma só vez
      const { error: cancelError } = await db
        .from("appointments")
        .update({ status: "cancelado" })
        .in("id", conflictIds);

      if (cancelError) {
        fail(cancelError, "Falha ao cancelar agendamentos conflitantes em lote.");
      }

      // Auditoria e notificações paralelas sem risco de timeout
      await Promise.allSettled(
        conflictIds.map((id) =>
          writeAudit(
            "Sistema",
            "editar",
            "agendamento",
            id,
            "Cancelado automaticamente: agenda fechada pelo gestor.",
          ),
        ),
      );

      const notificationPromises = conflictingAppts
        .map((appt) => {
          const clientPhone = (appt.clients as unknown as { phone?: string })?.phone;
          const clientName =
            (appt.clients as unknown as { name?: string })?.name || "Cliente";

          if (!clientPhone) return null;

          const formattedDate = input.date.split("-").reverse().join("/");
          return safeNotify({
            recipientType: "client",
            recipientId: clientPhone,
            title: "Agendamento Cancelado",
            body: `Olá, ${clientName}. O seu agendamento das ${appt.time} do dia ${formattedDate} foi cancelado pois nossa agenda precisou ser fechada neste horário. Por favor, remarque um novo horário.`,
            category: "system",
            priority: "high",
          });
        })
        .filter((p): p is Promise<void> => p !== null);

      if (notificationPromises.length > 0) {
        await Promise.allSettled(notificationPromises);
      }
    }
  }
}

/**
 * Reabre agenda cancelando o fechamento (remove os blocos criados).
 */
export async function removeAgendaClosure(actor: string, id: string): Promise<void> {
  const db = admin();

  const { data: target } = await db
    .from("agenda_closures")
    .select("date, created_at")
    .eq("id", id)
    .single();

  if (target && target.created_at) {
    const { error } = await db
      .from("agenda_closures")
      .delete()
      .eq("date", target.date)
      .eq("created_at", target.created_at);
    if (error) fail(error, "Falha ao reabrir agenda em bloco.");
  } else {
    const { error } = await db.from("agenda_closures").delete().eq("id", id);
    if (error) fail(error, "Falha ao reabrir agenda.");
  }

  await writeAudit(
    actor,
    "excluir",
    "agenda_closure",
    id,
    "Agenda reaberta (fechamento cancelado).",
  );
}

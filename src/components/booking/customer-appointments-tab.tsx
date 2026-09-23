"use client";

import { useMemo, useState, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Clock3,
  Plus,
  Scissors,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import type { Appointment, Service } from "@/lib/types";
import { APPOINTMENT_STATUS_LABEL } from "@/lib/types";
import { formatBRL, formatISODate, isFutureSlot, todayISO } from "@/lib/utils";

interface CustomerAppointmentsTabProps {
  appointments: Appointment[];
  services: Service[];
  clientPhone: string;
  onGoToBooking: () => void;
  onCancelAppointment: (appointmentId: string) => Promise<{ ok: boolean; error?: string }>;
  onConfirmAppointment?: (appointmentId: string) => Promise<{ ok: boolean; error?: string }>;
  onStartReschedule?: (appointment: Appointment) => void;
}

export function CustomerAppointmentsTab({
  appointments,
  services,
  clientPhone,
  onGoToBooking,
  onCancelAppointment,
  onConfirmAppointment,
  onStartReschedule,
}: CustomerAppointmentsTabProps): ReactNode {
  const [cancelingAppt, setCancelingAppt] = useState<Appointment | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<{ id: string; type: "success" | "error"; text: string } | null>(null);

  const serviceMap = useMemo(() => {
    const map = new Map<string, Service>();
    services.forEach((s) => map.set(s.id, s));
    return map;
  }, [services]);

  const { upcoming, history } = useMemo(() => {
    const up: Appointment[] = [];
    const hist: Appointment[] = [];

    appointments.forEach((appt) => {
      const isFuture = isFutureSlot(appt.date, appt.time);
      const isAlive = appt.status === "agendado" || appt.status === "confirmado";
      if (isFuture && isAlive) {
        up.push(appt);
      } else {
        hist.push(appt);
      }
    });

    up.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    hist.sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));

    return { upcoming: up, history: hist };
  }, [appointments]);

  async function handleConfirmCancel(): Promise<void> {
    if (!cancelingAppt) return;
    setBusy(true);
    setErrorMsg(null);
    const result = await onCancelAppointment(cancelingAppt.id);
    setBusy(false);
    if (!result.ok) {
      setErrorMsg(result.error ?? "Não foi possível cancelar.");
      return;
    }
    setCancelingAppt(null);
  }

  async function handleConfirmPresence(appointmentId: string): Promise<void> {
    if (!onConfirmAppointment) return;
    setConfirmingId(appointmentId);
    setFeedbackMsg(null);
    const result = await onConfirmAppointment(appointmentId);
    setConfirmingId(null);
    if (result.ok) {
      setFeedbackMsg({
        id: appointmentId,
        type: "success",
        text: "Presença confirmada com sucesso! Nossa equipe foi avisada e aguarda você.",
      });
      setTimeout(() => {
        setFeedbackMsg((prev) => (prev?.id === appointmentId ? null : prev));
      }, 5000);
    } else {
      setFeedbackMsg({
        id: appointmentId,
        type: "error",
        text: result.error || "Não foi possível confirmar presença.",
      });
    }
  }

  const nextAppointment = upcoming[0] ?? null;
  const completedCount = history.filter((a) => a.status === "concluido").length;

  if (appointments.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Meus Agendamentos"
          description="Acompanhe seus horários agendados e histórico de cortes no Studio Senna."
          actions={
            <Button onClick={onGoToBooking}>
              <Plus className="h-4 w-4 mr-1.5" />
              Novo Agendamento
            </Button>
          }
        />
        <EmptyState
          icon={CalendarCheck}
          title="Nenhum agendamento encontrado"
          description="Você ainda não possui horários marcados. Escolha o melhor dia e reserve seu atendimento agora."
          action={
            <Button onClick={onGoToBooking} size="lg">
              <Plus className="h-4 w-4 mr-1.5" />
              Agendar corte agora
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header Oficial do Gestor */}
      <PageHeader
        title="Meus Agendamentos"
        description="Acompanhe seus horários marcados, confirme presença ou agende novos cortes com rapidez."
        actions={
          <Button onClick={onGoToBooking} className="shadow-md shadow-army-950/60">
            <Plus className="h-4 w-4 mr-1.5" />
            Novo Agendamento
          </Button>
        }
      />

      {/* Grid de StatCards Idênticos ao Gestor */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Próximo Horário"
          value={nextAppointment ? `${nextAppointment.time} · ${formatISODate(nextAppointment.date)}` : "Nenhum"}
          icon={Clock3}
          hint={nextAppointment ? "Seu próximo atendimento confirmado" : "Sem agendamentos futuros pendentes"}
          tone={nextAppointment ? "positive" : "default"}
        />

        <StatCard
          label="Agendamentos Ativos"
          value={String(upcoming.length)}
          icon={CalendarCheck}
          hint="Horários agendados ou confirmados"
          tone={upcoming.length > 0 ? "positive" : "default"}
        />

        <StatCard
          label="Cortes Concluídos"
          value={String(completedCount)}
          icon={Scissors}
          hint="Total de atendimentos finalizados"
          tone="default"
        />
      </div>

      {/* Seção 1: Próximos Cortes */}
      <section className="space-y-4">
        <div className="flex items-center justify-between border-b border-white/5 bg-white/[0.02] px-4 py-3 rounded-2xl border border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-army-800/50 bg-army-950/60 text-army-400">
              <CalendarCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Próximos Atendimentos</h2>
              <p className="text-xs text-zinc-500">Horários agendados com vaga garantida na cadeira</p>
            </div>
          </div>
          <Badge tone="army" dot pulse={upcoming.length > 0}>
            {upcoming.length} ativo{upcoming.length !== 1 ? "s" : ""}
          </Badge>
        </div>

        {upcoming.length === 0 ? (
          <Card interactive className="p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-zinc-400">
              <Clock className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-medium text-zinc-300">Você não tem nenhum horário futuro marcado.</p>
            <p className="mt-1 text-xs text-zinc-500">Escolha um serviço e garanta o seu horário na agenda.</p>
            <Button onClick={onGoToBooking} size="sm" className="mt-4">
              <Plus className="h-3.5 w-3.5 mr-1" />
              Escolher um horário
            </Button>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {upcoming.map((appt) => {
              const service = serviceMap.get(appt.serviceId);
              const isConfirmed = appt.status === "confirmado";

              return (
                <motion.div
                  key={appt.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <Card interactive className="flex flex-col justify-between gap-4 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-army-800/50 bg-army-950/60 text-army-400 shadow-sm">
                          <Scissors className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-semibold text-white text-base">
                            {service?.name ?? "Corte / Barba"}
                          </p>
                          <p className="text-xs text-zinc-400 mt-0.5">
                            {service ? `${service.durationMin} min` : ""} ·{" "}
                            {appt.price === 0 || appt.priceKind === "cortesia" ? (
                              <span className="font-semibold text-army-300 font-mono">R$ 0,00 (Incluso no Plano)</span>
                            ) : (
                              <span className="font-mono text-zinc-300">{formatBRL(appt.price)}</span>
                            )}
                          </p>
                        </div>
                      </div>

                      {isConfirmed ? (
                        <Badge tone="success" dot pulse>
                          Confirmado
                        </Badge>
                      ) : (
                        <Badge tone="army" dot>
                          {APPOINTMENT_STATUS_LABEL[appt.status]}
                        </Badge>
                      )}
                    </div>

                    <div className="rounded-xl border border-white/5 bg-black/40 p-3.5 text-xs text-zinc-300 space-y-1.5 font-mono">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 text-zinc-400">
                          <Calendar className="h-3.5 w-3.5 text-army-400" />
                          Data:
                        </span>
                        <strong className="text-zinc-200">{formatISODate(appt.date)}</strong>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 text-zinc-400">
                          <Clock className="h-3.5 w-3.5 text-army-400" />
                          Horário:
                        </span>
                        <strong className="text-white text-sm">{appt.time}</strong>
                      </div>
                    </div>

                    {/* Feedback contextual de confirmação */}
                    {feedbackMsg && feedbackMsg.id === appt.id ? (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`rounded-lg px-3 py-2 text-xs font-medium border ${
                          feedbackMsg.type === "success"
                            ? "bg-emerald-950/50 border-emerald-500/40 text-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.15)]"
                            : "bg-red-950/50 border-red-500/40 text-red-300"
                        }`}
                      >
                        {feedbackMsg.text}
                      </motion.div>
                    ) : null}

                    {/* Ações */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/5">
                      {!isConfirmed && onConfirmAppointment ? (
                        <Button
                          size="sm"
                          disabled={confirmingId === appt.id}
                          onClick={() => void handleConfirmPresence(appt.id)}
                          className="bg-gradient-to-r from-army-600 via-army-500 to-army-600 hover:from-army-500 hover:to-army-400 text-white font-semibold text-xs shadow-md shadow-army-950/60 active:scale-95 transition-all"
                        >
                          {confirmingId === appt.id ? (
                            <span className="flex items-center gap-1.5">
                              <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                              Confirmando...
                            </span>
                          ) : (
                            <span className="flex items-center gap-1.5">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Confirmar Presença
                            </span>
                          )}
                        </Button>
                      ) : (
                        <div className="text-[11px] font-medium text-emerald-400 flex items-center gap-1.5 font-mono">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Presença Garantida
                        </div>
                      )}

                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-zinc-500 hover:text-red-400 hover:bg-red-950/30 text-xs ml-auto transition-colors"
                        onClick={() => {
                          setErrorMsg(null);
                          setCancelingAppt(appt);
                        }}
                      >
                        Cancelar Horário
                      </Button>
                    </div>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      {/* Seção 2: Histórico de Atendimentos */}
      {history.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-white/5 bg-white/[0.02] px-4 py-3 rounded-2xl border border-white/10">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-zinc-400">
                <Scissors className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">Histórico de Atendimentos</h2>
                <p className="text-xs text-zinc-500">Cortes e serviços concluídos ou cancelados</p>
              </div>
            </div>
            <Badge tone="neutral">
              {history.length} registro{history.length !== 1 ? "s" : ""}
            </Badge>
          </div>

          <Card interactive className="divide-y divide-white/5 p-0 overflow-hidden">
            {history.map((appt) => {
              const service = serviceMap.get(appt.serviceId);
              const tone =
                appt.status === "concluido"
                  ? "success"
                  : appt.status === "cancelado"
                  ? "danger"
                  : "neutral";

              return (
                <div
                  key={appt.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 transition-colors hover:bg-white/[0.02]"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-400">
                      <Scissors className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {service?.name ?? "Atendimento"}
                      </p>
                      <p className="text-xs text-zinc-400 font-mono">
                        {formatISODate(appt.date)} às {appt.time}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="text-xs font-mono text-zinc-300">
                      {appt.price === 0 || appt.priceKind === "cortesia"
                        ? "Incluso no Plano"
                        : formatBRL(appt.price)}
                    </span>
                    <Badge tone={tone} dot>
                      {APPOINTMENT_STATUS_LABEL[appt.status]}
                    </Badge>
                  </div>
                </div>
              );
            })}
          </Card>
        </section>
      )}

      {/* Modal de Cancelamento Defensivo Idêntico ao Gestor */}
      <Modal
        open={cancelingAppt !== null}
        onClose={() => {
          if (!busy) setCancelingAppt(null);
        }}
        title="Cancelar Horário Agendado"
      >
        <p className="text-xs text-zinc-400 mb-3">
          Tem certeza de que deseja cancelar este agendamento? O horário será liberado para outros clientes.
        </p>
        <div className="space-y-4 pt-2">
          {cancelingAppt && (
            <div className="rounded-xl border border-army-800/40 bg-army-950/30 p-4 font-mono text-xs text-zinc-300 space-y-1">
              <p>
                <strong>Serviço:</strong> {serviceMap.get(cancelingAppt.serviceId)?.name ?? "Serviço"}
              </p>
              <p>
                <strong>Data:</strong> {formatISODate(cancelingAppt.date)} às {cancelingAppt.time}
              </p>
            </div>
          )}

          {errorMsg && (
            <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
              {errorMsg}
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                const target = cancelingAppt;
                setCancelingAppt(null);
                if (target && onStartReschedule) {
                  onStartReschedule(target);
                } else {
                  onGoToBooking();
                }
              }}
              className="border-army-500/40 bg-army-950/40 text-army-300 hover:bg-army-900/60 hover:text-white transition-all shadow-sm"
            >
              <Calendar className="h-4 w-4 mr-1.5 text-army-400" />
              Remarcar Horário
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => void handleConfirmCancel()}
            >
              {busy ? "Cancelando..." : "Confirmar Cancelamento"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

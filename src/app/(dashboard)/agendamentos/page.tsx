"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  Plus,
  RotateCcw,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { AppointmentFormDialog, type AppointmentFormSeed } from "@/components/agenda/appointment-form-dialog";
import { BookingLinkCard } from "@/components/agenda/booking-link-card";
import { TimeSlotBoard } from "@/components/agenda/time-slot-board";
import { WeekDayFilter } from "@/components/agenda/week-day-filter";
import { PaymentMethodModal } from "@/components/agenda/payment-method-modal";
import type { CheckoutProductItem } from "@/lib/types";
import { AgendaClosureModal } from "@/components/agenda/agenda-closure-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import {
  AGENDA_CONFIG,
  buildDayTimeline,
  buildWeekDays,
  countDayAppointments,
  formatWeekRange,
  isSameWeek,
  listAvailableStarts,
  shiftWeek,
} from "@/lib/agenda";
import { useBarberStore } from "@/lib/store";
import type { Appointment, StoreResult } from "@/lib/types";
import type { AppointmentInput } from "@/lib/validation";
import { formatBRL, todayISO } from "@/lib/utils";

import { ToggleValuesButton, CurrencyDisplay, useMaskedBRL } from "@/components/ui/values-visibility";

function seedFromSlot(date: string, time: string): AppointmentFormSeed {
  return {
    editingId: null,
    clientId: "",
    serviceId: "",
    date,
    time,
    price: "",
    status: "agendado",
    notes: "",
  };
}

function seedFromAppointment(appointment: Appointment): AppointmentFormSeed {
  return {
    editingId: appointment.id,
    clientId: appointment.clientId,
    serviceId: appointment.serviceId,
    date: appointment.date,
    time: appointment.time,
    price: String(appointment.price),
    status: appointment.status,
    notes: appointment.notes ?? "",
  };
}

export default function AppointmentsPage(): ReactNode {
  const appointments = useBarberStore((state) => state.appointments);
  const clients = useBarberStore((state) => state.clients);
  const services = useBarberStore((state) => state.services);
  const agendaClosures = useBarberStore((state) => state.agendaClosures);
  const createAppointment = useBarberStore((state) => state.createAppointment);
  const updateAppointment = useBarberStore((state) => state.updateAppointment);
  const setAppointmentStatus = useBarberStore((state) => state.setAppointmentStatus);
  const deleteAppointment = useBarberStore((state) => state.deleteAppointment);

  const today = todayISO();
  const [weekAnchor, setWeekAnchor] = useState<string>(() => todayISO());
  const [selectedDate, setSelectedDate] = useState<string>(() => todayISO());
  const [formSeed, setFormSeed] = useState<AppointmentFormSeed | null>(null);

  // Estados defensivos de cancelamento e exclusão
  const [cancelingId, setCancelingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isCanceling, setIsCanceling] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [paymentModalApptId, setPaymentModalApptId] = useState<string | null>(null);
  const [showCanceledSection, setShowCanceledSection] = useState<boolean>(false);
  const [isClosureModalOpen, setIsClosureModalOpen] = useState<boolean>(false);
  const [reopeningClosureId, setReopeningClosureId] = useState<string | null>(null);
  const [isReopening, setIsReopening] = useState<boolean>(false);

  const weekDays = useMemo(
    () => buildWeekDays(weekAnchor, today),
    [today, weekAnchor],
  );
  const dayChips = useMemo(
    () =>
      weekDays.map((day) => ({
        ...day,
        appointmentCount: countDayAppointments(day.iso, appointments),
      })),
    [appointments, weekDays],
  );
  const timeline = useMemo(
    () => buildDayTimeline(selectedDate, appointments, services, agendaClosures),
    [appointments, selectedDate, services, agendaClosures],
  );
  const selectedDay = weekDays.find((day) => day.iso === selectedDate);
  const busyCount = countDayAppointments(selectedDate, appointments);

  // Agendamentos cancelados especificamente no dia selecionado
  const canceledToday = useMemo(
    () => appointments.filter((a) => a.date === selectedDate && a.status === "cancelado"),
    [appointments, selectedDate],
  );

  const cancelingAppointment = useMemo(
    () => (cancelingId ? appointments.find((a) => a.id === cancelingId) : null),
    [appointments, cancelingId],
  );
  const deletingAppointment = useMemo(
    () => (deletingId ? appointments.find((a) => a.id === deletingId) : null),
    [appointments, deletingId],
  );

  const cancelingClientName = useMemo(() => {
    if (!cancelingAppointment) return "Cliente";
    return clients.find((c) => c.id === cancelingAppointment.clientId)?.name ?? "Cliente";
  }, [clients, cancelingAppointment]);

  const deletingClientName = useMemo(() => {
    if (!deletingAppointment) return "Cliente";
    return clients.find((c) => c.id === deletingAppointment.clientId)?.name ?? "Cliente";
  }, [clients, deletingAppointment]);

  const completingAppointment = useMemo(
    () => (paymentModalApptId ? appointments.find((a) => a.id === paymentModalApptId) : null),
    [appointments, paymentModalApptId],
  );
  const completingClientName = useMemo(() => {
    if (!completingAppointment) return undefined;
    return clients.find((c) => c.id === completingAppointment.clientId)?.name;
  }, [clients, completingAppointment]);
  const completingServiceName = useMemo(() => {
    if (!completingAppointment) return undefined;
    return services.find((s) => s.id === completingAppointment.serviceId)?.name;
  }, [services, completingAppointment]);

  const closeModal = useCallback((): void => {
    setFormSeed(null);
  }, []);

  const closeCancelModal = useCallback((): void => {
    if (!isCanceling) {
      setCancelingId(null);
      setActionError(null);
    }
  }, [isCanceling]);

  const closeDeleteModal = useCallback((): void => {
    if (!isDeleting) {
      setDeletingId(null);
      setActionError(null);
    }
  }, [isDeleting]);

  const closeReopenModal = useCallback((): void => {
    if (!isReopening) {
      setReopeningClosureId(null);
      setActionError(null);
    }
  }, [isReopening]);

  async function handleConfirmReopen() {
    if (!reopeningClosureId) return;
    setIsReopening(true);
    try {
      const res = await fetch("/api/staff/mutate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "deleteAgendaClosure",
          id: reopeningClosureId,
        }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error);

      // Fecha o modal IMEDIATAMENTE (UX limpa)
      setReopeningClosureId(null);
      setToastMessage("Agenda reaberta com sucesso!");
      setTimeout(() => setToastMessage(null), 3000);
      
      // Pull das novas infos em background sem travar a tela
      const store = useBarberStore.getState();
      void store.pullStaffState(true);
    } catch (err: any) {
      setActionError(err?.message || String(err) || "Erro ao reabrir agenda");
    } finally {
      setIsReopening(false);
    }
  }

  function selectWeekDate(iso: string): void {
    setSelectedDate(iso);
    setWeekAnchor(iso);
  }

  function goWeek(delta: number): void {
    const nextAnchor = shiftWeek(weekAnchor, delta);
    const nextDays = buildWeekDays(nextAnchor, today);
    const todayInWeek = nextDays.find((day) => day.iso === today);
    setWeekAnchor(nextAnchor);
    setSelectedDate(todayInWeek?.iso ?? nextDays[0]?.iso ?? nextAnchor);
  }

  function goCurrentWeek(): void {
    setWeekAnchor(today);
    setSelectedDate(today);
  }

  function firstFreeTime(date: string): string {
    const defaultService = services.find((service) => service.active);
    if (!defaultService) return AGENDA_CONFIG.openTime;
    return (
      listAvailableStarts({
        date,
        durationMin: defaultService.durationMin,
        appointments,
        services,
      })[0] ?? AGENDA_CONFIG.openTime
    );
  }

  function openCreate(time?: string): void {
    setFormSeed(seedFromSlot(selectedDate, time ?? firstFreeTime(selectedDate)));
  }

  async function handleConfirmClosure(payload: { date: string; startTime: string; endTime: string; reason: string }) {
    try {
      const res = await fetch("/api/staff/mutate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "createAgendaClosure",
          input: {
            date: payload.date,
            startTime: payload.startTime,
            endTime: payload.endTime,
            reason: payload.reason || null,
          }
        }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error);

      // Trigger notification if reason is provided
      if (payload.reason) {
        await fetch("/api/notifications/closure", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date: payload.date,
            startTime: payload.startTime,
            endTime: payload.endTime,
            reason: payload.reason,
          })
        }).catch(err => console.error("Falha ao enviar notificação", err));
      }

      setToastMessage("Agenda fechada com sucesso!");
      setTimeout(() => setToastMessage(null), 3000);
      
      // Reload state
      const store = useBarberStore.getState();
      await store.pullStaffState(true);
    } catch (err: any) {
      console.error("DEBUG FATAL:", err);
      fetch("/api/log", { method: "POST", body: JSON.stringify({ error: "FECHAR_AGENDA_ERROR", message: err?.message, stringified: String(err) }) }).catch(() => {});
      setActionError(err?.message || String(err) || "Erro ao fechar agenda");
    }
  }

  async function persistAppointment(input: AppointmentInput): Promise<StoreResult> {
    const result =
      formSeed?.editingId === null || formSeed === null
        ? await createAppointment(input)
        : await updateAppointment(formSeed.editingId, input);
    if (result.ok) {
      setSelectedDate(input.date);
      setWeekAnchor(input.date);
      setFormSeed(null);
      setToastMessage(formSeed?.editingId ? "Agendamento atualizado." : "Agendamento criado com sucesso.");
      setTimeout(() => setToastMessage(null), 3000);
    }
    return result;
  }

  async function handleConfirmCancel(): Promise<void> {
    if (!cancelingId) return;
    setIsCanceling(true);
    setActionError(null);
    const result = await setAppointmentStatus(cancelingId, "cancelado");
    setIsCanceling(false);
    if (!result.ok) {
      setActionError(result.error);
      return;
    }
    setCancelingId(null);
    setToastMessage("Agendamento cancelado com sucesso. O horário foi liberado na grade.");
    setTimeout(() => setToastMessage(null), 4000);
  }

  async function handleConfirmDelete(): Promise<void> {
    if (!deletingId) return;
    setIsDeleting(true);
    setActionError(null);
    const result = await deleteAppointment(deletingId);
    setIsDeleting(false);
    if (!result.ok) {
      setActionError(result.error);
      return;
    }
    setDeletingId(null);
    setToastMessage("Agendamento excluído do sistema.");
    setTimeout(() => setToastMessage(null), 4000);
  }

  function initiateComplete(id: string) {
    setPaymentModalApptId(id);
  }

  async function handleConfirmComplete(method: string, products?: CheckoutProductItem[]): Promise<void> {
    if (!paymentModalApptId) return;
    const id = paymentModalApptId;
    setPaymentModalApptId(null);
    setCompletingId(id);
    setActionError(null);
    const result = await setAppointmentStatus(id, "concluido", method, products);
    setCompletingId(null);
    if (result.ok) {
      setToastMessage("Agendamento marcado como conclu�do.");
      setTimeout(() => setToastMessage(null), 3000);
    } else {
      setActionError(result.error);
    }
  }

  async function handleReactivate(appointment: Appointment): Promise<void> {
    setActionError(null);
    const result = await setAppointmentStatus(appointment.id, "agendado");
    if (!result.ok) {
      setActionError(result.error);
      return;
    }
    setToastMessage(`Horário das ${appointment.time} reativado com sucesso.`);
    setTimeout(() => setToastMessage(null), 4000);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agenda"
        description="Semana de segunda a domingo. Corte e corte + sobrancelha ocupam 30 min; combos com barba ocupam 1 hora."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setIsClosureModalOpen(true)}>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Fechar Agenda
            </Button>
            <Button onClick={() => openCreate()}>
              <Plus className="h-4 w-4" />
              Novo agendamento
            </Button>
          </div>
        }
      />

      {/* Floating Toast & Error Notifications */}
      <AnimatePresence>
        {toastMessage ? (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300 shadow-[0_0_15px_-3px_rgba(52,211,153,0.15)]"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>{toastMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-emerald-400/80 hover:text-emerald-200 ml-3"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ) : null}

        {actionError ? (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300 shadow-[0_0_15px_-3px_rgba(244,63,94,0.15)]"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
              <span>{actionError}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-rose-400/80 hover:text-rose-200 ml-3"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <BookingLinkCard />

      <Card className="p-4 sm:p-5">
        <WeekDayFilter
          days={dayChips}
          selectedIso={selectedDate}
          rangeLabel={formatWeekRange(weekDays)}
          isCurrentWeek={isSameWeek(weekAnchor, today)}
          onSelect={selectWeekDate}
          onPrevWeek={() => goWeek(-1)}
          onNextWeek={() => goWeek(1)}
          onCurrentWeek={goCurrentWeek}
        />
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">
            {selectedDay
              ? `Dia ${selectedDay.dayNumber} ${selectedDay.weekdayShort}`
              : "Selecione um dia"}
            {selectedDay?.isToday ? " · hoje" : ""}
          </h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500">
            <Clock3 className="h-3.5 w-3.5" />
            {AGENDA_CONFIG.openTime}–{AGENDA_CONFIG.closeTime} · {busyCount} horário
            {busyCount === 1 ? "" : "s"} ocupado{busyCount === 1 ? "" : "s"}
          </p>
        </div>

        {canceledToday.length > 0 ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowCanceledSection(!showCanceledSection)}
            className="border-red-900/40 text-red-300 hover:bg-red-950/30"
          >
            <XCircle className="h-3.5 w-3.5 text-red-400 mr-1.5" />
            {canceledToday.length} cancelado{canceledToday.length > 1 ? "s" : ""} no dia
            {showCanceledSection ? (
              <ChevronUp className="h-3.5 w-3.5 ml-1 text-zinc-400" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 ml-1 text-zinc-400" />
            )}
          </Button>
        ) : null}
      </div>

      {/* Seção Colapsável de Agendamentos Cancelados do Dia */}
      <AnimatePresence>
        {showCanceledSection && canceledToday.length > 0 ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-xl border border-red-900/30 bg-red-950/15 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-red-300 flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
                  Cortes Cancelados em {selectedDay?.dayNumber} {selectedDay?.weekdayShort}
                </p>
                <span className="text-[11px] text-zinc-500">
                  Horários liberados para novos agendamentos
                </span>
              </div>

              <div className="space-y-2">
                {canceledToday.map((appt) => {
                  const client = clients.find((c) => c.id === appt.clientId);
                  const service = services.find((s) => s.id === appt.serviceId);
                  return (
                    <div
                      key={appt.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/5 bg-zinc-900/80 p-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-red-400">
                            {appt.time}
                          </span>
                          <span className="text-sm font-semibold text-zinc-200">
                            {client?.name ?? "Cliente"}
                          </span>
                          <Badge tone="danger">Cancelado</Badge>
                        </div>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          {service?.name ?? "Serviço"} · <CurrencyDisplay value={formatBRL(appt.price)} />
                          {appt.notes ? <span className="text-zinc-500"> · {appt.notes}</span> : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void handleReactivate(appt)}
                          title="Reativar agendamento"
                          className="text-xs border-zinc-700 hover:border-army-500 hover:text-army-300"
                        >
                          <RotateCcw className="h-3 w-3 mr-1" />
                          Reativar
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeletingId(appt.id)}
                          title="Excluir definitivamente"
                          className="hover:bg-red-950/40 hover:text-red-300 text-zinc-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {timeline.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Sem grade neste dia"
          description="Não há horários configurados para esta data."
        />
      ) : (
        <TimeSlotBoard
          items={timeline}
          variant="manage"
          clients={clients}
          services={services}
          onSelectFree={(time) => openCreate(time)}
          onSelectBusy={(appointment) => setFormSeed(seedFromAppointment(appointment))}
          onComplete={initiateComplete}
          onCancel={(id) => {
            setCancelingId(id);
          }}
          onDelete={setDeletingId}
          onRemoveClosure={setReopeningClosureId}
          completingId={completingId}
        />
      )}

      {/* Modal de Confirmação de Reabertura */}
      <Modal
        open={reopeningClosureId !== null}
        title="Reabrir Agenda"
        onClose={closeReopenModal}
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-300">
            Deseja realmente remover o bloqueio e reabrir este horário na grade?
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={closeReopenModal} disabled={isReopening}>
              Voltar
            </Button>
            <Button
              variant="primary"
              onClick={() => void handleConfirmReopen()}
              disabled={isReopening}
            >
              {isReopening ? "Reabrindo..." : "Confirmar Reabertura"}
            </Button>
          </div>
        </div>
      </Modal>

      <PaymentMethodModal
        isOpen={paymentModalApptId !== null}
        onClose={() => setPaymentModalApptId(null)}
        onConfirm={handleConfirmComplete}
        appointmentPrice={completingAppointment?.price}
        clientName={completingClientName}
        serviceName={completingServiceName}
      />
      <AgendaClosureModal
        isOpen={isClosureModalOpen}
        onClose={() => setIsClosureModalOpen(false)}
        onConfirm={handleConfirmClosure}
      />

      <AppointmentFormDialog
        open={formSeed !== null}
        seed={formSeed}
        clients={clients}
        services={services}
        appointments={appointments}
        onClose={closeModal}
        onPersist={persistAppointment}
      />

      {/* Modal de Confirmação de Cancelamento de Corte */}
      <Modal
        open={cancelingId !== null}
        title="Cancelar Agendamento"
        onClose={closeCancelModal}
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-300">
            Deseja realmente desmarcar o corte de{" "}
            <strong className="text-white font-semibold">{cancelingClientName}</strong> marcado
            para as <span className="font-mono text-army-400 font-bold">{cancelingAppointment?.time}</span>?
          </p>
          <div className="rounded-lg border border-amber-900/40 bg-amber-950/20 p-2.5 text-xs text-amber-300 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
            <span>O horário voltará a ficar disponível para outros clientes na grade.</span>
          </div>

          {actionError ? (
            <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
              {actionError}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={closeCancelModal} disabled={isCanceling}>
              Voltar
            </Button>
            <Button
              variant="danger"
              onClick={() => void handleConfirmCancel()}
              disabled={isCanceling}
            >
              <XCircle className="h-4 w-4" />
              {isCanceling ? "Cancelando..." : "Confirmar Cancelamento"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal de Exclusão Definitiva de Agendamento */}
      <Modal
        open={deletingId !== null}
        title="Excluir Agendamento"
        onClose={closeDeleteModal}
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-400">
            Excluir o agendamento de{" "}
            <span className="font-semibold text-white">{deletingClientName}</span> das{" "}
            <span className="font-mono text-zinc-200">{deletingAppointment?.time}</span> removerá
            definitivamente o registro.
          </p>

          {actionError ? (
            <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
              {actionError}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={closeDeleteModal} disabled={isDeleting}>
              Voltar
            </Button>
            <Button
              variant="danger"
              onClick={() => void handleConfirmDelete()}
              disabled={isDeleting}
            >
              <Trash2 className="h-4 w-4" />
              {isDeleting ? "Excluindo..." : "Excluir Definitivo"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}



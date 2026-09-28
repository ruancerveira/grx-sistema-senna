"use client";

import { useMemo, type ReactNode } from "react";
import { CalendarCheck, CalendarDays, CheckCircle2, Clock3, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { TimeSlotBoard } from "@/components/agenda/time-slot-board";
import { WeekDayFilter } from "@/components/agenda/week-day-filter";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  AGENDA_CONFIG,
  buildPublicDayTimeline,
  buildWeekDays,
  countDayAppointments,
  formatWeekRange,
  isSameWeek,
  listAvailableStarts,
  shiftWeek,
  type SlotOccupancy,
} from "@/lib/agenda";
import type { Service } from "@/lib/types";
import { formatBRL, formatISODate, isFutureSlot, todayISO } from "@/lib/utils";

interface BookingSlotStepProps {
  service: Service;
  occupancy: SlotOccupancy[];
  services: Service[];
  weekAnchor: string;
  selectedDate: string;
  selectedTime: string | null;
  onWeekAnchor: (iso: string) => void;
  onSelectDate: (iso: string) => void;
  onSelectTime: (time: string) => void;
  submitting?: boolean;
  isReschedule?: boolean;
  isCovered?: boolean;
  closures?: import("@/lib/types").AgendaClosure[];
}

export function BookingSlotStep({
  service,
  occupancy,
  services,
  weekAnchor,
  selectedDate,
  selectedTime,
  onWeekAnchor,
  onSelectDate,
  onSelectTime,
  submitting = false,
  isReschedule = false,
  isCovered = false,
  closures = [],
}: BookingSlotStepProps): ReactNode {
  const today = todayISO();
  const weekDays = useMemo(() => buildWeekDays(weekAnchor, today), [today, weekAnchor]);
  const dayChips = useMemo(
    () =>
      weekDays.map((day) => ({
        ...day,
        appointmentCount: countDayAppointments(day.iso, occupancy),
      })),
    [occupancy, weekDays],
  );
  const timeline = useMemo(() => {
    return buildPublicDayTimeline(selectedDate, occupancy, services, closures).filter((item) =>
      isFutureSlot(selectedDate, item.start),
    );
  }, [occupancy, selectedDate, services, closures]);
  const selectableStarts = useMemo(
    () =>
      listAvailableStarts({
        date: selectedDate,
        durationMin: service.durationMin,
        appointments: occupancy,
        services,
        closures,
      }).filter((time) => isFutureSlot(selectedDate, time)),
    [occupancy, selectedDate, service.durationMin, services, closures],
  );

  function selectWeekDate(iso: string): void {
    onSelectDate(iso);
    onWeekAnchor(iso);
  }

  function goWeek(delta: number): void {
    const nextAnchor = shiftWeek(weekAnchor, delta);
    const nextDays = buildWeekDays(nextAnchor, today);
    const todayInWeek = nextDays.find((day) => day.iso === today);
    onWeekAnchor(nextAnchor);
    onSelectDate(todayInWeek?.iso ?? nextDays[0]?.iso ?? nextAnchor);
  }

  const selectedDay = weekDays.find((day) => day.iso === selectedDate);

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <WeekDayFilter
          days={dayChips}
          selectedIso={selectedDate}
          rangeLabel={formatWeekRange(weekDays)}
          isCurrentWeek={isSameWeek(weekAnchor, today)}
          onSelect={selectWeekDate}
          onPrevWeek={() => goWeek(-1)}
          onNextWeek={() => goWeek(1)}
          onCurrentWeek={() => {
            onWeekAnchor(today);
            onSelectDate(today);
          }}
        />
      </Card>

      <div>
        <h2 className="text-sm font-semibold text-white">
          {selectedDay
            ? `${selectedDay.weekdayLong}, dia ${selectedDay.dayNumber}`
            : "Escolha um dia"}
        </h2>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500">
          <Clock3 className="h-3.5 w-3.5" />
          {AGENDA_CONFIG.openTime}–{AGENDA_CONFIG.closeTime} · {service.name} · {service.durationMin}{" "}
          min
        </p>
      </div>

      {timeline.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Nenhum horário neste dia"
          description="Este dia já passou ou a grade ainda não está disponível. Escolha outra data."
        />
      ) : (
        <>
          {selectableStarts.length === 0 ? (
            <p role="status" className="text-sm text-zinc-400">
              Nenhum horário livre para este serviço neste dia.
            </p>
          ) : null}
          <TimeSlotBoard
            items={timeline}
            variant="pick"
            selectedTime={selectedTime}
            services={services}
            selectableStarts={selectableStarts}
            onSelectFree={onSelectTime}
          />

          {selectedTime ? (
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="mt-6 rounded-2xl border border-army-500/40 bg-gradient-to-b from-army-950/80 via-ink-900/90 to-ink-950 p-4 sm:p-5 shadow-2xl shadow-black/80"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-army-600/20 border border-army-500/30 text-army-300">
                    <CalendarCheck className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-army-300 font-mono">
                        {isReschedule ? "Novo Horário Selecionado" : "Horário Selecionado"}
                      </span>
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    </div>
                    <p className="text-sm sm:text-base font-bold text-white truncate mt-0.5">
                      {service.name} · {formatISODate(selectedDate)} às {selectedTime}
                    </p>
                    <p className="text-xs text-zinc-400 font-mono mt-0.5">
                      {isReschedule
                        ? "Remarcação sem custos adicionais"
                        : isCovered
                        ? "R$ 0,00 · Incluso no seu plano de assinatura"
                        : `Valor: ${formatBRL(service.price)} · Pagamento no salão`}
                    </p>
                  </div>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  disabled={submitting}
                  className="w-full sm:w-auto font-bold bg-gradient-to-r from-army-600 via-army-500 to-army-600 hover:from-army-500 hover:to-army-400 text-white shadow-xl shadow-army-950/70 border border-army-400/40 active:scale-[0.98] transition-all px-6 py-3"
                >
                  {submitting ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      {isReschedule ? "Remarcando..." : "Confirmando..."}
                    </span>
                  ) : (
                    <span className="flex items-center justify-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-army-200" />
                      {isReschedule
                        ? "Confirmar Remarcação"
                        : isCovered
                        ? "Confirmar horário (R$ 0,00)"
                        : `Confirmar horário (${formatBRL(service.price)})`}
                    </span>
                  )}
                </Button>
              </div>
            </motion.div>
          ) : null}
        </>
      )}
    </div>
  );
}

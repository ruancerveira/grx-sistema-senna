"use client";

import { memo, useMemo, type ReactNode } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Pencil, Trash2, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppointmentWhatsAppButton } from "@/components/appointments/whatsapp-button";
import type { PublicTimelineItem, TimelineItem } from "@/lib/agenda";
import { AGENDA_CONFIG } from "@/lib/agenda";
import type { Appointment, Client, Service } from "@/lib/types";
import { APPOINTMENT_STATUS_LABEL } from "@/lib/types";
import { cn, formatBRL, todayISO } from "@/lib/utils";

const STATUS_TONE = {
  agendado: "army",
  confirmado: "army",
  concluido: "success",
  cancelado: "danger",
} as const;

const SLOT_ROW_PX = 52;

interface TimeSlotBoardProps {
  items: ReadonlyArray<TimelineItem | PublicTimelineItem>;
  variant: "manage" | "pick";
  selectedTime?: string | null;
  clients?: readonly Client[];
  services: readonly Service[];
  /** Quando informado (variant pick), só estes inícios ficam clicáveis. */
  selectableStarts?: readonly string[];
  onSelectFree: (time: string) => void;
  onSelectBusy?: (appointment: Appointment) => void;
  onComplete?: (id: string) => void;
  onCancel?: (id: string) => void;
  onDelete?: (id: string) => void;
  onRemoveClosure?: (id: string) => void;
  completingId?: string | null;
}

export const TimeSlotBoard = memo(function TimeSlotBoard({
  items,
  variant,
  selectedTime = null,
  clients = [],
  services,
  selectableStarts,
  onSelectFree,
  onSelectBusy,
  onComplete,
  onCancel,
  onDelete,
  onRemoveClosure,
  completingId,
}: TimeSlotBoardProps): ReactNode {
  const selectable = useMemo(() => new Set(selectableStarts ?? []), [selectableStarts]);
  const clientsMap = useMemo(() => new Map<string, Client>(clients.map((c) => [c.id, c])), [clients]);
  const servicesMap = useMemo(() => new Map<string, Service>(services.map((s) => [s.id, s])), [services]);

  return (
    <div className="space-y-2">
      <motion.ol
        initial="hidden"
        animate="visible"
        variants={{ visible: { transition: { staggerChildren: 0.02 } } }}
        className="relative space-y-1.5"
      >
        <span
          aria-hidden
          className="absolute top-2 bottom-2 left-[2.15rem] w-px bg-gradient-to-b from-army-600/40 via-white/5 to-transparent"
        />
        {items.map((item) => (
          <motion.li
            key={`${item.kind}-${item.start}`}
            variants={{ hidden: { opacity: 0, y: 8 }, visible: { opacity: 1, y: 0 } }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
          >
            {item.kind === "free" ? (
              <FreeSlot
                start={item.start}
                selected={selectedTime === item.start}
                variant={variant}
                pickable={variant === "manage" || selectable.has(item.start)}
                onSelect={onSelectFree}
              />
            ) : item.kind === "closure" ? (
              <ClosureSlot item={item} onRemove={onRemoveClosure} />
            ) : (
              <BusySlot
                item={item}
                variant={variant}
                clientsMap={clientsMap}
                servicesMap={servicesMap}
                onSelectBusy={onSelectBusy}
                onComplete={onComplete}
                onCancel={onCancel}
                onDelete={onDelete}
                completingId={completingId}
              />
            )}
          </motion.li>
        ))}
      </motion.ol>
    </div>
  );
});

const ClosureSlot = memo(function ClosureSlot({
  item,
  onRemove,
}: {
  item: any;
  onRemove?: (id: string) => void;
}) {
  return (
    <div
      className="relative ml-16 flex rounded-xl overflow-hidden border border-amber-500/20 bg-amber-500/5 shadow-inner group transition-colors hover:bg-amber-500/10"
      style={{
        height: item.spanSlots * SLOT_ROW_PX + (item.spanSlots - 1) * 6,
      }}
    >
      <div className="absolute top-3 -left-[4.25rem] w-12 text-right text-[11px] font-medium tracking-wide text-zinc-500">
        {item.start}
      </div>
      <div className="absolute inset-y-0 left-0 w-1 bg-amber-500" />
      <div className="flex h-full w-full flex-col px-4 py-3 justify-center text-amber-200">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold tracking-wide flex items-center gap-2">
            <XCircle className="h-4 w-4" /> Agenda Fechada
          </span>
          {onRemove && item.closureId && (
            <button
              onClick={() => onRemove(item.closureId)}
              className="text-xs font-medium text-amber-400 hover:text-amber-200 transition-colors flex items-center gap-1 bg-amber-500/10 px-2 py-1 rounded-md"
            >
              Reabrir
            </button>
          )}
        </div>
        {item.reason && <p className="mt-1 truncate text-xs text-amber-500/80">{item.reason}</p>}
      </div>
    </div>
  );
});

const FreeSlot = memo(function FreeSlot({
  start,
  selected,
  variant,
  pickable,
  onSelect,
}: {
  start: string;
  selected: boolean;
  variant: "manage" | "pick";
  pickable: boolean;
  onSelect: (time: string) => void;
}): ReactNode {
  const label =
    variant === "pick"
      ? pickable
        ? selected
          ? "Horário selecionado"
          : "Horário disponível"
        : "Não cabe neste serviço"
      : "Horário disponível";

  return (
    <button
      type="button"
      onClick={() => onSelect(start)}
      disabled={!pickable}
      aria-pressed={selected}
      className={cn(
        "group flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left",
        "transition-all duration-150 active:scale-[0.99]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400",
        "disabled:pointer-events-none disabled:opacity-35 disabled:border-zinc-800/60 disabled:bg-zinc-950/30",
        selected
          ? "border-army-400 bg-army-900/60 shadow-[0_0_20px_rgba(118,143,69,0.3)] ring-2 ring-army-400/80"
          : "border-army-600/25 bg-army-950/20 hover:border-army-500/50 hover:bg-army-950/40",
      )}
      style={{ minHeight: SLOT_ROW_PX }}
    >
      <TimeRail time={start} tone={selected ? "active-free" : "free"} />
      <div className="flex items-center gap-2.5">
        <span
          className={cn(
            "h-2 w-2 rounded-full transition-all",
            selected
              ? "bg-white shadow-[0_0_8px_#ffffff]"
              : "bg-army-400 shadow-[0_0_8px_rgba(148,171,98,0.8)] group-hover:scale-110",
          )}
        />
        <span
          className={cn(
            "text-sm font-medium tracking-tight",
            selected
              ? "text-white font-bold"
              : "text-zinc-300 group-hover:text-white",
          )}
        >
          {label}
        </span>
      </div>
      <span className="ml-auto text-[11px] text-army-400/70 font-mono opacity-0 transition-opacity group-hover:opacity-100">
        {AGENDA_CONFIG.slotMinutes} min
      </span>
    </button>
  );
});

const BusySlot = memo(function BusySlot({
  item,
  variant,
  clientsMap,
  servicesMap,
  onSelectBusy,
  onComplete,
  onCancel,
  onDelete,
  completingId,
}: {
  item: Extract<TimelineItem | PublicTimelineItem, { kind: "busy" }>;
  variant: "manage" | "pick";
  clientsMap: Map<string, Client>;
  servicesMap: Map<string, Service>;
  onSelectBusy?: (appointment: Appointment) => void;
  onComplete?: (id: string) => void;
  onCancel?: (id: string) => void;
  onDelete?: (id: string) => void;
  completingId?: string | null;
}): ReactNode {
  if (variant === "pick" || !("appointment" in item)) {
    return (
      <article
        aria-label={`Horário ${item.start} ocupado`}
        className="overflow-hidden rounded-xl border border-zinc-800/80 bg-zinc-900/60 opacity-80 backdrop-blur-sm"
        style={{ minHeight: item.spanSlots * SLOT_ROW_PX }}
      >
        <div className="flex h-full flex-wrap items-center gap-3 px-3 py-2.5">
          <TimeRail time={item.start} tone="busy" />
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="h-2 w-2 rounded-full bg-zinc-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-zinc-400">Ocupado</p>
              <p className="text-xs text-zinc-600 font-mono">
                {item.start}–{item.end}
              </p>
            </div>
          </div>
        </div>
      </article>
    );
  }

  const appointment = item.appointment;
  const service = servicesMap.get(appointment.serviceId);
  const client = clientsMap.get(appointment.clientId);
  const clientName = client?.name ?? "Cliente removido";
  const today = todayISO();
  const hasPlan = Boolean(client?.planId);
  const isExpiredPlan = hasPlan && Boolean(client?.planEndDate) && client!.planEndDate!.slice(0, 10) < today;

  const isBirthday = client?.birthDate && client.birthDate.substring(5, 10) === today.substring(5, 10);

  const canAct =
    appointment.status !== "concluido" && appointment.status !== "cancelado";
  const isThisCompleting = completingId === appointment.id;

  return (
    <article
      className="overflow-hidden rounded-xl border border-white/10 bg-zinc-900/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.03),0_4px_20px_rgba(0,0,0,0.5)]"
      style={{ minHeight: item.spanSlots * SLOT_ROW_PX }}
    >
      <div className="flex h-full flex-col sm:flex-row sm:items-center justify-between gap-3 px-3 py-2.5">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <TimeRail time={item.start} tone="busy" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <span className="h-1.5 w-1.5 rounded-full bg-zinc-500 shrink-0" />
              <p className="truncate text-sm font-semibold text-white tracking-tight">
                {clientName}
              </p>
              {isBirthday && (
                <span className="inline-flex items-center rounded-md border border-fuchsia-500/40 bg-fuchsia-500/15 px-1.5 py-0.5 text-[10px] font-bold text-fuchsia-300 shrink-0 shadow-[0_0_8px_rgba(217,70,239,0.2)]">
                  🎂 Aniversariante
                </span>
              )}
              {hasPlan && (
                isExpiredPlan ? (
                  <span className="inline-flex items-center rounded-md border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 shrink-0">
                    Plano Vencido · Cobrar
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 shrink-0">
                    Plano Ativo
                  </span>
                )
              )}
            </div>
            <p className="truncate text-xs text-zinc-400 mt-0.5 font-sans">
              {service?.name ?? "Serviço"} · <span className="font-mono text-zinc-300">{item.start}–{item.end}</span> · <span className="font-mono font-medium text-army-300">{formatBRL(appointment.price)}</span>
              {appointment.notes ? <span className="text-zinc-500"> · {appointment.notes}</span> : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 border-t sm:border-t-0 border-white/5 pt-2 sm:pt-0">
          <div className="flex items-center gap-1.5">
            {appointment.priceKind === "tabela" && hasPlan && !isExpiredPlan ? (
              <Badge tone="success">Plano - R$ 0,00</Badge>
            ) : appointment.priceKind !== "tabela" ? (
              <Badge tone={appointment.priceKind === "cortesia" ? "cortesia" : "desconto"}>
                {appointment.priceKind === "cortesia" ? "Cortesia" : "Desconto"}
              </Badge>
            ) : null}
            <Badge tone={STATUS_TONE[appointment.status]} dot pulse={appointment.status === "agendado"}>
              {APPOINTMENT_STATUS_LABEL[appointment.status]}
            </Badge>
          </div>
          {variant === "manage" ? (
            <div className="flex items-center gap-1">
              <AppointmentWhatsAppButton
                phone={client?.phone}
                clientName={clientName}
                date={appointment.date}
                time={appointment.time}
                serviceName={service?.name}
                size="sm"
              />
              {canAct ? (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    title="Marcar como concluído"
                    className="hover:bg-emerald-950/40 hover:text-emerald-300 disabled:opacity-50"
                    disabled={isThisCompleting}
                    onClick={() => onComplete?.(appointment.id)}
                  >
                    <CheckCircle2 className={cn("h-4 w-4 text-emerald-400", isThisCompleting && "animate-spin")} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    title="Cancelar agendamento"
                    className="hover:bg-red-950/40 hover:text-red-300"
                    onClick={() => onCancel?.(appointment.id)}
                  >
                    <XCircle className="h-4 w-4 text-rose-400" />
                  </Button>
                </>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                title="Editar"
                className="hover:bg-white/5 hover:text-white"
                onClick={() => onSelectBusy?.(appointment)}
              >
                <Pencil className="h-4 w-4 text-zinc-400 hover:text-white" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                title="Excluir"
                className="hover:bg-red-950/40 hover:text-red-300"
                onClick={() => onDelete?.(appointment.id)}
              >
                <Trash2 className="h-4 w-4 text-zinc-500 hover:text-rose-400" />
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
});

const TimeRail = memo(function TimeRail({
  time,
  tone,
}: {
  time: string;
  tone: "free" | "active-free" | "busy";
}): ReactNode {
  return (
    <div
      className={cn(
        "relative z-10 flex h-10 w-14 shrink-0 items-center justify-center rounded-lg border text-sm font-mono transition-all",
        tone === "free" &&
          "border-army-600/40 bg-army-950/70 text-army-300 font-bold tracking-tight shadow-[0_0_10px_rgba(118,143,69,0.15)]",
        tone === "active-free" &&
          "border-army-400 bg-army-500 text-ink-950 font-black shadow-[0_0_15px_rgba(148,171,98,0.5)]",
        tone === "busy" &&
          "border-zinc-800 bg-zinc-900 text-zinc-400 font-semibold",
      )}
    >
      {time}
    </div>
  );
});

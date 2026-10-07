"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock3,
  RefreshCw,
  Scissors,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { BarberPicker } from "@/components/booking/barber-picker";
import { BookingConfirmation } from "@/components/booking/booking-confirmation";
import { BookingDetailsForm } from "@/components/booking/booking-details-form";
import { BookingSkeleton } from "@/components/booking/booking-skeleton";
import { BookingSlotStep } from "@/components/booking/booking-slot-step";
import { ServicePicker } from "@/components/booking/service-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { AGENDA_CONFIG, toSlotOccupancy } from "@/lib/agenda";
import { STUDIO_NAME } from "@/lib/brand";
import { isServiceCoveredByPlan, type CustomPlanDetails } from "@/lib/plans";
import { useBarberStore, useStoreReady } from "@/lib/store";
import type { Appointment, Barber, Plan, Service } from "@/lib/types";
import { cn, formatBRL, formatISODate, todayISO } from "@/lib/utils";

interface Draft {
  serviceId: string | null;
  barberId: string;
  date: string;
  weekAnchor: string;
  time: string | null;
  name: string;
  phone: string;
  notes: string;
}

interface BookingWizardProps {
  initialClient?: {
    name: string;
    phone: string;
    preferredBarberId?: string | null;
  };
  preferredBarberId?: string | null;
  reschedulingAppointment?: Appointment | null;
  onCancelReschedule?: () => void;
  onBookingSuccess?: () => void;
  onGoToAppointments?: () => void;
  onGoToPlans?: () => void;
  hideSubscriptionBanner?: boolean;
  hasActivePlan?: boolean;
  clientPlanName?: string | null;
  clientPlan?: Plan | null;
  customDetails?: CustomPlanDetails | null;
}

function emptyDraft(
  initialClient?: { name: string; phone: string; preferredBarberId?: string | null },
  defaultBarberId = "senna",
): Draft {
  const today = todayISO();
  return {
    serviceId: null,
    barberId: defaultBarberId,
    date: today,
    weekAnchor: today,
    time: null,
    name: initialClient?.name ?? "",
    phone: initialClient?.phone ?? "",
    notes: "",
  };
}

export function BookingWizard({
  initialClient,
  preferredBarberId,
  reschedulingAppointment = null,
  onCancelReschedule,
  onBookingSuccess,
  onGoToAppointments,
  onGoToPlans,
  hideSubscriptionBanner = false,
  hasActivePlan = false,
  clientPlanName,
  clientPlan = null,
  customDetails = null,
}: BookingWizardProps): ReactNode {
  const ready = useStoreReady();
  const barbers = useBarberStore((state) => state.barbers);
  const activeBarbers = useMemo(() => {
    if (barbers && barbers.length > 0) {
      return barbers.filter((b) => b.active);
    }
    return [
      { id: "senna", name: "Caio Miranda", slug: "senna", active: true },
      { id: "barber-2", name: "Will Senna", slug: "barber-2", active: true },
    ];
  }, [barbers]);

  const effectivePreferred = preferredBarberId || initialClient?.preferredBarberId;
  const defaultBarberId = useMemo(() => {
    if (effectivePreferred && activeBarbers.some((b) => b.id === effectivePreferred)) {
      return effectivePreferred;
    }
    return activeBarbers[0]?.id ?? "senna";
  }, [effectivePreferred, activeBarbers]);

  const services = useBarberStore((state) => state.services);
  const appointments = useBarberStore((state) => state.appointments);
  const agendaClosures = useBarberStore((state) => state.agendaClosures);
  const occupancyRemote = useBarberStore((state) => state.occupancy);
  const occupancy = useMemo(() => {
    return occupancyRemote;
  }, [occupancyRemote]);

  const bookPublicAppointment = useBarberStore(
    (state) => state.bookPublicAppointment,
  );
  const reschedulePublicAppointment = useBarberStore(
    (state) => state.reschedulePublicAppointment,
  );

  const [draft, setDraft] = useState<Draft | null>(null);
  const [done, setDone] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);


  useEffect(() => {
    if (ready && draft === null) {
      if (reschedulingAppointment) {
        setDraft({
          serviceId: reschedulingAppointment.serviceId,
          barberId: reschedulingAppointment.barberId ?? defaultBarberId,
          date:
            reschedulingAppointment.date >= todayISO()
              ? reschedulingAppointment.date
              : todayISO(),
          weekAnchor: todayISO(),
          time: null,
          name: initialClient?.name ?? "",
          phone: initialClient?.phone ?? "",
          notes: reschedulingAppointment.notes ?? "",
        });
      } else {
        setDraft(emptyDraft(initialClient, defaultBarberId));
      }
    }
  }, [ready, draft, initialClient, reschedulingAppointment, defaultBarberId]);

  // Se entrar ou mudar o agendamento a ser remarcado
  useEffect(() => {
    if (reschedulingAppointment) {
      setDraft({
        serviceId: reschedulingAppointment.serviceId,
        barberId: reschedulingAppointment.barberId ?? defaultBarberId,
        date:
          reschedulingAppointment.date >= todayISO()
            ? reschedulingAppointment.date
            : todayISO(),
        weekAnchor: todayISO(),
        time: null,
        name: initialClient?.name ?? "",
        phone: initialClient?.phone ?? "",
        notes: reschedulingAppointment.notes ?? "",
      });
    }
  }, [reschedulingAppointment, initialClient, defaultBarberId]);

  // Sincroniza barberId caso ainda não definido
  useEffect(() => {
    if (draft && !draft.barberId && defaultBarberId) {
      setDraft((curr) => (curr ? { ...curr, barberId: defaultBarberId } : null));
    }
  }, [draft, defaultBarberId]);

  // Atualizar dados se initialClient mudar (fora do modo de remarcação)
  useEffect(() => {
    if (initialClient && draft && !reschedulingAppointment) {
      if (
        initialClient.phone !== draft.phone ||
        (initialClient.name && !draft.name)
      ) {
        setDraft((curr) =>
          curr
            ? {
                ...curr,
                name: initialClient.name || curr.name,
                phone: initialClient.phone || curr.phone,
              }
            : null,
        );
      }
    }
  }, [initialClient, reschedulingAppointment]);

  const activeServices = useMemo(() => {
    let list = services.filter((service) => service.active);
    if (draft?.barberId) {
      list = list.filter((s) => (s.barberId ?? "senna") === draft.barberId);
    }
    return list;
  }, [services, draft?.barberId]);
  const selectedService =
    activeServices.find((service) => service.id === draft?.serviceId) ?? null;

  const selectedBarberId = draft?.barberId ?? defaultBarberId;
  const barberOccupancy = useMemo(() => {
    return occupancy.filter(
      (slot) => (slot.barberId ?? "senna") === selectedBarberId,
    );
  }, [occupancy, selectedBarberId]);

  const patchDraft = useCallback((partial: Partial<Draft>): void => {
    setDraft((current) =>
      current === null ? current : { ...current, ...partial },
    );
  }, []);

  function resetWizard(): void {
    setDraft(emptyDraft(initialClient, defaultBarberId));
    setError(null);
    setSubmitting(false);
    setDone(false);
  }

  if (!ready || draft === null) {
    return <BookingSkeleton />;
  }

  // Sem nenhum serviço ativo em toda a barbearia: agenda realmente indisponível.
  // Se apenas o profissional selecionado não tem serviços, mantém o seletor visível
  // para o cliente trocar de profissional.
  const hasAnyActiveService = services.some((service) => service.active);
  if (!hasAnyActiveService) {
    return (
      <EmptyState
        icon={Scissors}
        title="Agenda fechada"
        description="Nenhum serviço está disponível no momento. Fale com a barbearia."
      />
    );
  }

  const isCovered =
    selectedService && clientPlan
      ? isServiceCoveredByPlan(selectedService.id, clientPlan, customDetails)
      : false;

  if (done && selectedService && draft.time) {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <BookingConfirmation
          name={draft.name}
          service={selectedService}
          date={draft.date}
          time={draft.time}
          onReset={resetWizard}
          hasActivePlan={hasActivePlan}
          isCovered={isCovered}
          isRescheduled={Boolean(reschedulingAppointment)}
        />
        {onGoToAppointments && (
          <div className="flex justify-center pt-2">
            <Button
              variant="outline"
              size="lg"
              className="w-full border-army-600/50 bg-army-950/30 text-army-200 hover:bg-army-900/40"
              onClick={onGoToAppointments}
            >
              <CalendarCheck className="h-4 w-4" />
              Ver em Meus Agendamentos
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <form
      className="space-y-6 pb-40 sm:pb-36 lg:pb-28"
      noValidate
      onSubmit={(event) => {
        void handleSubmit(event, {
          draft,
          selectedService,
          bookPublicAppointment,
          reschedulePublicAppointment,
          reschedulingAppointment,
          setError,
          setSubmitting,
          setDone: (val) => {
            setDone(val);
            if (val && onBookingSuccess) {
              onBookingSuccess();
            }
          },
        });
      }}
    >
      {/* Banner de Remarcação Ativa */}
      {reschedulingAppointment && (
        <div className="rounded-2xl border border-army-500/40 bg-gradient-to-r from-army-950/90 via-[#0d1410] to-[#070b08] p-4 sm:p-5 backdrop-blur-xl shadow-lg shadow-army-950/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in fade-in duration-300">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-army-500/20 text-army-300 border border-army-500/30 mt-0.5">
              <RefreshCw className="h-5 w-5 animate-spin text-army-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold uppercase tracking-wider text-army-300 font-mono">
                  Modo de Remarcação Ativo
                </span>
                <Badge tone="army" dot>
                  Atual: {formatISODate(reschedulingAppointment.date)} às{" "}
                  {reschedulingAppointment.time}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-zinc-300 leading-relaxed max-w-xl">
                Escolha o novo dia e horário para seu atendimento. Caso mude de
                ideia e não confirme, seu horário anterior continuará 100%
                garantido na barbearia.
              </p>
            </div>
          </div>
          {onCancelReschedule && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCancelReschedule}
              className="shrink-0 border-white/10 bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white text-xs shadow-sm"
            >
              Cancelar Remarcação (Manter Atual)
            </Button>
          )}
        </div>
      )}

      <BookingHeader
        hideSubscriptionBanner={
          hideSubscriptionBanner || Boolean(reschedulingAppointment)
        }
        onGoToPlans={onGoToPlans}
      />
      <div className="grid items-start gap-6 lg:grid-cols-5">
        <BookingSidebar
          barbers={activeBarbers}
          services={activeServices}
          draft={draft}
          onPatch={patchDraft}
          isClientPreFilled={Boolean(initialClient?.phone)}
          hasActivePlan={hasActivePlan}
          clientPlanName={clientPlanName}
          clientPlan={clientPlan}
          customDetails={customDetails}
        />
        <section className="lg:col-span-3" aria-labelledby="booking-slot-title">
          <h2 id="booking-slot-title" className="sr-only">
            Dia e horário
          </h2>
          {selectedService ? (
            <BookingSlotStep
              service={selectedService}
              occupancy={barberOccupancy}
              services={activeServices}
              weekAnchor={draft.weekAnchor}
              selectedDate={draft.date}
              selectedTime={draft.time}
              onWeekAnchor={(weekAnchor) => patchDraft({ weekAnchor })}
              onSelectDate={(date) => patchDraft({ date, time: null })}
              onSelectTime={(time) => patchDraft({ time })}
              submitting={submitting}
              isReschedule={Boolean(reschedulingAppointment)}
              isCovered={isCovered}
              closures={agendaClosures}
            />
          ) : (
            <EmptyState
              icon={Scissors}
              title="Escolha um serviço"
              description="Selecione o corte à esquerda para ver os horários livres."
            />
          )}
        </section>
      </div>
      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300"
        >
          {error}
        </p>
      ) : null}
      <BookingDock
        service={selectedService}
        date={draft.date}
        time={draft.time}
        submitting={submitting}
        hasActivePlan={hasActivePlan}
        clientPlan={clientPlan}
        customDetails={customDetails}
        isReschedule={Boolean(reschedulingAppointment)}
        error={error}
      />
    </form>
  );
}

function BookingHeader({
  hideSubscriptionBanner,
  onGoToPlans,
}: {
  hideSubscriptionBanner?: boolean;
  onGoToPlans?: () => void;
}): ReactNode {
  return (
    <header className="space-y-4">
      <PageHeader
        title="Agendar Horário"
        description={`Expediente ${AGENDA_CONFIG.openTime}–${AGENDA_CONFIG.closeTime} · Pagamento no salão ou coberto pelo plano de assinatura.`}
        actions={
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-army-600/40 bg-army-950/60 px-3 py-1 text-xs font-mono text-army-300">
              <span className="h-1.5 w-1.5 rounded-full bg-army-400 animate-pulse" />
              {STUDIO_NAME}
            </span>
          </div>
        }
      />
      {!hideSubscriptionBanner && (
        <SubscriptionBanner onGoToPlans={onGoToPlans} />
      )}
    </header>
  );
}

function SubscriptionBanner({
  onGoToPlans,
}: {
  onGoToPlans?: () => void;
}): ReactNode {
  if (onGoToPlans) {
    return (
      <button
        type="button"
        onClick={onGoToPlans}
        className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400 rounded-2xl"
      >
        <Card interactive className="p-4 sm:p-5">
          <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-widest text-army-400">
                Cortes no ponto, todo mês
              </p>
              <p className="text-sm font-semibold text-white">
                Prefere assinar um plano? Feche no Mercado Pago com preço
                travado.
              </p>
              <p className="text-xs text-zinc-500">
                Pix, cartão ou saldo. Sem burocracia.
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-army-700/60 bg-army-900/40 px-4 py-2 text-xs font-medium text-army-300 transition-colors hover:bg-army-900/60">
              Ver planos
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </Card>
      </button>
    );
  }

  return (
    <Link
      href="/agendar?tab=plans"
      className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400 rounded-2xl"
    >
      <Card interactive className="p-4 sm:p-5">
        <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-widest text-army-400">
              Cortes no ponto, todo mês
            </p>
            <p className="text-sm font-semibold text-white">
              Prefere assinar um plano? Feche no Mercado Pago com preço travado.
            </p>
            <p className="text-xs text-zinc-500">
              Pix, cartão ou saldo. Sem cadastro no sistema.
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-army-700/60 bg-army-900/40 px-4 py-2 text-xs font-medium text-army-300 transition-colors hover:bg-army-900/60">
            Assinar agora
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </Card>
    </Link>
  );
}

function BookingSidebar({
  barbers,
  services,
  draft,
  onPatch,
  isClientPreFilled,
  hasActivePlan,
  clientPlanName,
  clientPlan,
  customDetails,
}: {
  barbers: Barber[];
  services: Service[];
  draft: Draft;
  onPatch: (partial: Partial<Draft>) => void;
  isClientPreFilled: boolean;
  hasActivePlan?: boolean;
  clientPlanName?: string | null;
  clientPlan?: Plan | null;
  customDetails?: CustomPlanDetails | null;
}): ReactNode {
  return (
    <div className="space-y-6 lg:col-span-2">
      {barbers.length > 1 && (
        <section aria-labelledby="booking-barber-title" className="space-y-3">
          <h2
            id="booking-barber-title"
            className="text-sm font-semibold text-white"
          >
            Profissional
          </h2>
          <BarberPicker
            barbers={barbers}
            selectedId={draft.barberId}
            onSelect={(barberId) => onPatch({ barberId, serviceId: null, time: null })}
          />
        </section>
      )}

      <section aria-labelledby="booking-service-title" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="booking-service-title"
            className="text-sm font-semibold text-white"
          >
            Serviço
          </h2>
          {hasActivePlan && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-950/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
              <Sparkles className="h-3 w-3 text-amber-400" />
              {clientPlan ? `${clientPlan.name} Ativo` : "Plano Ativo"}
            </span>
          )}
        </div>
        {services.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 text-xs text-zinc-400">
            Este profissional ainda não publicou serviços. Escolha outro
            profissional ou fale com a barbearia.
          </p>
        ) : (
          <ServicePicker
            services={services}
            selectedId={draft.serviceId}
            onSelect={(serviceId) => onPatch({ serviceId, time: null })}
            hasActivePlan={hasActivePlan}
            clientPlan={clientPlan}
            customDetails={customDetails}
          />
        )}
      </section>

      <section aria-labelledby="booking-details-title" className="space-y-3">
        <h2
          id="booking-details-title"
          className="text-sm font-semibold text-white"
        >
          Seus dados
        </h2>
        {isClientPreFilled && draft.name ? (
          <div className="rounded-xl border border-army-800/40 bg-army-950/20 p-3.5">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <UserCheck className="h-4 w-4 text-army-400 shrink-0" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">
                    {draft.name}
                  </p>
                  <p className="truncate text-[11px] text-zinc-400 font-mono">
                    {draft.phone}
                  </p>
                </div>
              </div>
              {hasActivePlan && (
                <span className="inline-flex items-center gap-1 rounded-full border border-army-600/40 bg-army-900/60 px-2 py-0.5 text-[10px] font-semibold text-army-200 shrink-0">
                  <Sparkles className="h-2.5 w-2.5 text-amber-400" />
                  {clientPlanName || "Assinante"}
                </span>
              )}
            </div>
          </div>
        ) : (
          <BookingDetailsForm
            name={draft.name}
            phone={draft.phone}
            onName={(name) => onPatch({ name })}
            onPhone={(phone) => onPatch({ phone })}
          />
        )}
      </section>
    </div>
  );
}

function BookingDock({
  service,
  date,
  time,
  submitting,
  hasActivePlan,
  clientPlan,
  customDetails,
  isReschedule = false,
  error = null,
}: {
  service: Service | null;
  date: string;
  time: string | null;
  submitting: boolean;
  hasActivePlan?: boolean;
  clientPlan?: Plan | null;
  customDetails?: CustomPlanDetails | null;
  isReschedule?: boolean;
  error?: string | null;
}): ReactNode {
  const ready = service !== null && time !== null;
  const isCovered =
    service && clientPlan
      ? isServiceCoveredByPlan(service.id, clientPlan, customDetails)
      : false;

  const priceDisplay = isCovered
    ? "R$ 0,00 (Incluso no seu Plano)"
    : formatBRL(service?.price ?? 0);

  const summary = ready
    ? isReschedule
      ? `Remarcar para: ${service.name} · ${formatISODate(date)} às ${time}`
      : `${service.name} · ${formatISODate(date)} às ${time} · ${priceDisplay}`
    : isReschedule
      ? "Escolha o novo serviço e horário para confirmar remarcação"
      : "Escolha serviço e horário para confirmar";

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      className="fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-0 z-45 lg:z-30 border-t border-army-900/50 bg-[#070a08]/95 px-3 sm:px-6 py-2.5 sm:py-3.5 backdrop-blur-2xl shadow-[0_-12px_35px_rgba(0,0,0,0.85)]"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-2">
        {/* Aviso de erro compacto se houver */}
        {error ? (
          <div className="flex items-center gap-1.5 rounded-lg border border-red-900/60 bg-red-950/70 px-2.5 py-1 text-[11px] text-red-300">
            <AlertCircle className="h-3 w-3 shrink-0 text-red-400" />
            <span className="truncate">{error}</span>
          </div>
        ) : null}

        {/* Versão Mobile Compacta (sm:hidden) */}
        <div className="flex sm:hidden items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={cn(
                  "h-2 w-2 rounded-full shrink-0",
                  ready ? "bg-emerald-400 animate-pulse" : "bg-zinc-600",
                )}
              />
              <p className="min-w-0 truncate text-xs font-semibold text-white">
                {ready && service ? (
                  <>
                    <span className="truncate">{service.name}</span>
                    <span className="text-zinc-500 mx-1">·</span>
                    <span className="text-army-300 font-mono font-bold">
                      {time}
                    </span>
                  </>
                ) : (
                  <span className="text-zinc-400 font-normal">
                    {isReschedule
                      ? "Selecione o novo horário"
                      : "Selecione um horário"}
                  </span>
                )}
              </p>
            </div>
            <p className="truncate text-[10px] text-zinc-400 font-mono mt-0.5 pl-3.5">
              {ready
                ? `${formatISODate(date)} · ${priceDisplay}`
                : "Toque em um horário livre na grade"}
            </p>
          </div>

          <Button
            type="submit"
            size="md"
            disabled={!ready || submitting}
            className={cn(
              "shrink-0 font-bold text-xs px-3.5 py-2 shadow-md transition-all active:scale-95",
              ready && !submitting
                ? "bg-gradient-to-r from-army-600 via-army-500 to-army-600 hover:from-army-500 text-white shadow-army-950/70 border border-army-400/40"
                : "",
            )}
          >
            {submitting ? (
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                {isReschedule ? "Remarcando..." : "Reservando..."}
              </span>
            ) : (
              <span className="flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {isReschedule
                  ? "Confirmar"
                  : isCovered
                    ? "Confirmar (R$ 0)"
                    : service
                      ? `Confirmar`
                      : "Confirmar"}
              </span>
            )}
          </Button>
        </div>

        {/* Versão Tablet / Desktop (hidden sm:flex) */}
        <div className="hidden sm:flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={cn(
                "h-2.5 w-2.5 rounded-full shrink-0",
                ready ? "bg-emerald-400 animate-pulse" : "bg-zinc-600",
              )}
            />
            <p className="min-w-0 truncate text-xs sm:text-sm text-zinc-300 font-mono">
              {summary}
            </p>
          </div>
          <Button
            type="submit"
            size="lg"
            disabled={!ready || submitting}
            className={cn(
              "shrink-0 font-semibold shadow-md shadow-army-950/50 transition-all",
              ready && !submitting
                ? "bg-gradient-to-r from-army-600 via-army-500 to-army-600 hover:from-army-500 text-white shadow-army-950/70 border border-army-400/30"
                : "",
            )}
          >
            {submitting ? (
              <span className="flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                {isReschedule ? "Remarcando..." : "Reservando..."}
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                {isReschedule
                  ? "Confirmar Remarcação"
                  : isCovered
                    ? "Confirmar horário (R$ 0,00)"
                    : service
                      ? `Confirmar horário (${formatBRL(service.price)})`
                      : "Confirmar horário"}
              </span>
            )}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}

async function handleSubmit(
  event: FormEvent<HTMLFormElement>,
  params: {
    draft: Draft;
    selectedService: Service | null;
    bookPublicAppointment: ReturnType<
      typeof useBarberStore.getState
    >["bookPublicAppointment"];
    reschedulePublicAppointment: ReturnType<
      typeof useBarberStore.getState
    >["reschedulePublicAppointment"];
    reschedulingAppointment: Appointment | null;
    setError: (value: string | null) => void;
    setSubmitting: (value: boolean) => void;
    setDone: (value: boolean) => void;
  },
): Promise<void> {
  event.preventDefault();
  const {
    draft,
    selectedService,
    bookPublicAppointment,
    reschedulePublicAppointment,
    reschedulingAppointment,
    setError,
    setSubmitting,
    setDone,
  } = params;

  if (selectedService === null || draft.time === null) {
    setError("Escolha o serviço e o horário.");
    return;
  }
  if (!draft.name || draft.name.trim().length < 2) {
    setError("Informe seu nome para o agendamento.");
    return;
  }
  if (!draft.phone || draft.phone.trim().length < 8) {
    setError("Informe seu WhatsApp para o agendamento.");
    return;
  }

  setSubmitting(true);
  setError(null);

  if (reschedulingAppointment) {
    const result = await reschedulePublicAppointment({
      appointmentId: reschedulingAppointment.id,
      phone: draft.phone,
      serviceId: selectedService.id,
      date: draft.date,
      time: draft.time,
      notes: draft.notes,
    });
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDone(true);
    return;
  }

  const result = await bookPublicAppointment({
    barberId: draft.barberId || "senna",
    name: draft.name,
    phone: draft.phone,
    serviceId: selectedService.id,
    date: draft.date,
    time: draft.time,
    notes: draft.notes,
  });
  setSubmitting(false);
  if (!result.ok) {
    setError(result.error);
    return;
  }
  setDone(true);
}

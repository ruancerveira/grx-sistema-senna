"use client";

import { useMemo, useState, type ReactNode } from "react";
import { mutate } from "swr";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  Ban,
  Banknote,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  Clock3,
  CreditCard,
  MessageCircle,
  Phone,
  QrCode,
  RefreshCw,
  Repeat2,
  Scissors,
  Search,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { StatCard } from "@/components/ui/stat-card";
import { SUBSCRIPTIONS_ENDPOINT, useSubscriptions } from "@/components/billing/use-subscriptions";
import { useBarberStore } from "@/lib/store";
import type { Appointment, Plan } from "@/lib/types";
import {
  calculatePlanQuotaUsage,
  getSubscriptionCycle,
  getServiceConsumption,
  resolveSubscriberStatus,
  type PlanQuotaUsage,
} from "@/lib/plans";
import { formatBRL, formatISODate, todayISO } from "@/lib/utils";
import { getMercadoPagoLink } from "@/lib/mercadopago/plan-links";

export interface UnifiedSubscriber {
  id: string;
  rawId: string;
  clientId: string | null;
  name: string;
  phone: string;
  email: string | null;
  planId: string;
  planName: string;
  amount: number;
  paymentMethod: "mercadopago" | "pix_manual";
  status: "active" | "pending" | "canceled";
  pendingReason?: string;
  daysRemaining?: number | null;
  nextPaymentDate: string | null;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  mpPreapprovalId?: string;
  cancelRequestedAt?: string | null;
  planCanceledAt?: string | null;
  isGracePeriod?: boolean;
  quotaUsage: PlanQuotaUsage | null;
  cycle: { startDate: string; endDate: string };
  cycleAppointments: Appointment[];
}

export function Recorrentistas(): ReactNode {
  const plans = useBarberStore((state) => state.plans);
  const clients = useBarberStore((state) => state.clients);
  const appointments = useBarberStore((state) => state.appointments);
  const services = useBarberStore((state) => state.services);
  const barbers = useBarberStore((state) => state.barbers);
  const pullStaffState = useBarberStore((state) => state.pullStaffState);
  const { subscriptions, isLoading } = useSubscriptions();

  const [statusTab, setStatusTab] = useState<"active" | "pending" | "cancellations">("active");
  const [methodFilter, setMethodFilter] = useState<"todos" | "pix" | "mp">("todos");
  const [search, setSearch] = useState<string>("");

  // Estado do modal de extrato de serviços do ciclo
  const [selectedCycleSubscriber, setSelectedCycleSubscriber] = useState<UnifiedSubscriber | null>(null);

  // Estados do modal de cancelamento
  const [cancelTarget, setCancelTarget] = useState<UnifiedSubscriber | null>(null);
  const [canceling, setCanceling] = useState<boolean>(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Estados do modal de edição de datas de vigência
  const [editingDatesTarget, setEditingDatesTarget] = useState<UnifiedSubscriber | null>(null);
  const [editStartDate, setEditStartDate] = useState<string>("");
  const [editEndDate, setEditEndDate] = useState<string>("");
  const [datesSaving, setDatesSaving] = useState<boolean>(false);
  const [datesError, setDatesError] = useState<string | null>(null);

  // Estado de renovação rápida (+30 dias)
  const [renewingId, setRenewingId] = useState<string | null>(null);

  const plansMap = useMemo(() => new Map<string, Plan>(plans.map((p) => [p.id, p])), [plans]);
  const servicesMap = useMemo(() => new Map<string, { id: string; name: string }>(services.map((s) => [s.id, s])), [services]);
  const barbersMap = useMemo(() => new Map<string, { id: string; name: string }>(barbers.map((b) => [b.id, b])), [barbers]);
  const today = todayISO();

  // Unificação defensiva dos recorrentistas (Mercado Pago + PIX / Manual)
  const unifiedList = useMemo(() => {
    const list: UnifiedSubscriber[] = [];
    const processedEmails = new Set<string>();

    // 1. Assinaturas do Mercado Pago
    for (const sub of subscriptions) {
      const email = sub.customerEmail?.toLowerCase().trim() || null;
      if (email) processedEmails.add(email);

      // Descartar checkouts abandonados, incompletos ou não aprovados
      if (sub.status === "incomplete") {
        continue;
      }

      const plan = plansMap.get(sub.planId);
      if (!plan) continue;
      const linkedClient =
        (email ? clients.find((c) => c.email?.toLowerCase().trim() === email) : null) ||
        (sub.customerPhone ? clients.find((c) => c.phone.replace(/\D/g, "").endsWith(sub.customerPhone!.replace(/\D/g, "").slice(-8))) : null);

      const isMpCanceled = sub.status === "canceled" || Boolean(linkedClient?.planCanceledAt);
      const effectiveEndDate = sub.endDate || sub.nextPaymentDate || linkedClient?.planEndDate || null;

      const startDate = sub.startDate || sub.createdAt;
      const cycle = getSubscriptionCycle(
        {
          startDate,
          endDate: effectiveEndDate,
          nextPaymentDate: sub.nextPaymentDate,
          lastChargedDate: sub.lastChargedDate,
          createdAt: sub.createdAt,
        },
        sub.createdAt,
      );

      const clientId = linkedClient?.id ?? null;
      const clientAppts = clientId ? appointments.filter((a) => a.clientId === clientId) : [];
      const cycleAppts = clientAppts
        .filter((a) => {
          if (cycle.startDate && a.date < cycle.startDate) return false;
          if (cycle.endDate && a.date > cycle.endDate) return false;
          return a.status === "concluido" || a.status === "agendado" || a.status === "confirmado";
        })
        .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));

      const customDetails = {
        cuts: sub.customCuts ?? linkedClient?.customCuts,
        beards: sub.customBeards ?? linkedClient?.customBeards,
        eyebrows: sub.customEyebrows ?? linkedClient?.customEyebrows,
      };

      const quotaUsage = plan
        ? calculatePlanQuotaUsage(plan, clientAppts, customDetails, cycle.endDate, cycle.startDate)
        : null;

      const resolution = resolveSubscriberStatus({
        paymentMethod: "mercadopago",
        mpStatus: sub.status,
        isCanceled: isMpCanceled,
        endDate: effectiveEndDate,
        cycleEndDate: cycle.endDate,
        quotaUsage,
        today,
      });

      list.push({
        id: `mp-${sub.id}`,
        rawId: sub.id,
        clientId,
        name: linkedClient?.name || (email ? email.split("@")[0] : "Assinante MP"),
        phone: linkedClient?.phone || "—",
        email: sub.customerEmail,
        planId: sub.planId,
        planName: plan?.name || "Plano de Assinatura",
        amount: sub.amount,
        paymentMethod: "mercadopago",
        status: resolution.status,
        pendingReason: resolution.pendingReason,
        daysRemaining: resolution.daysRemaining,
        nextPaymentDate: sub.nextPaymentDate,
        startDate,
        endDate: effectiveEndDate,
        createdAt: sub.createdAt,
        mpPreapprovalId: sub.mpPreapprovalId,
        cancelRequestedAt: sub.cancelRequestedAt || linkedClient?.cancelRequestedAt || null,
        planCanceledAt: sub.canceledAt || linkedClient?.planCanceledAt || null,
        isGracePeriod: resolution.isGracePeriod,
        quotaUsage,
        cycle,
        cycleAppointments: cycleAppts,
      });
    }

    // 2. Clientes com plano associado via PIX / Balcão
    for (const client of clients) {
      if (client.planId === null) continue;
      const clientEmail = client.email?.toLowerCase().trim() || null;

      // Se já foi processado como assinatura do MP, pula para não duplicar
      if (clientEmail && processedEmails.has(clientEmail)) {
        continue;
      }

      const plan = plansMap.get(client.planId);
      if (!plan) continue;
      const amount = client.defaultPrice > 0 ? client.defaultPrice : (plan?.price ?? 0);

      const isClientCanceled = Boolean(client.planCanceledAt);
      const startDate = client.planStartDate || client.createdAt;
      const cycle = getSubscriptionCycle(
        {
          startDate,
          endDate: client.planEndDate || null,
          createdAt: client.createdAt,
        },
        client.createdAt,
      );

      const clientAppts = appointments.filter((a) => a.clientId === client.id);
      const cycleAppts = clientAppts
        .filter((a) => {
          if (cycle.startDate && a.date < cycle.startDate) return false;
          if (cycle.endDate && a.date > cycle.endDate) return false;
          return a.status === "concluido" || a.status === "agendado" || a.status === "confirmado";
        })
        .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));

      const customDetails = {
        cuts: client.customCuts,
        beards: client.customBeards,
        eyebrows: client.customEyebrows,
      };

      const quotaUsage = plan
        ? calculatePlanQuotaUsage(plan, clientAppts, customDetails, cycle.endDate, cycle.startDate)
        : null;

      const resolution = resolveSubscriberStatus({
        paymentMethod: "pix_manual",
        isCanceled: isClientCanceled,
        endDate: client.planEndDate || null,
        cycleEndDate: cycle.endDate,
        quotaUsage,
        today,
      });

      list.push({
        id: `manual-${client.id}`,
        rawId: client.id,
        clientId: client.id,
        name: client.name,
        phone: client.phone,
        email: client.email,
        planId: client.planId,
        planName: plan?.name || "Plano Vinculado",
        amount,
        paymentMethod: "pix_manual",
        status: resolution.status,
        pendingReason: resolution.pendingReason,
        daysRemaining: resolution.daysRemaining,
        nextPaymentDate: null,
        startDate,
        endDate: client.planEndDate || null,
        cancelRequestedAt: client.cancelRequestedAt || null,
        planCanceledAt: client.planCanceledAt || null,
        isGracePeriod: resolution.isGracePeriod,
        createdAt: client.createdAt,
        quotaUsage,
        cycle,
        cycleAppointments: cycleAppts,
      });
    }

    return list.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [subscriptions, clients, plansMap, appointments, today]);

  // Listas segmentadas por status
  const activeList = useMemo(() => unifiedList.filter((s) => s.status === "active"), [unifiedList]);

  // Clientes com pagamento vencido ou pendente exibidos com prioridade máxima na aba 'Pendentes'
  const pendingList = useMemo(() => {
    return unifiedList
      .filter((s) => s.status === "pending")
      .sort((a, b) => {
        const endA = a.endDate?.slice(0, 10) || a.cycle?.endDate?.slice(0, 10) || "";
        const endB = b.endDate?.slice(0, 10) || b.cycle?.endDate?.slice(0, 10) || "";

        const isExpiredA = Boolean(endA && endA < today);
        const isExpiredB = Boolean(endB && endB < today);
        const isDueTodayA = Boolean(endA && endA === today);
        const isDueTodayB = Boolean(endB && endB === today);

        // Nível 1: Expirados há mais tempo primeiro
        if (isExpiredA && !isExpiredB) return -1;
        if (!isExpiredA && isExpiredB) return 1;
        if (isExpiredA && isExpiredB) {
          return endA.localeCompare(endB); // Menor data = vencido há mais dias
        }

        // Nível 2: Vencem hoje
        if (isDueTodayA && !isDueTodayB) return -1;
        if (!isDueTodayA && isDueTodayB) return 1;

        // Nível 3: Cotas de serviços esgotadas
        const isCutsA = Boolean(a.quotaUsage?.isCutsExhausted);
        const isCutsB = Boolean(b.quotaUsage?.isCutsExhausted);
        if (isCutsA && !isCutsB) return -1;
        if (!isCutsA && isCutsB) return 1;

        return a.name.localeCompare(b.name, "pt-BR");
      });
  }, [unifiedList, today]);
  const canceledList = useMemo(() => unifiedList.filter((s) => s.status === "canceled"), [unifiedList]);
  const cancelRequestedList = useMemo(
    () => unifiedList.filter((s) => Boolean(s.cancelRequestedAt) && s.status !== "canceled"),
    [unifiedList],
  );

  // Indicadores operacionais consolidados
  const mrrTotal = useMemo(
    () => activeList.reduce((sum, s) => sum + s.amount, 0),
    [activeList],
  );

  const pendingAmountTotal = useMemo(
    () => pendingList.reduce((sum, s) => sum + s.amount, 0),
    [pendingList],
  );

  const pixActiveCount = useMemo(
    () => activeList.filter((s) => s.paymentMethod === "pix_manual").length,
    [activeList],
  );

  const mpActiveCount = useMemo(
    () => activeList.filter((s) => s.paymentMethod === "mercadopago").length,
    [activeList],
  );

  const totalCutsRemaining = useMemo(() => {
    return activeList.reduce((sum, s) => {
      if (!s.quotaUsage || s.quotaUsage.cutsLimit === null) return sum;
      return sum + (s.quotaUsage.cutsRemaining ?? 0);
    }, 0);
  }, [activeList]);

  // Filtros aplicados à aba selecionada
  const displayedList = useMemo(() => {
    let base =
      statusTab === "active"
        ? activeList
        : statusTab === "pending"
        ? pendingList
        : cancelRequestedList;

    if (methodFilter === "pix") {
      base = base.filter((item) => item.paymentMethod === "pix_manual");
    } else if (methodFilter === "mp") {
      base = base.filter((item) => item.paymentMethod === "mercadopago");
    }

    const term = search.trim().toLowerCase();
    if (term === "") return base;

    return base.filter(
      (item) =>
        item.name.toLowerCase().includes(term) ||
        item.phone.toLowerCase().includes(term) ||
        item.planName.toLowerCase().includes(term) ||
        (item.email && item.email.toLowerCase().includes(term)),
    );
  }, [statusTab, activeList, pendingList, cancelRequestedList, methodFilter, search]);

  // Ação de Cobrança amigável via WhatsApp
  function openWhatsAppCobrar(subscriber: UnifiedSubscriber): void {
    const cleanPhone = subscriber.phone.replace(/\D/g, "");
    if (!cleanPhone || cleanPhone.length < 8) {
      alert("Este cliente não possui um número de telefone válido cadastrado.");
      return;
    }

    const firstName = subscriber.name.split(" ")[0] || "Cliente";
    const valorText = subscriber.amount > 0 ? formatBRL(subscriber.amount) : "valor do plano";
    const dataFimText = subscriber.endDate ? formatISODate(subscriber.endDate) : "recentemente";

    let contextMsg: string;
    const isExhausted = Boolean(
      subscriber.quotaUsage?.isFullyExhausted || subscriber.quotaUsage?.isCutsExhausted
    );
    const endDay = subscriber.endDate?.slice(0, 10);
    const isExpiredDate = endDay ? endDay <= today : false;

    if (isExhausted && isExpiredDate) {
      contextMsg = `Passando para avisar que a vigência do seu plano *${subscriber.planName}* encerrou em ${dataFimText} e você já utilizou todos os seus cortes deste ciclo.`;
    } else if (isExhausted) {
      const cutsCount = subscriber.quotaUsage?.cutsLimit
        ? `${subscriber.quotaUsage.cutsUsed}/${subscriber.quotaUsage.cutsLimit}`
        : "todos os";
      contextMsg = `Passando para avisar que você já utilizou ${cutsCount === "todos os" ? "todos os cortes" : `seus ${cutsCount} cortes`} inclusos no seu plano *${subscriber.planName}* deste ciclo.`;
    } else {
      contextMsg = `Passando para avisar que a vigência do seu plano *${subscriber.planName}* encerrou em ${dataFimText}.`;
    }

    const msg = `Olá ${firstName}, tudo bem? Aqui é do Studio Senna!\n\n${contextMsg}\n\nPara renovar seu ciclo e continuar aproveitando seus cortes com comodidade e desconto, o valor da renovação é de *${valorText}*.\n\nDeseja que eu envie a chave PIX para renovação?`;

    const url = `https://api.whatsapp.com/send?phone=55${cleanPhone}&text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  // Renovação rápida (+30 dias) em 1 clique
  async function handleQuickRenew(subscriber: UnifiedSubscriber): Promise<void> {
    setRenewingId(subscriber.id);
    const now = new Date();
    const startDate = now.toISOString().slice(0, 10);
    const next30 = new Date(now);
    next30.setDate(next30.getDate() + 30);
    const endDate = next30.toISOString().slice(0, 10);

    try {
      const res = await fetch("/api/staff/subscriptions/update-dates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: subscriber.paymentMethod === "mercadopago" ? "mercadopago" : "manual",
          targetId: subscriber.rawId,
          startDate,
          endDate,
        }),
      });

      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        alert(data?.error || "Erro ao renovar vigência do plano.");
        setRenewingId(null);
        return;
      }

      setSuccessToast(`Plano de ${subscriber.name} renovado por mais 30 dias com sucesso!`);
      void mutate(SUBSCRIPTIONS_ENDPOINT);
      void pullStaffState();
      setTimeout(() => setSuccessToast(null), 5000);
    } catch {
      alert("Erro de conexão ao renovar plano.");
    } finally {
      setRenewingId(null);
    }
  }


  async function handleConfirmCancel(): Promise<void> {
    if (!cancelTarget) return;
    setCanceling(true);
    setCancelError(null);

    try {
      const res = await fetch("/api/staff/subscriptions/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: cancelTarget.paymentMethod === "mercadopago" ? "mercadopago" : "manual",
          targetId: cancelTarget.rawId,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setCancelError(data?.error || "Erro ao cancelar assinatura.");
        setCanceling(false);
        return;
      }

      setCanceling(false);
      const targetName = cancelTarget.name;
      setCancelTarget(null);
      setSuccessToast(`Assinatura de ${targetName} cancelada com sucesso.`);
      void mutate(SUBSCRIPTIONS_ENDPOINT);
      void pullStaffState();

      setTimeout(() => {
        setSuccessToast(null);
      }, 5000);
    } catch {
      setCancelError("Erro de conexão com o servidor ao cancelar.");
      setCanceling(false);
    }
  }

  function openEditDates(subscriber: UnifiedSubscriber): void {
    setEditingDatesTarget(subscriber);
    setEditStartDate(subscriber.startDate ? subscriber.startDate.slice(0, 10) : "");
    setEditEndDate(subscriber.endDate ? subscriber.endDate.slice(0, 10) : "");
    setDatesError(null);
  }

  function handleSet30DaysEdit(): void {
    const today = new Date();
    const startDate = today.toISOString().split("T")[0];
    const endDateObj = new Date(today);
    endDateObj.setDate(endDateObj.getDate() + 30);
    const endDate = endDateObj.toISOString().split("T")[0];
    setEditStartDate((prev) => (prev ? prev : startDate));
    setEditEndDate(endDate);
  }

  async function handleSaveDates(): Promise<void> {
    if (!editingDatesTarget) return;
    setDatesSaving(true);
    setDatesError(null);

    try {
      const res = await fetch("/api/staff/subscriptions/update-dates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: editingDatesTarget.paymentMethod === "mercadopago" ? "mercadopago" : "manual",
          targetId: editingDatesTarget.rawId,
          startDate: editStartDate.trim() ? editStartDate.trim() : null,
          endDate: editEndDate.trim() ? editEndDate.trim() : null,
        }),
      });

      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setDatesError(data?.error || "Erro ao atualizar datas de vigência.");
        setDatesSaving(false);
        return;
      }

      setDatesSaving(false);
      const targetName = editingDatesTarget.name;
      setEditingDatesTarget(null);
      setSuccessToast(`Vigência do plano de ${targetName} atualizada com sucesso.`);
      void mutate(SUBSCRIPTIONS_ENDPOINT);
      void pullStaffState();

      setTimeout(() => {
        setSuccessToast(null);
      }, 5000);
    } catch {
      setDatesError("Erro de conexão ao atualizar datas.");
      setDatesSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* StatCards Executivos com Métricas em Tempo Real */}
      <motion.div
        initial="hidden"
        animate="visible"
        variants={{ visible: { transition: { staggerChildren: 0.06 } } }}
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="MRR Real (Ativos)"
          value={formatBRL(mrrTotal)}
          icon={CreditCard}
          hint="Soma mensal das assinaturas ativas em dia"
        />
        <div
          role="button"
          tabIndex={0}
          onClick={() => setStatusTab("active")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setStatusTab("active");
          }}
          className="cursor-pointer transition-transform active:scale-[0.99] text-left focus:outline-none focus:ring-1 focus:ring-army-500 rounded-2xl"
          title="Ver clientes ativos em dia"
        >
          <StatCard
            label="Recorrentistas Ativos"
            value={String(activeList.length)}
            icon={Users}
            tone="positive"
            hint={`${mpActiveCount} Assinatura Online · ${pixActiveCount} PIX · Clique para filtrar`}
          />
        </div>
        <div
          role="button"
          tabIndex={0}
          onClick={() => setStatusTab("pending")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setStatusTab("pending");
          }}
          className="cursor-pointer transition-transform active:scale-[0.99] text-left focus:outline-none focus:ring-1 focus:ring-amber-500 rounded-2xl"
          title="Ver clientes com pagamentos pendentes"
        >
          <StatCard
            label="Pagamentos Pendentes"
            value={String(pendingList.length)}
            icon={Clock3}
            tone={pendingList.length > 0 ? "negative" : "default"}
            hint={
              pendingList.length > 0
                ? `${formatBRL(pendingAmountTotal)} a receber · Clique para ver aba`
                : "Nenhum cliente em atraso"
            }
          />
        </div>
        <StatCard
          label="Saldo de Cortes a Realizar"
          value={`${totalCutsRemaining} cortes`}
          icon={Scissors}
          tone="positive"
          hint={`Total de cortes restantes nos planos ativos`}
        />
      </motion.div>

      <Card className="p-4 sm:p-6 space-y-5">
        {/* Abas Primárias de Status: Ativos vs. Pendentes vs. Histórico */}
        <div className="flex flex-col gap-4 border-b border-white/10 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-zinc-950/90 p-1.5 shadow-inner">
            <button
              type="button"
              onClick={() => setStatusTab("active")}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold tracking-wide transition-all ${
                statusTab === "active"
                  ? "bg-army-700 text-white shadow-md shadow-black/60 border border-army-500/40"
                  : "text-zinc-400 hover:text-white hover:bg-white/5"
              }`}
            >
              <UserCheck className="h-4 w-4 text-emerald-400" />
              <span>Clientes Ativos</span>
              <span className="rounded-full bg-black/40 px-2 py-0.5 text-[10px] font-mono font-bold text-zinc-200">
                {activeList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusTab("pending")}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold tracking-wide transition-all ${
                statusTab === "pending"
                  ? "bg-amber-950/80 text-amber-200 shadow-md shadow-black/60 border border-amber-500/40"
                  : "text-amber-400/90 hover:text-amber-200 hover:bg-amber-500/10"
              }`}
            >
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
              <span>Pendentes de Pagamento</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-mono font-bold ${
                  pendingList.length > 0
                    ? "bg-amber-400 text-black shadow-[0_0_8px_rgba(251,191,36,0.6)]"
                    : "bg-black/40 text-zinc-400"
                }`}
              >
                {pendingList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusTab("cancellations")}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold tracking-wide transition-all ${
                statusTab === "cancellations"
                  ? "bg-rose-950/80 text-rose-200 shadow-md shadow-black/60 border border-rose-500/40"
                  : "text-rose-400/90 hover:text-rose-200 hover:bg-rose-500/10"
              }`}
            >
              <Ban className="h-4 w-4 text-rose-400 shrink-0" />
              <span>Cancelamentos Solicitados</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-mono font-bold ${
                  cancelRequestedList.length > 0
                    ? "bg-rose-500 text-white shadow-[0_0_8px_rgba(244,63,94,0.7)] animate-pulse"
                    : "bg-black/40 text-zinc-400"
                }`}
              >
                {cancelRequestedList.length}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            <Badge tone={isLoading ? "neutral" : "success"} dot={!isLoading} pulse={!isLoading}>
              <Repeat2 className="h-3 w-3" />
              {isLoading ? "Sincronizando..." : "Sincronizado"}
            </Badge>
          </div>
        </div>

        {/* Toast Notifier */}
        <AnimatePresence>
          {successToast ? (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300 shadow-[0_0_15px_-3px_rgba(52,211,153,0.15)]"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>{successToast}</span>
              </div>
              <button
                type="button"
                onClick={() => setSuccessToast(null)}
                className="text-emerald-400/80 hover:text-emerald-200 ml-3"
              >
                ✕
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Barra de Busca e Filtro por Meio de Pagamento */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="search"
              placeholder="Buscar por nome, WhatsApp ou plano…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-full rounded-lg border border-white/10 bg-zinc-950/80 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 transition-colors hover:border-white/20 focus:border-army-500 focus:outline-none focus:ring-2 focus:ring-army-500/25"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-zinc-950/90 p-1 shadow-inner">
            <button
              type="button"
              onClick={() => setMethodFilter("todos")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold tracking-wide transition-all ${
                methodFilter === "todos"
                  ? "bg-white/10 text-white shadow-sm border border-white/10"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]"
              }`}
            >
              Todos os métodos
            </button>
            <button
              type="button"
              onClick={() => setMethodFilter("pix")}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold tracking-wide transition-all ${
                methodFilter === "pix"
                  ? "bg-army-800/90 text-army-200 shadow-sm border border-army-600/40"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]"
              }`}
            >
              <QrCode className="h-3.5 w-3.5 text-army-400" />
              PIX / Balcão
            </button>
            <button
              type="button"
              onClick={() => setMethodFilter("mp")}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold tracking-wide transition-all ${
                methodFilter === "mp"
                  ? "bg-army-800/90 text-army-200 shadow-sm border border-army-600/40"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]"
              }`}
            >
              <CreditCard className="h-3.5 w-3.5 text-army-400" />
              Assinatura Online
            </button>
          </div>
        </div>

        {/* Tabela de Clientes Segmentada */}
        {displayedList.length === 0 ? (
          <div className="py-6">
            <EmptyState
              icon={statusTab === "pending" ? CheckCircle2 : statusTab === "cancellations" ? Ban : Sparkles}
              title={
                statusTab === "pending"
                  ? "Nenhum pagamento pendente!"
                  : statusTab === "cancellations"
                  ? "Nenhuma solicitação de cancelamento pendente!"
                  : "Nenhum cliente ativo encontrado"
              }
              description={
                statusTab === "pending"
                  ? "Excelente! Todas as assinaturas recorrentes estão em dia e com vigência regularizada."
                  : statusTab === "cancellations"
                  ? "Nenhum cliente solicitou cancelamento de plano no momento."
                  : "Vincule planos aos clientes no cadastro ou receba novas assinaturas pelo portal online."
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/20">
            <table className="w-full text-left text-sm">
              <thead className="bg-white/[0.03] text-[11px] uppercase tracking-wider text-zinc-400 border-b border-white/5">
                <tr>
                  <th className="px-4 py-3 font-medium">Cliente / Contato</th>
                  <th className="px-4 py-3 font-medium">Plano</th>
                  <th className="px-4 py-3 font-medium">Serviços Restantes</th>
                  <th className="px-4 py-3 font-medium">Mensalidade</th>
                  <th className="px-4 py-3 font-medium">Situação</th>
                  <th className="px-4 py-3 font-medium text-right">Ações Rápidas</th>
                </tr>
              </thead>
              <tbody>
                {displayedList.map((item) => {
                  const isRenewing = renewingId === item.id;

                  return (
                    <tr
                      key={item.id}
                      className="border-t border-white/5 transition-colors hover:bg-white/[0.02]"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold border ${
                              item.status === "pending"
                                ? "bg-amber-950/70 text-amber-300 border-amber-500/30"
                                : item.status === "active"
                                ? "bg-army-800/80 text-army-200 border-army-500/20"
                                : "bg-zinc-800 text-zinc-400 border-zinc-700"
                            }`}
                          >
                            {item.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-white tracking-tight">{item.name}</p>
                            <p className="text-xs text-zinc-400 font-mono">{item.phone}</p>
                            {item.email && <p className="text-[11px] text-zinc-500 truncate">{item.email}</p>}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <span className="font-medium text-white">{item.planName}</span>
                      </td>

                      <td className="px-4 py-3">
                        {(() => {
                          const quota = item.quotaUsage;
                          if (!quota) {
                            return <span className="text-xs text-zinc-500 font-mono">—</span>;
                          }

                          const isUnlimited = quota.cutsLimit === null;
                          const hasBeards = Boolean(quota.beardsLimit && quota.beardsLimit > 0);
                          const hasEyebrows = Boolean(quota.eyebrowsLimit && quota.eyebrowsLimit > 0);
                          const isMultiService = hasBeards || hasEyebrows;

                          return (
                            <div className="space-y-1">
                              {isUnlimited ? (
                                <div className="flex items-center gap-1.5">
                                  <Badge tone="army" className="text-[11px] font-semibold px-2 py-0.5">
                                    Cortes Ilimitados
                                  </Badge>
                                </div>
                              ) : isMultiService ? (
                                <div className="flex flex-col gap-1">
                                  {/* Cortes */}
                                  <div className="flex items-center gap-1.5 text-xs">
                                    <span className="text-[11px] text-zinc-400">Corte:</span>
                                    <span
                                      className={`font-semibold font-mono ${
                                        (quota.cutsRemaining ?? 0) > 0 ? "text-emerald-400" : "text-amber-400"
                                      }`}
                                    >
                                      {quota.cutsRemaining ?? 0} restam
                                    </span>
                                    <span className="text-[10px] text-zinc-500 font-mono">
                                      ({quota.cutsUsed}/{quota.cutsLimit})
                                    </span>
                                  </div>

                                  {/* Barbas */}
                                  {hasBeards && (
                                    <div className="flex items-center gap-1.5 text-xs">
                                      <span className="text-[11px] text-zinc-400">Barba:</span>
                                      <span
                                        className={`font-semibold font-mono ${
                                          (quota.beardsRemaining ?? 0) > 0 ? "text-emerald-400" : "text-amber-400"
                                        }`}
                                      >
                                        {quota.beardsRemaining ?? 0} restam
                                      </span>
                                      <span className="text-[10px] text-zinc-500 font-mono">
                                        ({quota.beardsUsed}/{quota.beardsLimit})
                                      </span>
                                    </div>
                                  )}

                                  {/* Sobrancelhas */}
                                  {hasEyebrows && (
                                    <div className="flex items-center gap-1.5 text-xs">
                                      <span className="text-[11px] text-zinc-400">Sobr.:</span>
                                      <span
                                        className={`font-semibold font-mono ${
                                          (quota.eyebrowsRemaining ?? 0) > 0 ? "text-emerald-400" : "text-amber-400"
                                        }`}
                                      >
                                        {quota.eyebrowsRemaining ?? 0} restam
                                      </span>
                                      <span className="text-[10px] text-zinc-500 font-mono">
                                        ({quota.eyebrowsUsed}/{quota.eyebrowsLimit})
                                      </span>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                /* Single service (Cortes) */
                                <div>
                                  <div className="flex items-baseline gap-1.5">
                                    <span
                                      className={`text-xs font-bold font-mono ${
                                        (quota.cutsRemaining ?? 0) > 0 ? "text-emerald-400" : "text-amber-400"
                                      }`}
                                    >
                                      {quota.cutsRemaining ?? 0}{" "}
                                      {(quota.cutsRemaining ?? 0) === 1 ? "corte restante" : "cortes restantes"}
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-zinc-500 font-mono">
                                    {quota.cutsUsed} de {quota.cutsLimit} realizados no ciclo
                                  </p>
                                </div>
                              )}

                              {/* Botão para ver extrato do ciclo */}
                              <button
                                type="button"
                                onClick={() => setSelectedCycleSubscriber(item)}
                                className="inline-flex items-center gap-1 text-[10px] text-army-400 hover:text-army-300 transition-colors pt-0.5 underline-offset-2 hover:underline"
                              >
                                <ClipboardList className="h-3 w-3" />
                                <span>Extrato ({item.cycleAppointments.length})</span>
                              </button>
                            </div>
                          );
                        })()}
                      </td>

                      <td className="px-4 py-3">
                        <div>
                          <span className="font-semibold text-army-300 font-mono">
                            {item.amount === 0 ? "Gratuito" : `${formatBRL(item.amount)}/mês`}
                          </span>
                          {/* Data exata de vencimento/pagamento visível diretamente no card */}
                          {item.endDate || item.nextPaymentDate || item.cycle?.endDate ? (
                            <p className="text-[11px] text-zinc-400 font-mono mt-0.5 flex items-center gap-1">
                              <span className="text-zinc-500">Vencimento:</span>
                              <strong className={item.status === "pending" ? "text-amber-300" : "text-zinc-200"}>
                                {formatISODate(item.endDate || item.nextPaymentDate || item.cycle.endDate)}
                              </strong>
                            </p>
                          ) : null}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        {item.cancelRequestedAt ? (
                          <div className="flex items-center gap-2">
                            <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500 animate-ping shadow-[0_0_8px_rgba(244,63,94,0.9)]" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-rose-400 leading-tight">Cancelamento Solicitado</p>
                              <p className="text-[10px] text-rose-300/80 font-mono mt-0.5">
                                Aguardando gestor
                              </p>
                            </div>
                          </div>
                        ) : item.status === "pending" ? (
                          <div className="flex items-center gap-2">
                            <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400 animate-pulse shadow-[0_0_6px_rgba(251,191,36,0.8)]" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-amber-300 leading-tight">Pagamento Pendente</p>
                              {item.pendingReason && (
                                <p className="text-[11px] text-amber-400/90 font-medium mt-0.5">
                                  {item.pendingReason}
                                </p>
                              )}
                            </div>
                          </div>
                        ) : item.status === "active" ? (
                          <div className="flex items-center gap-2">
                            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-emerald-400 leading-tight">Ativa em dia</p>
                              {item.daysRemaining !== undefined && item.daysRemaining !== null ? (
                                <p className="text-[11px] text-zinc-500 font-mono mt-0.5">
                                  {item.daysRemaining}d restantes
                                </p>
                              ) : null}
                            </div>
                          </div>
                        ) : item.isGracePeriod ? (
                          <div className="flex items-center gap-2">
                            <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.8)] animate-pulse" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-amber-300 leading-tight">Cancelado · Em Fruição</p>
                              <p className="text-[10px] text-amber-400/90 font-mono mt-0.5">
                                Liberado até {item.endDate ? formatISODate(item.endDate) : "fim do ciclo"}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="h-2 w-2 shrink-0 rounded-full bg-zinc-600" />
                            <span className="text-xs font-medium text-zinc-400">Cancelada</span>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Ações Prioritárias para Pendentes */}
                          {item.status === "pending" && (
                            <>
                              <Button
                                size="sm"
                                onClick={() => openWhatsAppCobrar(item)}
                                title="Enviar mensagem de cobrança no WhatsApp"
                                className="bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-500/30 hover:border-emerald-500/50 text-xs px-2.5 py-1 shadow-sm font-medium transition-all"
                              >
                                <MessageCircle className="h-3.5 w-3.5 mr-1 text-emerald-400" />
                                Cobrar
                              </Button>

                              <Button
                                size="sm"
                                disabled={isRenewing}
                                onClick={() => void handleQuickRenew(item)}
                                title="Renovar vigência por +30 dias a partir de hoje"
                                className="bg-army-700 hover:bg-army-600 text-white border border-army-500/30 text-xs px-2.5 py-1 shadow-sm font-semibold active:scale-95 transition-all"
                              >
                                <RefreshCw className={`h-3.5 w-3.5 mr-1 ${isRenewing ? "animate-spin" : ""}`} />
                                {isRenewing ? "Renovando..." : "+30 dias"}
                              </Button>
                            </>
                          )}

                          {/* Ajuste manual de vigência */}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="border border-white/5 bg-white/[0.02] hover:bg-white/[0.08] text-zinc-300 hover:text-white text-xs px-2.5 py-1 transition-all"
                            onClick={() => openEditDates(item)}
                            title="Alterar datas de vigência manualmente"
                          >
                            <Calendar className="h-3.5 w-3.5 mr-1 text-army-400" />
                            Vigência
                          </Button>

                          {/* Cancelar Assinatura */}
                          {item.status !== "canceled" ? (
                            <Button
                              variant={item.cancelRequestedAt ? "danger" : "ghost"}
                              size="sm"
                              className={
                                item.cancelRequestedAt
                                  ? "bg-rose-950/80 hover:bg-rose-900 text-rose-200 border border-rose-500/50 text-xs px-2.5 py-1 shadow-sm font-semibold animate-pulse transition-all"
                                  : "text-zinc-500 hover:text-rose-300 hover:bg-rose-950/40 text-xs px-2 py-1 transition-all"
                              }
                              onClick={() => {
                                setCancelError(null);
                                setCancelTarget(item);
                              }}
                              title={
                                item.cancelRequestedAt
                                  ? "Efetuar cancelamento definitivo solicitado pelo cliente"
                                  : "Cancelar assinatura do cliente"
                              }
                            >
                              <Ban className="h-3.5 w-3.5 mr-1 text-rose-400" />
                              {item.cancelRequestedAt ? "Cancelar Definitivo" : "Cancelar"}
                            </Button>
                          ) : (
                            <span className="text-xs text-zinc-600 italic px-2">Encerrada</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Modal de Confirmação de Cancelamento */}
      <Modal
        open={cancelTarget !== null}
        title={cancelTarget?.cancelRequestedAt ? "Efetuar Cancelamento Definitivo" : "Cancelar assinatura de cliente"}
        onClose={() => {
          if (!canceling) {
            setCancelTarget(null);
            setCancelError(null);
          }
        }}
        maxWidth="max-w-md"
      >
        {cancelTarget && (
          <div className="space-y-4">
            {cancelTarget.cancelRequestedAt ? (
              <div className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-500/20 p-3.5 text-xs text-rose-200">
                <AlertTriangle className="h-5 w-5 shrink-0 text-rose-400 mt-0.5" />
                <div>
                  <p className="font-bold text-rose-100">Solicitação de Cancelamento do Cliente</p>
                  <p className="mt-1 leading-relaxed text-rose-200/90">
                    O cliente solicitou o encerramento do plano pelo portal. Ao confirmar abaixo, a assinatura será cancelada definitivamente na operadora (interrompendo cobranças futuras no cartão de crédito) e desvinculada do cadastro.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-300">
                <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
                <div>
                  <p className="font-semibold text-amber-200">Garantia de Direitos no Cancelamento</p>
                  <p className="mt-1 leading-relaxed text-zinc-300">
                    {cancelTarget.paymentMethod === "mercadopago"
                      ? "A assinatura será cancelada imediatamente na operadora e nenhuma nova cobrança recorrente será lançada no cartão do cliente. Os serviços restantes deste ciclo permanecerão gratuitos até a data de vigência final."
                      : "A recorrência será cancelada. O cliente continuará com direito aos serviços restantes gratuitos a R$ 0,00 até o final do ciclo contratado."}
                  </p>
                </div>
              </div>
            )}

            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">Cliente:</span>
                <span className="font-medium text-white">{cancelTarget.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Contato:</span>
                <span className="text-zinc-300 font-mono">{cancelTarget.phone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Plano:</span>
                <span className="font-medium text-white">{cancelTarget.planName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Valor mensal:</span>
                <span className="font-semibold text-army-300">{formatBRL(cancelTarget.amount)}/mês</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Forma de pagamento:</span>
                <span className="text-zinc-300">
                  {cancelTarget.paymentMethod === "mercadopago" ? "Assinatura Online" : "PIX / Balcão"}
                </span>
              </div>
            </div>

            {cancelError ? (
              <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
                {cancelError}
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="ghost"
                disabled={canceling}
                onClick={() => {
                  setCancelTarget(null);
                  setCancelError(null);
                }}
              >
                Manter assinatura
              </Button>
              <Button
                variant="danger"
                disabled={canceling}
                onClick={() => void handleConfirmCancel()}
              >
                <Ban className="h-4 w-4 mr-1.5" />
                {canceling
                  ? "Cancelando..."
                  : cancelTarget.cancelRequestedAt
                  ? "Efetuar Cancelamento Definitivo"
                  : "Confirmar cancelamento"}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal de Alteração de Vigência (Início e Fim) */}
      <Modal
        open={editingDatesTarget !== null}
        title="Alterar Vigência do Plano"
        onClose={() => {
          if (!datesSaving) {
            setEditingDatesTarget(null);
            setDatesError(null);
          }
        }}
        maxWidth="max-w-md"
      >
        {editingDatesTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">Cliente:</span>
                <span className="font-medium text-white">{editingDatesTarget.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Plano:</span>
                <span className="font-medium text-army-300">{editingDatesTarget.planName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Método:</span>
                <span className="text-zinc-300">
                  {editingDatesTarget.paymentMethod === "mercadopago" ? "Assinatura Online" : "PIX / Balcão"}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-300">
                  Definição de Datas
                </span>
                <button
                  type="button"
                  onClick={handleSet30DaysEdit}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-army-400 hover:text-army-300 transition-colors"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  +30 dias a partir de hoje
                </button>
              </div>

              <TextField
                label="Data de início do plano"
                type="date"
                value={editStartDate}
                onChange={(e) => setEditStartDate(e.target.value)}
              />

              <TextField
                label="Data de término / renovação do ciclo"
                type="date"
                value={editEndDate}
                onChange={(e) => setEditEndDate(e.target.value)}
              />
            </div>

            {datesError ? (
              <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
                {datesError}
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="ghost"
                disabled={datesSaving}
                onClick={() => {
                  setEditingDatesTarget(null);
                  setDatesError(null);
                }}
              >
                Cancelar
              </Button>
              <Button
                disabled={datesSaving}
                onClick={() => void handleSaveDates()}
              >
                {datesSaving ? "Salvando..." : "Salvar Vigência"}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal de Extrato de Serviços do Ciclo */}
      <Modal
        open={selectedCycleSubscriber !== null}
        title="Extrato de Serviços do Ciclo"
        onClose={() => setSelectedCycleSubscriber(null)}
        maxWidth="max-w-lg"
      >
        {selectedCycleSubscriber && (
          <div className="space-y-4">
            {/* Informações do Assinante e Vigência */}
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Cliente:</span>
                <span className="font-semibold text-white">{selectedCycleSubscriber.name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Plano:</span>
                <span className="font-medium text-army-300">{selectedCycleSubscriber.planName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Vigência do Ciclo:</span>
                <span className="font-mono text-zinc-300">
                  {formatISODate(selectedCycleSubscriber.cycle.startDate)} até{" "}
                  {formatISODate(selectedCycleSubscriber.cycle.endDate)}
                </span>
              </div>
            </div>

            {/* Saldo Consolidado por Cota */}
            {selectedCycleSubscriber.quotaUsage && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* Cortes */}
                <div className="rounded-xl border border-white/10 bg-zinc-950/80 p-3 text-center space-y-1">
                  <p className="text-[10px] uppercase font-semibold text-zinc-400">Cortes</p>
                  <p
                    className={`text-base font-bold font-mono ${
                      selectedCycleSubscriber.quotaUsage.cutsLimit === null ||
                      (selectedCycleSubscriber.quotaUsage.cutsRemaining ?? 0) > 0
                        ? "text-emerald-400"
                        : "text-amber-400"
                    }`}
                  >
                    {selectedCycleSubscriber.quotaUsage.cutsLimit === null
                      ? "Ilimitado"
                      : `${selectedCycleSubscriber.quotaUsage.cutsRemaining ?? 0} restante(s)`}
                  </p>
                  <p className="text-[10px] text-zinc-500 font-mono">
                    {selectedCycleSubscriber.quotaUsage.cutsLimit === null
                      ? `${selectedCycleSubscriber.quotaUsage.cutsUsed} realizados`
                      : `${selectedCycleSubscriber.quotaUsage.cutsUsed} de ${selectedCycleSubscriber.quotaUsage.cutsLimit} usados`}
                  </p>
                </div>

                {/* Barbas (se houver no plano) */}
                {Boolean(
                  selectedCycleSubscriber.quotaUsage.beardsLimit &&
                    selectedCycleSubscriber.quotaUsage.beardsLimit > 0,
                ) && (
                  <div className="rounded-xl border border-white/10 bg-zinc-950/80 p-3 text-center space-y-1">
                    <p className="text-[10px] uppercase font-semibold text-zinc-400">Barbas</p>
                    <p
                      className={`text-base font-bold font-mono ${
                        (selectedCycleSubscriber.quotaUsage.beardsRemaining ?? 0) > 0
                          ? "text-emerald-400"
                          : "text-amber-400"
                      }`}
                    >
                      {selectedCycleSubscriber.quotaUsage.beardsRemaining ?? 0} restante(s)
                    </p>
                    <p className="text-[10px] text-zinc-500 font-mono">
                      {selectedCycleSubscriber.quotaUsage.beardsUsed} de{" "}
                      {selectedCycleSubscriber.quotaUsage.beardsLimit} usados
                    </p>
                  </div>
                )}

                {/* Sobrancelhas (se houver no plano) */}
                {Boolean(
                  selectedCycleSubscriber.quotaUsage.eyebrowsLimit &&
                    selectedCycleSubscriber.quotaUsage.eyebrowsLimit > 0,
                ) && (
                  <div className="rounded-xl border border-white/10 bg-zinc-950/80 p-3 text-center space-y-1">
                    <p className="text-[10px] uppercase font-semibold text-zinc-400">Sobrancelhas</p>
                    <p
                      className={`text-base font-bold font-mono ${
                        (selectedCycleSubscriber.quotaUsage.eyebrowsRemaining ?? 0) > 0
                          ? "text-emerald-400"
                          : "text-amber-400"
                      }`}
                    >
                      {selectedCycleSubscriber.quotaUsage.eyebrowsRemaining ?? 0} restante(s)
                    </p>
                    <p className="text-[10px] text-zinc-500 font-mono">
                      {selectedCycleSubscriber.quotaUsage.eyebrowsUsed} de{" "}
                      {selectedCycleSubscriber.quotaUsage.eyebrowsLimit} usados
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Lista dos Agendamentos no Ciclo */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Agendamentos no Ciclo Atual ({selectedCycleSubscriber.cycleAppointments.length})
                </span>
              </div>

              {selectedCycleSubscriber.cycleAppointments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 p-5 text-center text-xs text-zinc-500">
                  Nenhum serviço agendado ou realizado neste ciclo até o momento.
                </div>
              ) : (
                <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                  {selectedCycleSubscriber.cycleAppointments.map((appt) => {
                    const sName = servicesMap.get(appt.serviceId)?.name || "Serviço";
                    const bName = barbersMap.get(appt.barberId ?? "")?.name || "Profissional";
                    const consumption = getServiceConsumption(appt.serviceId);
                    const parts: string[] = [];
                    if (consumption.cuts > 0) parts.push(`${consumption.cuts} corte`);
                    if (consumption.beards > 0) parts.push(`${consumption.beards} barba`);
                    if (consumption.eyebrows > 0) parts.push(`${consumption.eyebrows} sobrancelha`);

                    return (
                      <div
                        key={appt.id}
                        className="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.02] p-2.5 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-semibold text-white truncate">{sName}</p>
                          <p className="text-[11px] text-zinc-400">
                            {formatISODate(appt.date)} às {appt.time} · {bName}
                          </p>
                          {parts.length > 0 && (
                            <p className="text-[10px] text-army-300 font-mono">
                              Consumiu: {parts.join(" + ")}
                            </p>
                          )}
                        </div>
                        <Badge
                          tone={
                            appt.status === "concluido"
                              ? "success"
                              : appt.status === "confirmado"
                              ? "army"
                              : "neutral"
                          }
                          className="shrink-0 text-[10px]"
                        >
                          {appt.status === "concluido"
                            ? "Concluído"
                            : appt.status === "confirmado"
                            ? "Confirmado"
                            : "Agendado"}
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="ghost" onClick={() => setSelectedCycleSubscriber(null)}>
                Fechar
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
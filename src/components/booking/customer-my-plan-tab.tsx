"use client";

import { useMemo, useState, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  Clock3,
  CreditCard,
  Crown,
  HelpCircle,
  Loader2,
  RefreshCw,
  Scissors,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TextField } from "@/components/ui/field";
import type { Appointment, Plan } from "@/lib/types";
import type { CustomerSubscriptionData } from "@/lib/store-remote";
import { formatBRL, formatISODate } from "@/lib/utils";
import { calculatePlanQuotaUsage, formatCustomPlanFrequency, getSubscriptionCycle } from "@/lib/plans";

interface CustomerMyPlanTabProps {
  plans: Plan[];
  clientPlanId: string | null;
  clientName: string;
  clientPhone: string;
  subscription: CustomerSubscriptionData | null;
  appointments: Appointment[];
  onGoToBooking: () => void;
  onGoToPlans: () => void;
  onCancelPlan: () => Promise<{ ok: boolean; error?: string; requested?: boolean; message?: string }>;
  onRefresh?: () => Promise<void> | void;
}

export function CustomerMyPlanTab({
  plans,
  clientPlanId,
  clientName,
  clientPhone,
  subscription,
  appointments,
  onGoToBooking,
  onGoToPlans,
  onCancelPlan,
  onRefresh,
}: CustomerMyPlanTabProps): ReactNode {
  const [cancelModalOpen, setCancelModalOpen] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cancelSuccess, setCancelSuccess] = useState<boolean>(false);
  const [isRequestedFeedback, setIsRequestedFeedback] = useState<boolean>(false);

  // Estado de sincronização por e-mail (caso o assinante tenha pago com outro e-mail)
  const [syncEmail, setSyncEmail] = useState<string>("");
  const [syncLoading, setSyncLoading] = useState<boolean>(false);
  const [syncMessage, setSyncMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function handleSyncEmail(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!syncEmail.trim() || !syncEmail.includes("@")) {
      setSyncMessage({ type: "error", text: "Informe o e-mail cadastrado no Mercado Pago." });
      return;
    }
    setSyncLoading(true);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/public/customer/sync-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: clientPhone,
          email: syncEmail.trim(),
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string; data?: { planName?: string } };
      if (!res.ok || !data.ok) {
        setSyncMessage({
          type: "error",
          text: data.error || "Nenhuma assinatura ativa encontrada para este e-mail.",
        });
        return;
      }
      setSyncMessage({
        type: "success",
        text: `Plano "${data.data?.planName ?? "Ativo"}" vinculado com sucesso! Atualizando seus dados...`,
      });
      if (onRefresh) {
        await onRefresh();
      }
    } catch {
      setSyncMessage({
        type: "error",
        text: "Erro de conexão ao sincronizar. Tente novamente em instantes.",
      });
    } finally {
      setSyncLoading(false);
    }
  }

  const currentPlan = useMemo(() => {
    const found = plans.find((p) => p.id === clientPlanId);
    if (found) return found;
    if (clientPlanId || subscription) {
      const isCustom =
        Boolean(subscription?.customCuts) ||
        Boolean(subscription?.customBeards) ||
        Boolean(subscription?.customEyebrows) ||
        subscription?.planName?.toLowerCase().includes("personalizado") ||
        clientPlanId?.toLowerCase().includes("custom") ||
        clientPlanId?.toLowerCase().includes("personalizado");

      return {
        id: clientPlanId || subscription?.planId || "plan-custom",
        name: subscription?.planName || (isCustom ? "Plano Personalizado" : "Plano de Assinatura"),
        description: isCustom ? "Frequência e benefícios sob medida" : "Assinatura ativa",
        price: subscription?.amount ?? 0,
        cutsPerMonth: subscription?.customCuts ?? null,
        benefits: [
          "Frequência e serviços sob medida",
          "Agendamentos inclusos a R$ 0,00 nas quantidades contratadas",
          "Agendamento prioritário e sem filas",
        ],
        active: true,
        customPrice: true,
        createdAt: subscription?.createdAt || new Date().toISOString(),
      } as Plan;
    }
    return null;
  }, [plans, clientPlanId, subscription]);

  // Computa o ciclo de vigência da assinatura (data de pagamento até renovação)
  const cycle = useMemo(() => {
    return getSubscriptionCycle(subscription, subscription?.createdAt);
  }, [subscription]);

  // Detalhes de frequência customizada
  const customDetails = useMemo(() => {
    return {
      cuts: subscription?.customCuts ?? 0,
      beards: subscription?.customBeards ?? 0,
      eyebrows: subscription?.customEyebrows ?? 0,
    };
  }, [subscription]);

  // Cálculo avançado de cotas de ciclo (cortes, barbas, sobrancelhas)
  const quotaUsage = useMemo(() => {
    if (!currentPlan) return null;
    return calculatePlanQuotaUsage(
      currentPlan,
      appointments,
      customDetails,
      cycle.endDate,
      cycle.startDate
    );
  }, [currentPlan, appointments, customDetails, cycle]);

  // Verifica se o plano é PIX/Balcão e se necessita de renovação (por cota esgotada ou vigência)
  const isPixOrManual =
    subscription?.paymentMethod === "pix_manual" ||
    subscription?.paymentMethod === "manual" ||
    !subscription?.paymentMethod;

  const isCanceled = Boolean(
    subscription?.status === "canceled" ||
    subscription?.canceledAt ||
    subscription?.isGracePeriod
  );

  const isGracePeriod = Boolean(
    isCanceled &&
    !quotaUsage?.isCycleExpired &&
    !quotaUsage?.isFullyExhausted
  );

  const isExpiredOrExhaustedAfterCancel = Boolean(
    isCanceled &&
    (quotaUsage?.isCycleExpired || quotaUsage?.isFullyExhausted)
  );

  const needsPixRenewal = useMemo(() => {
    if (!currentPlan || !isPixOrManual || isCanceled) return false;
    return (
      (quotaUsage?.isFullyExhausted ?? false) ||
      (quotaUsage?.isCycleExpired ?? false)
    );
  }, [currentPlan, isPixOrManual, isCanceled, quotaUsage]);

  const isCreditCard = subscription?.paymentMethod === "mercadopago";
  const isCancelAlreadyRequested = Boolean(subscription?.cancelRequestedAt);

  async function handleConfirmCancel(): Promise<void> {
    setBusy(true);
    setErrorMsg(null);
    const res = await onCancelPlan();
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? "Não foi possível processar o cancelamento. Tente novamente.");
      return;
    }
    setIsRequestedFeedback(Boolean(res.requested) || isCreditCard);
    setCancelSuccess(true);
    setTimeout(() => {
      setCancelModalOpen(false);
      setCancelSuccess(false);
    }, 2400);
  }

  // ESTADO 1: Cliente sem plano ativo
  const displayBenefits = useMemo(() => {
    if (!currentPlan) return [];
    
    // Check hasCustomFrequency locally or safely
    const custom = currentPlan.customPrice || currentPlan.name.toLowerCase().includes("personalizado") || customDetails.cuts > 0;
    
    if (
      custom &&
      (customDetails.cuts > 0 || customDetails.beards > 0 || customDetails.eyebrows > 0)
    ) {
      const items: string[] = [];
      if (customDetails.cuts > 0) items.push(`${customDetails.cuts} cortes no ciclo de vigência`);
      if (customDetails.beards > 0) items.push(`${customDetails.beards} barbas no ciclo de vigência`);
      if (customDetails.eyebrows > 0) items.push(`${customDetails.eyebrows} sobrancelhas no ciclo de vigência`);
      items.push("Agendamentos inclusos a R$ 0,00 nas quantidades contratadas");
      items.push("Agendamento prioritário e sem filas");
      return items;
    }
    return currentPlan.benefits;
  }, [customDetails, currentPlan]);

  if (!currentPlan) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Meu Plano de Assinatura"
          description="Gerencie sua assinatura, consulte seus benefícios e acompanhe seu consumo de cortes."
          actions={
            <Button onClick={onGoToPlans} size="sm">
              <Sparkles className="h-3.5 w-3.5 mr-1 text-amber-300" />
              Ver Planos Studio Senna
            </Button>
          }
        />

        {/* Métricas Táticas de Benefícios */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard
            label="Custo por Corte"
            value="R$ 0,00"
            icon={Scissors}
            hint="Agendamentos inclusos na cota do seu plano"
            tone="positive"
          />
          <StatCard
            label="Prioridade de Agenda"
            value="Sem Fila"
            icon={ShieldCheck}
            hint="Horários nobres garantidos mensalmente"
            tone="default"
          />
          <StatCard
            label="Economia Mensal"
            value="Até 40%"
            icon={Sparkles}
            hint="Mais economia comparado ao corte avulso"
            tone="positive"
          />
        </div>

        <Card interactive className="p-6 sm:p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-army-900/60 text-army-300 border border-army-700/40">
            <Crown className="h-7 w-7 text-amber-400" />
          </div>
          <h3 className="mt-4 text-lg font-bold text-white">Você ainda não possui um plano ativo</h3>
          <p className="mx-auto mt-2 max-w-md text-xs sm:text-sm text-zinc-400 leading-relaxed">
            Com as assinaturas do Studio Senna, seus agendamentos são automáticos a{" "}
            <strong className="text-army-300 font-semibold">R$ 0,00</strong> por corte, garantindo prioridade de agenda e máxima previsibilidade financeira.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button onClick={onGoToPlans} size="lg">
              <Sparkles className="h-4 w-4 mr-1.5 text-amber-300" />
              Conhecer Planos Disponíveis
              <ArrowRight className="h-4 w-4 ml-1.5" />
            </Button>
            <Button variant="outline" onClick={onGoToBooking} size="lg">
              Agendar Corte Avulso
            </Button>
          </div>
        </Card>

        {/* Card de Recuperação & Sincronização Mercado Pago */}
        <Card interactive className="p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400 shrink-0" />
            <h4 className="text-sm font-semibold text-white">Já assinou pelo Mercado Pago e seu plano não apareceu?</h4>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Se você concluiu sua assinatura com um e-mail diferente, informe-o abaixo para sincronizar instantaneamente o seu plano a este WhatsApp (<strong className="text-zinc-200">{clientPhone}</strong>).
          </p>

          <form onSubmit={(e) => void handleSyncEmail(e)} className="mt-3 flex flex-col sm:flex-row gap-2 max-w-xl">
            <div className="flex-1">
              <TextField
                label="E-mail do Mercado Pago"
                type="email"
                placeholder="seuemail@exemplo.com"
                value={syncEmail}
                onChange={(e) => setSyncEmail(e.target.value)}
              />
            </div>
            <div className="sm:self-end">
              <Button
                type="submit"
                disabled={syncLoading}
                className="w-full sm:w-auto"
              >
                {syncLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Sincronizando...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                    Vincular Meu Plano
                  </>
                )}
              </Button>
            </div>
          </form>

          {syncMessage && (
            <p
              role="alert"
              className={`text-xs mt-2 rounded-lg px-3 py-2 border ${
                syncMessage.type === "success"
                  ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-300"
                  : "border-red-500/40 bg-red-950/40 text-red-300"
              }`}
            >
              {syncMessage.text}
            </p>
          )}
        </Card>
      </div>
    );
  }

  // ESTADO 2: Cliente com plano ativo
  const paidPrice =
    subscription?.amount !== undefined && subscription.amount > 0
      ? subscription.amount
      : currentPlan.price;

  const hasCustomFrequency =
    currentPlan.customPrice ||
    currentPlan.name.toLowerCase().includes("personalizado") ||
    customDetails.cuts > 0 ||
    customDetails.beards > 0 ||
    customDetails.eyebrows > 0;

  const customFrequencyText = hasCustomFrequency
    ? formatCustomPlanFrequency(customDetails)
    : null;

  const cutsLimit = quotaUsage?.cutsLimit ?? currentPlan.cutsPerMonth;
  const cutsInCycle = quotaUsage?.cutsUsed ?? 0;
  const cutsRemaining = quotaUsage?.cutsRemaining ?? 0;
  const isUnlimitedCuts = cutsLimit === null;
  const cutsProgressPercent = isUnlimitedCuts
    ? 100
    : Math.min(100, Math.round((cutsInCycle / Math.max(1, cutsLimit)) * 100));

  

  return (
    <div className="space-y-6">
      <PageHeader
        title="Meu Plano de Assinatura"
        description={`Titular: ${clientName || "Cliente"} · WhatsApp: ${clientPhone}`}
        actions={
          <div className="flex items-center gap-2">
            {isGracePeriod ? (
              <Badge tone="warning" dot pulse>
                Cancelado · Vigente até {formatISODate(cycle.endDate)}
              </Badge>
            ) : isExpiredOrExhaustedAfterCancel ? (
              <Badge tone="danger">
                Plano Encerrado
              </Badge>
            ) : needsPixRenewal ? (
              <Badge tone="warning" dot pulse>
                Renovação Pendente
              </Badge>
            ) : (
              <Badge tone="army" dot pulse>
                Assinatura Ativa
              </Badge>
            )}
            <Button onClick={onGoToBooking} size="sm">
              <Scissors className="h-3.5 w-3.5 mr-1" />
              Agendar Horário
            </Button>
          </div>
        }
      />

      {/* Banner de Destaque: Plano Cancelado em Período de Fruição de Serviços */}
      {isGracePeriod && (
        <Card className="border-amber-500/50 bg-gradient-to-r from-amber-950/40 via-amber-900/20 to-zinc-950 p-4 sm:p-5 shadow-lg shadow-amber-950/20">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40 mt-0.5">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Cancelamento Concluído · Benefícios Restantes Mantidos
                  </span>
                  <Badge tone="warning" className="text-[10px]">
                    {cutsRemaining} corte(s) restante(s) a R$ 0,00
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-zinc-300 leading-relaxed max-w-xl">
                  Sua assinatura foi cancelada e não haverá novas cobranças automáticas. Como garantia dos seus direitos, seus <strong className="text-white font-semibold">serviços restantes continuam 100% gratuitos (R$ 0,00)</strong> até <strong className="text-amber-300 font-semibold">{formatISODate(cycle.endDate)}</strong> ou até você utilizar sua cota contratada.
                </p>
              </div>
            </div>
            <Button
              onClick={onGoToBooking}
              className="shrink-0 font-semibold text-xs bg-amber-500 hover:bg-amber-400 text-zinc-950"
            >
              <Scissors className="h-4 w-4 mr-1.5" />
              Agendar com Cota Restante
              <ArrowRight className="h-4 w-4 ml-1.5" />
            </Button>
          </div>
        </Card>
      )}

      {/* Notificação destacada para Plano Cancelado com Cotas Esgotadas ou Vencido */}
      {isExpiredOrExhaustedAfterCancel && (
        <Card className="border-zinc-800 bg-zinc-950 p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-800 text-zinc-400 border border-zinc-700 mt-0.5">
                <XCircle className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                    Período de Fruição Encerrado
                  </span>
                  <Badge tone="danger" className="text-[10px]">
                    {quotaUsage?.isFullyExhausted ? "Todas as cotas utilizadas" : "Ciclo expirado"}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-zinc-400 leading-relaxed max-w-xl">
                  O período de vigência ou as cotas do seu plano cancelado chegaram ao fim. Para voltar a ter cortes inclusos a R$ 0,00, assine um novo plano quando desejar.
                </p>
              </div>
            </div>
            <Button
              onClick={onGoToPlans}
              className="shrink-0 font-semibold text-xs"
            >
              <Sparkles className="h-4 w-4 mr-1.5 text-amber-300" />
              Ver Novos Planos
              <ArrowRight className="h-4 w-4 ml-1.5" />
            </Button>
          </div>
        </Card>
      )}

      {/* Notificação destacada para Renovação PIX / Balcão quando expirado ou cotas esgotadas */}
      {needsPixRenewal && (
        <Card className="border-amber-500/40 bg-amber-950/20 p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 mt-0.5">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Renovação Pendente (PIX / Balcão)
                  </span>
                  <Badge tone="warning" className="text-[10px]">
                    {quotaUsage?.isFullyExhausted ? "Limite de cotas atingido" : "Ciclo vencido"}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-zinc-300 leading-relaxed max-w-xl">
                  {quotaUsage?.isFullyExhausted
                    ? "Você já utilizou todas as idas inclusas no seu plano deste ciclo. Renove para continuar agendando a R$ 0,00."
                    : `O período de vigência expirou em ${formatISODate(cycle.endDate)}. Renove para reativar suas cotas gratuitas.`}
                </p>
              </div>
            </div>
            <Button
              onClick={onGoToPlans}
              className="shrink-0 font-semibold text-xs"
            >
              <Sparkles className="h-4 w-4 mr-1.5 text-amber-300" />
              Renovar Plano via PIX
              <ArrowRight className="h-4 w-4 ml-1.5" />
            </Button>
          </div>
        </Card>
      )}

      {/* Grade de Métricas Táticas (Idêntica ao Dashboard do Gestor) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Plano Vigente"
          value={currentPlan.name}
          icon={Crown}
          hint={
            isGracePeriod
              ? `Cancelado · Válido até ${formatISODate(cycle.endDate)}`
              : isExpiredOrExhaustedAfterCancel
              ? "Encerrado"
              : needsPixRenewal
              ? "Renovação Pendente"
              : "Assinatura Ativa"
          }
          tone={isGracePeriod ? "default" : needsPixRenewal || isExpiredOrExhaustedAfterCancel ? "negative" : "positive"}
        />
        <StatCard
          label="Mensalidade"
          value={formatBRL(paidPrice)}
          icon={CreditCard}
          hint="Custo por agendamento: R$ 0,00"
          tone="default"
        />
        <StatCard
          label="Cotas de Cortes"
          value={isUnlimitedCuts ? "Ilimitado" : `${cutsRemaining} restante(s)`}
          icon={Scissors}
          hint={isUnlimitedCuts ? "Agende à vontade" : `${cutsInCycle} de ${cutsLimit} realizados`}
          tone="positive"
        />
        <StatCard
          label="Vigência do Ciclo"
          value={formatISODate(cycle.endDate)}
          icon={Calendar}
          hint={`Iniciado em ${formatISODate(cycle.startDate)}`}
          tone="default"
        />
      </div>

      {/* Grid com Card Principal do Plano e Painel de Métricas */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Card Principal do Plano */}
        <div className="lg:col-span-2">
          <Card interactive className="h-full p-5 sm:p-7 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-army-400">
                  Plano Contratado
                </span>
                <h3 className="text-2xl font-bold tracking-tight text-white sm:text-3xl mt-0.5">
                  {currentPlan.name}
                </h3>
                {customFrequencyText ? (
                  <p className="mt-1 text-xs font-semibold text-army-300">
                    Frequência sob medida: {customFrequencyText}
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-zinc-400">{currentPlan.description}</p>
                )}
              </div>

              <div className="text-right shrink-0">
                <p className="text-2xl font-bold text-army-300 sm:text-3xl font-mono">
                  {formatBRL(paidPrice)}
                </p>
                <p className="text-[11px] text-zinc-500 font-medium">valor pago / ciclo</p>
              </div>
            </div>

            {/* Destaque: Custo por agendamento = R$ 0,00 */}
            <div className="rounded-xl border border-army-600/40 bg-army-950/40 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-army-900/60 text-army-300 shrink-0 border border-army-700/40">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-army-200">
                    Custo por agendamento: R$ 0,00
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Serviços inclusos no seu plano ficam 100% gratuitos (R$ 0,00) até o limite da cota contratada.
                  </p>
                </div>
              </div>
              <Button size="sm" onClick={onGoToBooking} className="shrink-0">
                <Scissors className="h-3.5 w-3.5 mr-1" />
                Agendar horário
              </Button>
            </div>

            {/* Benefícios Inclusos */}
            <div className="pt-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2.5">
                Vantagens do seu plano:
              </p>
              <ul className="grid gap-2 sm:grid-cols-2">
                {displayBenefits.map((benefit) => (
                  <li key={benefit} className="flex items-start gap-2 text-xs text-zinc-300">
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-army-900/80 text-army-300 mt-0.5 border border-army-700/40">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        </div>

        {/* Painel Lateral: Consumo do Ciclo e Dados de Cobrança */}
        <div className="space-y-4">
          {/* Card Consumo do Ciclo */}
          <Card interactive className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Consumo do Ciclo Atual
                </p>
                <p className="text-[10px] text-army-300 font-mono mt-0.5">
                  Válido: {formatISODate(cycle.startDate)} até {formatISODate(cycle.endDate)}
                </p>
              </div>
              <Calendar className="h-4 w-4 text-army-400 shrink-0 mt-0.5" />
            </div>

            {/* Consumo de Cortes */}
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <p className="text-sm font-semibold text-white">
                  Cortes:{" "}
                  <span className="text-base font-bold text-army-300 font-mono">
                    {cutsInCycle}
                  </span>{" "}
                  <span className="text-xs font-normal text-zinc-400">
                    {isUnlimitedCuts ? "realizados" : `de ${cutsLimit}`}
                  </span>
                </p>
                <span className="text-xs font-semibold text-army-300 font-mono">
                  {isUnlimitedCuts ? "Ilimitado" : `${cutsProgressPercent}%`}
                </span>
              </div>

              {!isUnlimitedCuts && (
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-army-500 transition-all duration-500"
                    style={{ width: `${cutsProgressPercent}%` }}
                  />
                </div>
              )}
            </div>

            {/* Consumo de Barbas */}
            {Boolean(quotaUsage?.beardsLimit && quotaUsage.beardsLimit > 0) && (
              <div className="space-y-1.5 pt-1 border-t border-white/5">
                <div className="flex items-baseline justify-between">
                  <p className="text-sm font-semibold text-white">
                    Barbas:{" "}
                    <span className="text-base font-bold text-army-300 font-mono">
                      {quotaUsage?.beardsUsed ?? 0}
                    </span>{" "}
                    <span className="text-xs font-normal text-zinc-400">
                      de {quotaUsage?.beardsLimit ?? 0}
                    </span>
                  </p>
                  <span className="text-xs font-semibold text-army-300 font-mono">
                    {Math.min(
                      100,
                      Math.round(
                        ((quotaUsage?.beardsUsed ?? 0) / Math.max(1, quotaUsage?.beardsLimit ?? 1)) * 100,
                      ),
                    )}
                    %
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-army-500 transition-all duration-500"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          ((quotaUsage?.beardsUsed ?? 0) / Math.max(1, quotaUsage?.beardsLimit ?? 1)) * 100,
                        ),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Consumo de Sobrancelhas */}
            {Boolean(quotaUsage?.eyebrowsLimit && quotaUsage.eyebrowsLimit > 0) && (
              <div className="space-y-1.5 pt-1 border-t border-white/5">
                <div className="flex items-baseline justify-between">
                  <p className="text-sm font-semibold text-white">
                    Sobrancelhas:{" "}
                    <span className="text-base font-bold text-army-300 font-mono">
                      {quotaUsage?.eyebrowsUsed ?? 0}
                    </span>{" "}
                    <span className="text-xs font-normal text-zinc-400">
                      de {quotaUsage?.eyebrowsLimit ?? 0}
                    </span>
                  </p>
                  <span className="text-xs font-semibold text-army-300 font-mono">
                    {Math.min(
                      100,
                      Math.round(
                        ((quotaUsage?.eyebrowsUsed ?? 0) / Math.max(1, quotaUsage?.eyebrowsLimit ?? 1)) * 100,
                      ),
                    )}
                    %
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-army-500 transition-all duration-500"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          ((quotaUsage?.eyebrowsUsed ?? 0) / Math.max(1, quotaUsage?.eyebrowsLimit ?? 1)) * 100,
                        ),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <p className="text-[11px] text-zinc-400 pt-1">
              {isUnlimitedCuts
                ? "Você pode agendar quantos cortes precisar durante a vigência do seu ciclo."
                : (quotaUsage?.cutsRemaining ?? 0) <= 0
                ? "Cota de cortes atingida no ciclo atual. Renove o plano para continuar a R$ 0,00."
                : `Você ainda tem ${cutsRemaining} corte(s) com valor zerado até ${formatISODate(cycle.endDate)}.`}
            </p>
          </Card>

          {/* Card Detalhes da Cobrança */}
          <Card interactive className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Cobrança & Ciclo
              </p>
              <CreditCard className="h-4 w-4 text-army-400" />
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">Forma de pagamento:</span>
                <span className="font-medium text-white">
                  {subscription?.paymentMethod === "mercadopago"
                    ? "Mercado Pago (Recorrente)"
                    : subscription?.paymentMethod === "pix_manual"
                    ? "PIX (Renovação Manual)"
                    : "Balcão / Manual"}
                </span>
              </div>

              {subscription?.nextPaymentDate && (
                <div className="flex justify-between">
                  <span className="text-zinc-500">Próxima renovação:</span>
                  <span className="font-medium text-army-300 font-mono">
                    {formatISODate(subscription.nextPaymentDate)}
                  </span>
                </div>
              )}

              <div className="flex justify-between">
                <span className="text-zinc-500">Status do ciclo:</span>
                <span
                  className={`font-medium ${
                    needsPixRenewal ? "text-amber-400 font-semibold" : "text-army-300"
                  }`}
                >
                  {needsPixRenewal ? "Renovação Necessária" : "Regular / Ativo"}
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Zona de Ações Secundárias & Cancelamento */}
      <Card className="p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="space-y-0.5 text-center sm:text-left">
          <p className="text-xs font-medium text-zinc-300">
            {isGracePeriod
              ? "Assinatura cancelada · Fruição de serviços restantes garantida"
              : isExpiredOrExhaustedAfterCancel
              ? "Plano de assinatura encerrado"
              : "Deseja migrar de plano ou gerenciar sua assinatura?"}
          </p>
          <p className="text-[11px] text-zinc-500">
            {isGracePeriod
              ? `Não haverá novas cobranças automáticas. Seus serviços restantes continuam gratuitos até ${formatISODate(cycle.endDate)}.`
              : isExpiredOrExhaustedAfterCancel
              ? "Você pode assinar um novo plano a qualquer momento para voltar a ter cortes inclusos."
              : isCancelAlreadyRequested
              ? "Sua solicitação de cancelamento está em processamento pela nossa equipe."
              : isCreditCard
              ? "Assinaturas no cartão de crédito passam por processamento da nossa equipe."
              : "Você pode alterar para outro plano ou cancelar sem multa a qualquer momento."}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Button variant="outline" size="sm" onClick={onGoToPlans}>
            {isGracePeriod || isExpiredOrExhaustedAfterCancel ? "Conhecer outros planos" : "Ver outros planos"}
          </Button>
          {isGracePeriod || isExpiredOrExhaustedAfterCancel ? (
            <span className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900/70 px-3 py-1.5 text-xs font-semibold text-zinc-300 shadow-sm">
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              Cancelamento Ativo (Sem cobranças)
            </span>
          ) : isCancelAlreadyRequested ? (
            <span className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-950/40 px-3 py-1.5 text-xs font-semibold text-amber-300 shadow-sm">
              <Clock3 className="h-3.5 w-3.5 text-amber-400" />
              Cancelamento solicitado
            </span>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="text-red-400 hover:bg-red-950/40 hover:text-red-300"
              onClick={() => {
                setErrorMsg(null);
                setCancelModalOpen(true);
              }}
            >
              <XCircle className="h-4 w-4 mr-1.5" />
              {isCreditCard ? "Solicitar cancelamento do plano" : "Cancelar meu plano"}
            </Button>
          )}
        </div>
      </Card>

      {/* Modal Defensivo de Confirmação de Cancelamento */}
      <Modal
        open={cancelModalOpen}
        onClose={() => {
          if (!busy) setCancelModalOpen(false);
        }}
        title={isCreditCard ? "Solicitar Cancelamento do Plano" : "Cancelar Plano de Assinatura"}
      >
        <div className="space-y-4">
          {cancelSuccess ? (
            <div className="py-6 text-center space-y-2">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-950 border border-emerald-700/50 text-emerald-400">
                <Check className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-white">
                {isRequestedFeedback || isCreditCard
                  ? "Solicitação enviada com sucesso!"
                  : "Plano cancelado com sucesso"}
              </p>
              <p className="text-xs text-zinc-400 max-w-sm mx-auto">
                {isRequestedFeedback || isCreditCard
                  ? "A equipe do Studio Senna foi notificada e efetuará o cancelamento da renovação no cartão. Seus serviços restantes continuam garantidos!"
                  : `Suas preferências foram atualizadas. Seus serviços restantes continuam gratuitos até ${formatISODate(cycle.endDate)}!`}
              </p>
            </div>
          ) : (
            <>
              {isCreditCard ? (
                <div className="flex items-start gap-3 rounded-xl border border-amber-900/40 bg-amber-950/30 p-3.5 text-xs text-amber-200">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
                  <div className="space-y-1.5">
                    <p className="font-semibold text-amber-300">Como funciona o cancelamento por Cartão:</p>
                    <p className="text-zinc-300 leading-relaxed">
                      Como sua assinatura é cobrada de forma recorrente no cartão de crédito, ao confirmar, enviaremos imediatamente uma <strong className="text-white">solicitação de cancelamento para nossa equipe</strong> para que nenhuma nova cobrança seja efetuada.
                    </p>
                    <p className="text-amber-200/90 leading-relaxed pt-1">
                      <strong className="text-white">Seus direitos são preservados:</strong> você continuará com direito a usufruir gratuitamente dos seus serviços restantes contratados até o final da vigência paga em <strong className="text-white font-mono">{formatISODate(cycle.endDate)}</strong>.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3 rounded-xl border border-amber-900/40 bg-amber-950/30 p-3.5 text-xs text-amber-200">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
                  <div className="space-y-1.5">
                    <p className="font-semibold text-amber-300">Condições do cancelamento:</p>
                    <p className="text-zinc-300 leading-relaxed">
                      Ao cancelar, sua assinatura será encerrada e <strong className="text-white">nenhuma cobrança futura será realizada</strong>.
                    </p>
                    <p className="text-amber-200/90 leading-relaxed pt-1">
                      <strong className="text-white">Você NÃO perde os serviços já pagos:</strong> seus cortes e serviços restantes ({cutsRemaining} corte(s) disponíveis) continuarão <strong className="text-white font-semibold">100% gratuitos (R$ 0,00)</strong> até o fim do ciclo em <strong className="text-white font-mono">{formatISODate(cycle.endDate)}</strong> ou até você consumir sua cota.
                    </p>
                  </div>
                </div>
              )}

              {errorMsg && (
                <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/50 px-3 py-2 text-xs text-red-300">
                  {errorMsg}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  onClick={() => setCancelModalOpen(false)}
                  disabled={busy}
                >
                  Manter meu plano
                </Button>
                <Button
                  variant={isCreditCard ? "primary" : "danger"}
                  onClick={() => void handleConfirmCancel()}
                  disabled={busy}
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                      Processando...
                    </>
                  ) : isCreditCard ? (
                    "Confirmar solicitação de cancelamento"
                  ) : (
                    "Sim, cancelar plano"
                  )}
                </Button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}

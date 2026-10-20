"use client";

import { useMemo, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { PixPaymentModal } from "@/components/billing/pix-payment-modal";
import { PlanConfirmModal } from "@/components/billing/plan-confirm-modal";
import { startPixPayment, startMercadoPagoCheckout } from "@/lib/mercadopago/client";
import { resolvePlanLine, sortPlansStable } from "@/lib/plans";
import type { Barber, Plan } from "@/lib/types";
import type { PixPaymentResponse } from "@/lib/validation";
import { formatBRL, cn } from "@/lib/utils";

interface CustomerPlansTabProps {
  plans: Plan[];
  clientPlanId: string | null;
  clientName: string;
  clientPhone?: string;
  clientEmail?: string;
  barbers?: Barber[];
  selectedBarberId?: string | null;
  onSelectBarber?: (barberId: string) => void;
}

type PlanCategoryFilter = "all" | "club" | "premium" | "deluxe" | "custom";

export function CustomerPlansTab({
  plans,
  clientPlanId,
  clientName,
  clientPhone,
  clientEmail,
  barbers,
  selectedBarberId,
  onSelectBarber,
}: CustomerPlansTabProps): ReactNode {
  const activePlans = useMemo(
    () => sortPlansStable(plans.filter((plan) => plan.active)),
    [plans],
  );

  const [category, setCategory] = useState<PlanCategoryFilter>("all");

  const groupedPlans = useMemo(() => {
    return {
      club: activePlans.filter((p) => resolvePlanLine(p) === "club"),
      premium: activePlans.filter((p) => resolvePlanLine(p) === "premium"),
      deluxe: activePlans.filter((p) => resolvePlanLine(p) === "deluxe"),
      custom: activePlans.filter(
        (p) => resolvePlanLine(p) === "custom" || p.customPrice || resolvePlanLine(p) === "other",
      ),
    };
  }, [activePlans]);

  const displayedPlans = useMemo(() => {
    if (category === "all") return activePlans;
    if (category === "club") return groupedPlans.club;
    if (category === "premium") return groupedPlans.premium;
    if (category === "deluxe") return groupedPlans.deluxe;
    if (category === "custom") return groupedPlans.custom;
    return activePlans;
  }, [category, activePlans, groupedPlans]);

  // Plano em foco para abertura do modal
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState<boolean>(false);

  // Controle de emissão de PIX
  const [busy, setBusy] = useState<boolean>(false);
  const [pixModalData, setPixModalData] = useState<PixPaymentResponse | null>(null);
  const [isPixModalOpen, setIsPixModalOpen] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleOpenPlan(plan: Plan): void {
    setSelectedPlan(plan);
    setErrorMessage(null);
    setIsConfirmModalOpen(true);
  }

  async function handleConfirmPix(formData: { name: string; cpf: string; email: string; customAmount?: number; customCuts?: number; customBeards?: number; customEyebrows?: number; }): Promise<void> {
    if (!selectedPlan) return;

    setBusy(true);
    setErrorMessage(null);

    const result = await startPixPayment({
      planId: selectedPlan.id,
      customerName: formData.name,
      customerCpf: formData.cpf,
      customerEmail: formData.email,
      customerPhone: clientPhone?.trim() || undefined,
      amount: formData.customAmount,
      customCuts: formData.customCuts,
      customBeards: formData.customBeards,
      customEyebrows: formData.customEyebrows,
    });
    setBusy(false);

    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }

    setIsConfirmModalOpen(false);
    setPixModalData(result.data);
    setIsPixModalOpen(true);
  }

  async function handleConfirmCard(formData: { name: string; cpf: string; email: string; customAmount?: number; customCuts?: number; customBeards?: number; customEyebrows?: number; }): Promise<void> {
    if (!selectedPlan) return;

    setBusy(true);
    setErrorMessage(null);

    const result = await startMercadoPagoCheckout({
      plan: {
        id: selectedPlan.id,
        name: selectedPlan.name,
        customPrice: selectedPlan.customPrice,
        paymentLink: selectedPlan.paymentLink,
      },
      customerName: formData.name,
      customerCpf: formData.cpf,
      customerEmail: formData.email,
      customerPhone: clientPhone?.trim() || undefined,
      amount: formData.customAmount,
      customCuts: formData.customCuts,
      customBeards: formData.customBeards,
      customEyebrows: formData.customEyebrows,
    });
    setBusy(false);

    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }

    setIsConfirmModalOpen(false);
    try {
      const opened = window.open(result.url, "_blank", "noopener,noreferrer");
      if (!opened || opened.closed || typeof opened.closed === "undefined") {
        window.location.href = result.url;
      }
    } catch {
      window.location.href = result.url;
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Planos de Assinatura"
        description="Cortes recorrentes com valor fixo, agendamento a R$ 0,00 e vantagens exclusivas no Studio Senna."
      />

      {/* Seletor de Barbeiro dos Planos */}
      {barbers && barbers.length > 1 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-white/10 bg-ink-900/80 p-3.5 backdrop-blur-md">
          <div className="space-y-0.5">
            <span className="text-xs font-semibold text-zinc-200">Escolha o Profissional:</span>
            <p className="text-[11px] text-zinc-400">Cada barbeiro possui sua própria tabela de planos e benefícios.</p>
          </div>
          <div className="flex items-center gap-2">
            {barbers.map((b) => {
              const isSelected = (selectedBarberId || "senna") === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectBarber?.(b.id)}
                  className={cn(
                    "rounded-xl px-4 py-2 text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5",
                    isSelected
                      ? "bg-army-600 text-white shadow-md shadow-army-950/40 border border-army-500/50"
                      : "bg-ink-800/80 text-zinc-400 hover:bg-ink-700 hover:text-white border border-white/5"
                  )}
                >
                  <span className={cn("h-1.5 w-1.5 rounded-full", isSelected ? "bg-white" : "bg-zinc-500")} />
                  {b.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {activePlans.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-8 text-center text-sm text-zinc-400">
          Nenhum plano disponível para o profissional selecionado no momento.
        </div>
      ) : (
        <>
          {/* Categorias no Estilo Militar do Studio Senna */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/10 bg-black/40 p-1.5 backdrop-blur-md">
        <button
          type="button"
          onClick={() => setCategory("all")}
          className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
            category === "all"
              ? "bg-army-600 text-white shadow-md shadow-army-950/40"
              : "text-zinc-400 hover:text-zinc-200 hover:bg-white/5"
          }`}
        >
          Todos ({activePlans.length})
        </button>
        <button
          type="button"
          onClick={() => setCategory("club")}
          className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
            category === "club"
              ? "bg-army-600 text-white shadow-md shadow-army-950/40"
              : "text-zinc-400 hover:text-zinc-200 hover:bg-white/5"
          }`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-army-400" />
          Club ({groupedPlans.club.length})
        </button>
        <button
          type="button"
          onClick={() => setCategory("premium")}
          className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
            category === "premium"
              ? "bg-army-600 text-white shadow-md shadow-army-950/40"
              : "text-zinc-400 hover:text-zinc-200 hover:bg-white/5"
          }`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-army-400" />
          Premium ({groupedPlans.premium.length})
        </button>
        <button
          type="button"
          onClick={() => setCategory("deluxe")}
          className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
            category === "deluxe"
              ? "bg-army-600 text-white shadow-md shadow-army-950/40"
              : "text-zinc-400 hover:text-zinc-200 hover:bg-white/5"
          }`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-army-400" />
          Deluxe ({groupedPlans.deluxe.length})
        </button>
        <button
          type="button"
          onClick={() => setCategory("custom")}
          className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
            category === "custom"
              ? "bg-army-600 text-white shadow-md shadow-army-950/40"
              : "text-zinc-400 hover:text-zinc-200 hover:bg-white/5"
          }`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-army-300" />
          Personalizado ({groupedPlans.custom.length})
        </button>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-xs text-red-300">
          {errorMessage}
        </div>
      )}

      {/* Grid de Cards dos Planos */}
      <div className="grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {displayedPlans.map((plan) => {
          const isUserPlan = plan.id === clientPlanId;
          const lineId = resolvePlanLine(plan);
          const lineLabel =
            lineId === "deluxe"
              ? "Senna Deluxe · Corte + Barba + Sobrancelha"
              : lineId === "premium"
              ? "Senna Premium · Corte + Barba"
              : lineId === "club"
              ? "Senna Club · Somente Corte"
              : "Personalizado · Sob Medida";

          return (
            <motion.div
              key={plan.id}
              whileHover={{ scale: 1.01 }}
              transition={{ type: "spring", stiffness: 350, damping: 25 }}
              className="h-full"
            >
              <Card
                interactive
                className={`flex h-full flex-col justify-between gap-4 p-5 transition-all border border-white/10 bg-ink-900/60 hover:border-army-500/50 ${
                  isUserPlan ? "shiny-border border-transparent bg-transparent" : ""
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[10px] uppercase font-mono tracking-widest text-army-400">
                        {lineLabel}
                      </p>
                      <h3 className="text-base font-semibold text-white mt-0.5">{plan.name}</h3>
                    </div>
                    {isUserPlan && (
                      <Badge tone="army" className="text-[10px]">
                        Seu Plano
                      </Badge>
                    )}
                  </div>

                  <p className="text-xs text-zinc-400">{plan.description}</p>

                  <div className="pt-1">
                    {plan.customPrice || plan.price === 0 ? (
                      <span className="text-lg text-army-300 font-semibold">Valor no Checkout</span>
                    ) : (
                      <p className="text-2xl font-bold tracking-tight text-army-300 font-mono">
                        {formatBRL(plan.price)}
                        <span className="ml-1 text-xs font-normal text-zinc-500">/mês</span>
                      </p>
                    )}
                  </div>

                  {/* Benefícios */}
                  <ul className="space-y-1.5 border-t border-white/5 pt-3">
                    {plan.benefits.map((benefit) => (
                      <li key={benefit} className="text-xs text-zinc-300 pl-2.5 border-l-2 border-army-700/50">
                        {benefit}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Botão de Ação Direta no Card */}
                <div className="pt-3 border-t border-white/5">
                  {isUserPlan ? (
                    <Button
                      variant="outline"
                      size="md"
                      className="w-full text-xs font-semibold"
                      onClick={() => handleOpenPlan(plan)}
                    >
                      Renovar ou Gerenciar
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="md"
                      className="w-full text-xs font-semibold bg-army-600 hover:bg-army-500 text-white shadow-md shadow-army-950/40"
                      onClick={() => handleOpenPlan(plan)}
                    >
                      Assinar Plano
                    </Button>
                  )}
                </div>
              </Card>
            </motion.div>
          );
        })}
      </div>
      </>
      )}

      {/* Modal de Confirmação Oficial */}
      <PlanConfirmModal
        isOpen={isConfirmModalOpen}
        plan={selectedPlan}
        clientName={clientName}
        clientPhone={clientPhone}
        clientEmail={clientEmail}
        apiError={errorMessage}
        onConfirmPix={handleConfirmPix}
        onConfirmCard={handleConfirmCard}
        onClose={() => {
          setIsConfirmModalOpen(false);
          setErrorMessage(null);
        }}
        busy={busy}
      />

      {/* Modal de Pagamento Pix Transparente */}
      <PixPaymentModal
        isOpen={isPixModalOpen}
        onClose={() => setIsPixModalOpen(false)}
        pixData={pixModalData}
        planName={selectedPlan?.name ?? "Plano Studio Senna"}
        onPaymentSuccess={() => {
          setTimeout(() => {
            window.location.reload();
          }, 2000);
        }}
      />
    </div>
  );
}

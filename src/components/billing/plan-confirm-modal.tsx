"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClientPortal } from "@/components/ui/portal";
import { formatBRL } from "@/lib/utils";
import type { Plan } from "@/lib/types";

export interface PlanConfirmFormData {
  name: string;
  cpf: string;
  email: string;
  customAmount?: number;
  customCuts?: number;
  customBeards?: number;
  customEyebrows?: number;
}

interface PlanConfirmModalProps {
  readonly isOpen: boolean;
  readonly plan: Plan | null;
  readonly clientName?: string;
  readonly clientPhone?: string;
  readonly clientEmail?: string;
  readonly apiError?: string | null;
  readonly onConfirmPayment: (formData: PlanConfirmFormData) => Promise<void> | void;
  readonly onClose: () => void;
  readonly busy?: boolean;
}

export function PlanConfirmModal({
  isOpen,
  plan,
  clientName = "",
  clientEmail = "",
  apiError = null,
  onConfirmPayment,
  onClose,
  busy = false,
}: PlanConfirmModalProps): ReactNode {
  const [name, setName] = useState<string>(clientName);
  const [cpf, setCpf] = useState<string>("");
  const [email, setEmail] = useState<string>(clientEmail);
  const [customAmount, setCustomAmount] = useState<string>("");
  const [customCuts, setCustomCuts] = useState<string>("");
  const [customBeards, setCustomBeards] = useState<string>("");
  const [customEyebrows, setCustomEyebrows] = useState<string>("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setFormError(null);
      if (clientName) setName(clientName);
      if (clientEmail) setEmail(clientEmail);
    }
  }, [isOpen, clientName, clientEmail]);

  // Fechar modal com Escape
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);

  if (!isOpen || !plan) return null;

  const isCustom = plan.customPrice === true;

  function formatCpf(v: string): string {
    const d = v.replace(/\D/g, "").slice(0, 11);
    if (d.length <= 3) return d;
    if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
    if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
    return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  }

  function handleSubmit(): void {
    setFormError(null);

    const cleanName = name.trim();
    if (!cleanName || cleanName.length < 3) {
      setFormError("Informe seu nome completo para emissão da assinatura.");
      return;
    }

    const cleanDigits = cpf.replace(/\D/g, "");
    if (cleanDigits.length !== 11) {
      setFormError("Informe um CPF válido com 11 dígitos.");
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@") || !cleanEmail.includes(".")) {
      setFormError("Informe um e-mail válido para recebimento do comprovante.");
      return;
    }

    let parsedAmount: number | undefined = undefined;
    if (isCustom) {
      const parsed = parseFloat(customAmount.replace(",", "."));
      if (isNaN(parsed) || parsed <= 0) {
        setFormError("Informe um valor mensal válido para o plano personalizado.");
        return;
      }
      parsedAmount = parsed;
    }

    const payload: PlanConfirmFormData = {
      name: cleanName,
      cpf: cleanDigits,
      email: cleanEmail,
      customAmount: parsedAmount,
      customCuts: isCustom && customCuts ? parseInt(customCuts, 10) : undefined,
      customBeards: isCustom && customBeards ? parseInt(customBeards, 10) : undefined,
      customEyebrows: isCustom && customEyebrows ? parseInt(customEyebrows, 10) : undefined,
    };

    void onConfirmPayment(payload);
  }

  return (
    <ClientPortal>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            {/* Backdrop */}
            <motion.button
              aria-label="Fechar"
              className="absolute inset-0 bg-black/90 backdrop-blur-md cursor-default"
              onClick={onClose}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />

            {/* Modal */}
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Confirmar assinatura"
              className="relative z-10 w-full max-w-md rounded-2xl border border-army-600/30 bg-[#0a0d0b] text-white shadow-[0_25px_80px_rgba(0,0,0,0.95),0_0_0_1px_rgba(255,255,255,0.06)] overflow-hidden"
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-army-900/50 bg-[#0e1310] px-5 py-4">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-widest text-army-400 mb-0.5">
                    Studio Senna · Assinaturas
                  </p>
                  <h2 className="text-base font-semibold text-white">Contratar Plano</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={onClose} aria-label="Fechar modal">
                  <X className="h-4 w-4" />
                </Button>
              </div>

              {/* Corpo */}
              <div className="bg-[#0a0d0b] p-5 space-y-4">
                {/* Resumo do plano selecionado */}
                <div className="rounded-xl border border-army-600/30 bg-army-950/20 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-mono uppercase tracking-widest text-army-400">
                        Plano Selecionado
                      </p>
                      <p className="mt-0.5 text-lg font-bold text-white">{plan.name}</p>
                      <p className="text-xs text-zinc-400 mt-0.5">{plan.description}</p>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-white/[0.06] flex items-baseline justify-between">
                    <span className="text-xs text-zinc-400">Mensalidade:</span>
                    {isCustom ? (
                      <span className="text-base font-bold text-army-300">Valor acordado</span>
                    ) : (
                      <p className="text-xl font-bold text-army-300 tracking-tight font-mono">
                        {formatBRL(plan.price)}
                        <span className="ml-1 text-xs font-normal text-zinc-500">/mês</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Benefícios */}
                {plan.benefits.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-mono uppercase tracking-widest text-army-400">
                      Incluso no plano
                    </p>
                    <ul className="space-y-1">
                      {plan.benefits.map((b) => (
                        <li key={b} className="text-xs text-zinc-300 pl-2.5 border-l-2 border-army-600/60">
                          {b}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Formulário de Identificação do Pagamento */}
                <div className="rounded-xl border border-army-700/30 bg-army-950/20 p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-zinc-300 font-medium">
                      Dados para Ativação da Assinatura
                    </p>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 bg-emerald-950/60 border border-emerald-800/40 px-2 py-0.5 rounded-full">
                      <ShieldCheck className="h-3 w-3" />
                      Ambiente Seguro
                    </span>
                  </div>

                  <div className="space-y-2">
                    <input
                      type="text"
                      placeholder="Nome completo"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="CPF (000.000.000-00)"
                        maxLength={14}
                        value={cpf}
                        onChange={(e) => setCpf(formatCpf(e.target.value))}
                        className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                      />
                      <input
                        type="email"
                        placeholder="E-mail para comprovante"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                      />
                    </div>

                    {isCustom && (
                      <div className="space-y-2 pt-2 border-t border-white/5">
                        <p className="text-xs text-zinc-400">Personalização acordada:</p>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="Valor mensal (R$)"
                          value={customAmount}
                          onChange={(e) => setCustomAmount(e.target.value)}
                          className="w-full rounded-lg border border-army-500/50 bg-black/50 px-3 py-2 text-xs text-army-300 placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                        />
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="number"
                            min="0"
                            placeholder="Cortes"
                            value={customCuts}
                            onChange={(e) => setCustomCuts(e.target.value)}
                            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                          />
                          <input
                            type="number"
                            min="0"
                            placeholder="Barbas"
                            value={customBeards}
                            onChange={(e) => setCustomBeards(e.target.value)}
                            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                          />
                          <input
                            type="number"
                            min="0"
                            placeholder="Sobrancelhas"
                            value={customEyebrows}
                            onChange={(e) => setCustomEyebrows(e.target.value)}
                            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Feedback de erro */}
                  {(formError || apiError) && (
                    <div className="rounded-xl border border-red-500/40 bg-red-950/60 p-2.5 text-xs text-red-200 flex items-start gap-2 animate-in fade-in">
                      <span className="text-red-400 font-bold shrink-0 mt-0.5">⚠️</span>
                      <div className="flex-1">
                        <p className="font-semibold text-red-300">Atenção</p>
                        <p className="mt-0.5">{formError || apiError}</p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Ações */}
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSubmit}
                    className="flex items-center justify-center gap-2 w-full h-12 px-4 rounded-xl bg-army-600 hover:bg-army-500 disabled:opacity-50 text-white font-semibold text-sm transition-all shadow-md shadow-army-950/40 cursor-pointer text-center active:scale-[0.98]"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {busy ? "Processando..." : "Pagar aqui"}
                  </button>
                  <p className="text-[11px] text-zinc-400 text-center">
                    Pagamento seguro em todos os métodos direto pelo link oficial.
                  </p>

                  <Button
                    variant="ghost"
                    size="md"
                    className="w-full text-zinc-400 hover:text-white"
                    onClick={onClose}
                  >
                    Cancelar · Voltar aos planos
                  </Button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ClientPortal>
  );
}

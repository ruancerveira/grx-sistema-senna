"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, ExternalLink, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClientPortal } from "@/components/ui/portal";
import { formatBRL } from "@/lib/utils";
import { getMercadoPagoLink } from "@/lib/mercadopago/plan-links";
import type { Plan } from "@/lib/types";

interface PlanConfirmModalProps {
  readonly isOpen: boolean;
  readonly plan: Plan | null;
  readonly defaultMethod?: "card" | "pix";
  readonly clientName?: string;
  readonly clientPhone?: string;
  readonly clientEmail?: string;
  readonly apiError?: string | null;
  readonly onConfirmPix: (formData: { name: string; cpf: string; email: string; customAmount?: number; customCuts?: number; customBeards?: number; customEyebrows?: number; }) => Promise<void> | void;
  readonly onConfirmCard?: (formData: { name: string; cpf: string; email: string; customAmount?: number; customCuts?: number; customBeards?: number; customEyebrows?: number; }) => Promise<void> | void;
  readonly onClose: () => void;
  readonly busy?: boolean;
}

export function PlanConfirmModal({
  isOpen,
  plan,
  defaultMethod = "card",
  clientName = "",
  clientPhone = "",
  clientEmail = "",
  apiError = null,
  onConfirmPix,
  onConfirmCard,
  onClose,
  busy = false,
}: PlanConfirmModalProps): ReactNode {
  const [method, setMethod] = useState<"card" | "pix">(defaultMethod);
  const [pixName, setPixName] = useState<string>(clientName);
  const [pixCpf, setPixCpf] = useState<string>("");
  const [pixEmail, setPixEmail] = useState<string>(clientEmail);
  const [customAmount, setCustomAmount] = useState<string>("");
  const [customCuts, setCustomCuts] = useState<string>("");
  const [customBeards, setCustomBeards] = useState<string>("");
  const [customEyebrows, setCustomEyebrows] = useState<string>("");
  const [pixError, setPixError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setMethod(defaultMethod);
      setPixError(null);
      setCopiedLink(false);
      if (clientName) setPixName(clientName);
      if (clientEmail) setPixEmail(clientEmail);
    }
  }, [isOpen, defaultMethod, clientName, clientEmail]);

  // Fechar com Escape
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);

  if (!isOpen || !plan) return null;

  const mpLink = getMercadoPagoLink(plan);
  const isCard = method === "card";
  const hasCardLink = isCard && mpLink !== null;
  const isCustom = plan.customPrice === true;

  async function handleCopyCardLink(): Promise<void> {
    if (!mpLink) return;
    try {
      await navigator.clipboard.writeText(mpLink);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // fallback
    }
  }

  function handleOpenCardLink(): void {
    if (!mpLink) return;
    try {
      const opened = window.open(mpLink, "_blank", "noopener,noreferrer");
      if (!opened || opened.closed || typeof opened.closed === "undefined") {
        window.location.href = mpLink;
      }
    } catch {
      window.location.href = mpLink;
    }
  }

  function handleCardConfirm(): void {
    if (hasCardLink) {
      handleOpenCardLink();
      return;
    }

    if (isCustom && onConfirmCard) {
      setPixError(null);
      if (!pixName.trim() || pixName.trim().length < 3) {
        setPixError("Informe seu nome completo para prosseguir.");
        return;
      }
      const cleanDigits = pixCpf.replace(/\D/g, "");
      if (cleanDigits.length !== 11) {
        setPixError("Informe um CPF válido com 11 dígitos.");
        return;
      }
      if (!pixEmail.trim() || !pixEmail.includes("@") || !pixEmail.includes(".")) {
        setPixError("Informe um e-mail válido.");
        return;
      }

      let amountParsed: number | undefined = undefined;
      const parsed = parseFloat(customAmount.replace(",", "."));
      if (isNaN(parsed) || parsed <= 0) {
        setPixError("Informe um valor válido a ser pago.");
        return;
      }
      amountParsed = parsed;

      onConfirmCard({
        name: pixName.trim(),
        cpf: cleanDigits,
        email: pixEmail.trim(),
        customAmount: amountParsed,
        customCuts: customCuts ? parseInt(customCuts) : undefined,
        customBeards: customBeards ? parseInt(customBeards) : undefined,
        customEyebrows: customEyebrows ? parseInt(customEyebrows) : undefined,
      });
    } else {
      onClose();
    }
  }

  function handlePixSubmit(): void {
    setPixError(null);
    if (!pixName.trim() || pixName.trim().length < 3) {
      setPixError("Informe seu nome completo para emissão do Pix.");
      return;
    }
    const cleanDigits = pixCpf.replace(/\D/g, "");
    if (cleanDigits.length !== 11) {
      setPixError("Informe um CPF válido com 11 dígitos.");
      return;
    }
    if (!pixEmail.trim() || !pixEmail.includes("@") || !pixEmail.includes(".")) {
      setPixError("Informe um e-mail válido para envio do comprovante.");
      return;
    }
    
    let amountParsed: number | undefined = undefined;
    if (isCustom) {
      const parsed = parseFloat(customAmount.replace(",", "."));
      if (isNaN(parsed) || parsed <= 0) {
        setPixError("Informe um valor válido a ser pago.");
        return;
      }
      amountParsed = parsed;
    }

    onConfirmPix({
      name: pixName.trim(),
      cpf: cleanDigits,
      email: pixEmail.trim(),
      customAmount: amountParsed,
      customCuts: isCustom && customCuts ? parseInt(customCuts) : undefined,
      customBeards: isCustom && customBeards ? parseInt(customBeards) : undefined,
      customEyebrows: isCustom && customEyebrows ? parseInt(customEyebrows) : undefined,
    });
  }

  function formatCpf(v: string): string {
    const d = v.replace(/\D/g, "").slice(0, 11);
    if (d.length <= 3) return d;
    if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
    if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
    return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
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
                  <h2 className="text-base font-semibold text-white">Confirmar Assinatura</h2>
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

                {/* Seleção de método de pagamento (Tabs limpas) */}
                <div className="space-y-2 pt-1">
                  <p className="text-[10px] font-mono uppercase tracking-widest text-army-400">
                    Forma de Pagamento
                  </p>
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/40 p-1">
                    <button
                      type="button"
                      onClick={() => { setMethod("card"); setPixError(null); }}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                        isCard
                          ? "bg-army-600 text-white shadow-sm"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      Cartão de Crédito
                    </button>
                    <button
                      type="button"
                      onClick={() => { setMethod("pix"); setPixError(null); }}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                        !isCard
                          ? "bg-army-600 text-white shadow-sm"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      Pix Instantâneo
                    </button>
                  </div>
                </div>

                {/* Painel do Método Selecionado */}
                {isCard ? (
                  <div className="rounded-xl border border-army-700/30 bg-army-950/20 p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-zinc-300 font-medium">
                        Cobrança Recorrente Automática
                      </p>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 bg-emerald-950/60 border border-emerald-800/40 px-2 py-0.5 rounded-full">
                        <ShieldCheck className="h-3 w-3" />
                        Navegador Seguro
                      </span>
                    </div>

                    <p className="text-[11px] text-zinc-300 leading-relaxed">
                      {isCustom 
                        ? "Para planos personalizados, informe seus dados e as quantidades escolhidas. Você receberá o link seguro do Mercado Pago do gestor."
                        : "Por normas de segurança antifraude e validação 3D Secure dos bancos (Itaú, Nubank, Bradesco), o checkout do cartão é aberto com segurança no navegador padrão do seu celular (Chrome ou Safari)."}
                    </p>

                    {hasCardLink && !isCustom && (
                      <div className="flex items-center gap-2 pt-1 border-t border-white/5">
                        <button
                          type="button"
                          onClick={() => void handleCopyCardLink()}
                          className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition-colors py-1 px-2 rounded-lg hover:bg-white/5"
                        >
                          {copiedLink ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              <span className="text-emerald-400 font-medium">Link do cartão copiado!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copiar link se preferir colar no Chrome ou Safari</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {!hasCardLink && !isCustom && (
                      <p className="text-[11px] text-amber-300 pt-1">
                        Link de cartão em configuração para este plano. Utilize Pix ou consulte a recepção.
                      </p>
                    )}
                    {isCustom && (
                      <div className="space-y-2 mt-2">
                        <input
                          type="text"
                          placeholder="Nome completo"
                          value={pixName}
                          onChange={(e) => setPixName(e.target.value)}
                          className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder="CPF (000.000.000-00)"
                            maxLength={14}
                            value={pixCpf}
                            onChange={(e) => setPixCpf(formatCpf(e.target.value))}
                            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                          />
                          <input
                            type="email"
                            placeholder="E-mail"
                            value={pixEmail}
                            onChange={(e) => setPixEmail(e.target.value)}
                            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                          />
                        </div>
                        <div className="space-y-2 pt-1 border-t border-white/5">
                          <p className="text-xs text-zinc-400">Personalize o plano (Opcional):</p>
                          <input
                            type="number"
                            step="0.01"
                            placeholder="Valor a pagar (R$)"
                            value={customAmount}
                            onChange={(e) => setCustomAmount(e.target.value)}
                            className="w-full rounded-lg border border-army-500/50 bg-black/50 px-3 py-1.5 text-xs text-army-300 placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                          />
                          <div className="grid grid-cols-3 gap-2">
                            <input
                              type="number"
                              min="0"
                              placeholder="Qtd Cortes"
                              value={customCuts}
                              onChange={(e) => setCustomCuts(e.target.value)}
                              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                            />
                            <input
                              type="number"
                              min="0"
                              placeholder="Qtd Barbas"
                              value={customBeards}
                              onChange={(e) => setCustomBeards(e.target.value)}
                              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                            />
                            <input
                              type="number"
                              min="0"
                              placeholder="Qtd Sobranc."
                              value={customEyebrows}
                              onChange={(e) => setCustomEyebrows(e.target.value)}
                              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                            />
                          </div>
                        </div>
                        {(pixError || apiError) && (
                          <div className="rounded-xl border border-red-500/40 bg-red-950/60 p-2 text-xs text-red-200 flex items-start gap-1.5 animate-in fade-in">
                            <span className="text-red-400 font-bold shrink-0">⚠️</span>
                            <span>{pixError || apiError}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-army-700/30 bg-army-950/20 p-3.5 space-y-2.5">
                    <p className="text-xs text-zinc-300 font-medium">
                      Emissão do QR Code Pix
                    </p>
                    <div className="space-y-2">
                      <input
                        type="text"
                        placeholder="Nome completo"
                        value={pixName}
                        onChange={(e) => setPixName(e.target.value)}
                        className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="CPF (000.000.000-00)"
                          maxLength={14}
                          value={pixCpf}
                          onChange={(e) => setPixCpf(formatCpf(e.target.value))}
                          className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                        />
                        <input
                          type="email"
                          placeholder="E-mail"
                          value={pixEmail}
                          onChange={(e) => setPixEmail(e.target.value)}
                          className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                        />
                      </div>
                      {isCustom && (
                        <div className="space-y-2 pt-1 border-t border-white/5">
                          <p className="text-xs text-zinc-400">Personalize o plano (Opcional):</p>
                          <input
                            type="number"
                            step="0.01"
                            placeholder="Valor a pagar (R$)"
                            value={customAmount}
                            onChange={(e) => setCustomAmount(e.target.value)}
                            className="w-full rounded-lg border border-army-500/50 bg-black/50 px-3 py-1.5 text-xs text-army-300 placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                          />
                          <div className="grid grid-cols-3 gap-2">
                            <input
                              type="number"
                              min="0"
                              placeholder="Qtd Cortes"
                              value={customCuts}
                              onChange={(e) => setCustomCuts(e.target.value)}
                              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                            />
                            <input
                              type="number"
                              min="0"
                              placeholder="Qtd Barbas"
                              value={customBeards}
                              onChange={(e) => setCustomBeards(e.target.value)}
                              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                            />
                            <input
                              type="number"
                              min="0"
                              placeholder="Qtd Sobranc."
                              value={customEyebrows}
                              onChange={(e) => setCustomEyebrows(e.target.value)}
                              className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-army-400 focus:outline-none"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                    {/* Alerta de Erro Visual Unificado */}
                    {(pixError || apiError) && (
                      <div className="rounded-xl border border-red-500/40 bg-red-950/60 p-2.5 text-xs text-red-200 flex items-start gap-2 animate-in fade-in">
                        <span className="text-red-400 font-bold shrink-0 mt-0.5">⚠️</span>
                        <div className="flex-1">
                          <p className="font-semibold text-red-300">Atenção</p>
                          <p className="mt-0.5">{pixError || apiError}</p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Ações */}
                <div className="space-y-2 pt-2">
                  {isCard ? (
                    hasCardLink ? (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={handleOpenCardLink}
                          className="flex items-center justify-center gap-2 w-full h-11 px-4 rounded-xl bg-army-600 hover:bg-army-500 text-white font-medium text-sm transition-colors shadow-md shadow-army-950/40 cursor-pointer text-center active:scale-[0.98]"
                        >
                          <ExternalLink className="h-4 w-4" />
                          Pagar no Mercado Pago (Navegador Seguro)
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyCardLink()}
                          className="flex items-center justify-center gap-2 w-full h-9 px-3 rounded-lg border border-white/10 bg-white/[0.04] text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                        >
                          {copiedLink ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              <span className="text-emerald-400 font-medium">Link do cartão copiado com sucesso!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5 text-zinc-400" />
                              <span>Copiar link se preferir abrir no navegador</span>
                            </>
                          )}
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <Button
                          variant="primary"
                          size="lg"
                          className="w-full"
                          disabled={!isCustom}
                          onClick={handleCardConfirm}
                        >
                          Confirmar e ir para o Pagamento
                        </Button>
                        {!isCustom && (
                          <p className="text-[11px] text-amber-300/90 text-center px-1">
                            Link do cartão em sincronização. Escolha a aba <strong>Pix</strong> acima para ativação instantânea ou contate a barbearia.
                          </p>
                        )}
                      </div>
                    )
                  ) : (
                    <Button
                      variant="primary"
                      size="lg"
                      className="w-full"
                      disabled={busy}
                      onClick={handlePixSubmit}
                    >
                      {busy ? "Gerando Pix..." : "Confirmar e Gerar QR Code Pix"}
                    </Button>
                  )}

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

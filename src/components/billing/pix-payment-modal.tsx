"use client";

import { useEffect, useState, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, CheckCircle2, Copy, QrCode, X, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClientPortal } from "@/components/ui/portal";
import { checkPaymentStatus } from "@/lib/mercadopago/client";
import type { PixPaymentResponse } from "@/lib/validation";
import { formatBRL } from "@/lib/utils";

interface PixPaymentModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly pixData: PixPaymentResponse | null;
  readonly planName: string;
  readonly onPaymentSuccess?: () => void;
}

export function PixPaymentModal({
  isOpen,
  onClose,
  pixData,
  planName,
  onPaymentSuccess,
}: PixPaymentModalProps): ReactNode {
  const [copied, setCopied] = useState<boolean>(false);
  const [isApproved, setIsApproved] = useState<boolean>(false);
  const [pollingError, setPollingError] = useState<string | null>(null);

  const isDirectPix = pixData?.paymentId?.startsWith("direct_pix_") ?? false;

  // Efeito de polling contínuo para verificar a compensação do Pix (Mercado Pago apenas)
  useEffect(() => {
    if (!isOpen || !pixData?.paymentId || isApproved || isDirectPix) return;

    let isMounted = true;
    const interval = setInterval(async () => {
      const result = await checkPaymentStatus(pixData.paymentId);
      if (!isMounted) return;

      if (result.ok) {
        if (result.data.approved) {
          setIsApproved(true);
          clearInterval(interval);
          if (onPaymentSuccess) {
            onPaymentSuccess();
          }
        }
      } else {
        setPollingError(result.error);
      }
    }, 2500);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [isOpen, pixData?.paymentId, isApproved, isDirectPix, onPaymentSuccess]);

  async function handleCopy(): Promise<void> {
    if (!pixData?.qrCode) return;
    try {
      await navigator.clipboard.writeText(pixData.qrCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      const input = document.createElement("textarea");
      input.value = pixData.qrCode;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    }
  }

  if (!isOpen || !pixData) return null;

  return (
    <ClientPortal>
      <AnimatePresence>
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          {/* Backdrop escurecido opaco */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/90 backdrop-blur-md"
          aria-hidden="true"
        />

        {/* Modal Card 100% Opaco */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ type: "spring", stiffness: 300, damping: 25 }}
          className="relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-army-600/30 bg-[#0a0d0b] p-6 shadow-[0_25px_80px_rgba(0,0,0,0.95),0_0_0_1px_rgba(255,255,255,0.06)]"
        >
          {/* Botão Fechar */}
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 rounded-full p-2 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Fechar modal"
          >
            <X className="h-5 w-5" />
          </button>

          {!isApproved ? (
            <div className="space-y-5 text-center">
              {/* Header */}
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-army-500/40 bg-army-950/70 px-3 py-1 text-xs font-semibold text-army-300">
                  <Zap className="h-3.5 w-3.5 fill-army-400 text-army-400" />
                  Pix Transparente · Studio Senna
                </div>
                <h3 className="mt-3 text-lg font-bold text-white">
                  Pague com Pix Instantâneo
                </h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  {planName} ·{" "}
                  <span className="font-semibold text-army-300">
                    {formatBRL(pixData.amount)}
                  </span>
                </p>
              </div>

              {/* Box de Informações do Favorecido quando for Pix Direto */}
              {pixData.receiverInfo && (
                <div className="rounded-2xl border border-army-500/30 bg-army-950/50 p-3.5 text-xs text-left space-y-1.5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-army-300">Favorecido (Conta Will Senna):</span>
                    <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-army-900/80 text-army-300 border border-army-600/40">
                      {pixData.receiverInfo.bank ?? "Mercado Pago"}
                    </span>
                  </div>
                  <p className="text-white font-medium text-sm">{pixData.receiverInfo.name}</p>
                  <p className="text-zinc-400 text-xs">
                    Chave Pix: <strong className="text-zinc-200 select-all font-mono">{pixData.receiverInfo.key}</strong>
                  </p>
                </div>
              )}

              {/* QR Code Container */}
              <div className="relative mx-auto flex w-fit flex-col items-center justify-center rounded-2xl border border-army-500/20 bg-white p-4 shadow-inner">
                {pixData.qrCodeBase64 ? (
                  <img
                    src={`data:image/png;base64,${pixData.qrCodeBase64}`}
                    alt="QR Code Pix"
                    className="h-48 w-48 object-contain"
                  />
                ) : (
                  <div className="flex h-48 w-48 items-center justify-center text-zinc-400">
                    <QrCode className="h-12 w-12" />
                  </div>
                )}
              </div>

              {/* Status de Polling ou Botão de Conclusão Direta */}
              {isDirectPix ? (
                <div className="pt-2">
                  <Button
                    type="button"
                    size="lg"
                    onClick={() => {
                      setIsApproved(true);
                      onPaymentSuccess?.();
                    }}
                    className="w-full bg-army-600 hover:bg-army-500 text-white font-semibold py-3 rounded-xl shadow-lg shadow-army-950/60 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <Check className="mr-2 h-4 w-4" />
                    Concluir · Já Realizei o Pix
                  </Button>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-army-500/20 bg-army-950/40 py-2.5 px-3 text-xs text-zinc-300">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-army-400 opacity-75" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-army-500" />
                  </span>
                  <span>Aguardando confirmação bancária em tempo real...</span>
                </div>
              )}

              {/* Botão Pix Copia e Cola */}
              <div className="space-y-2 text-left">
                <label className="text-[11px] font-medium text-zinc-400">
                  Ou copie o código para o app do seu banco:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={pixData.qrCode}
                    className="w-full truncate rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-zinc-300 outline-none select-all focus:border-army-500"
                  />
                  <Button
                    type="button"
                    onClick={() => void handleCopy()}
                    className={`shrink-0 transition-all ${
                      copied
                        ? "border-army-500 bg-army-600 text-white hover:bg-army-500"
                        : "border-army-600/60 bg-army-700 hover:bg-army-600 text-white"
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check className="mr-1.5 h-3.5 w-3.5" />
                        Copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="mr-1.5 h-3.5 w-3.5" />
                        Copiar
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {pollingError && (
                <p className="text-[11px] text-amber-400">{pollingError}</p>
              )}
            </div>
          ) : (
            /* Estado de Sucesso Absoluto */
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="py-6 text-center"
            >
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-army-500/40 bg-army-950/70 text-army-300 shadow-lg shadow-army-950/60">
                <CheckCircle2 className="h-10 w-10" />
              </div>
              <h3 className="mt-4 text-xl font-bold text-white">
                Pagamento Aprovado!
              </h3>
              <p className="mt-1 text-sm text-zinc-300">
                Sua mensalidade do plano <strong className="text-army-300">{planName}</strong> foi confirmada pelo Mercado Pago.
              </p>
              <p className="mt-2 text-xs text-zinc-500">
                Seus cortes e benefícios já estão ativos no sistema.
              </p>
              <div className="mt-6">
                <Button
                  type="button"
                  onClick={onClose}
                  className="w-full bg-army-600 hover:bg-army-500 text-white font-semibold py-2.5 rounded-xl shadow-lg shadow-army-950/60"
                >
                  Continuar no Sistema
                </Button>
              </div>
            </motion.div>
          )}
        </motion.div>
      </div>
      </AnimatePresence>
    </ClientPortal>
  );
}

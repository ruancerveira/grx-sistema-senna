"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, X, ShieldAlert, Sparkles, Loader2, TrendingUp, AlertCircle } from "lucide-react";
import type { ActionCard, UrgencyLevel } from "@/lib/axon/types";
import { cn } from "@/lib/utils";

interface AxonActionCardProps {
  readonly id: string;
  readonly card: ActionCard;
  readonly urgency?: UrgencyLevel;
  readonly message?: string;
  readonly onDecided?: (id: string, decision: "approved" | "rejected") => void;
  readonly compact?: boolean;
}

export function AxonActionCard({
  id,
  card,
  urgency = "medium",
  message,
  onDecided,
  compact = false,
}: AxonActionCardProps) {
  const [loading, setLoading] = useState<"approved" | "rejected" | null>(null);
  const [feedback, setFeedback] = useState<{ status: "approved" | "rejected"; msg: string } | null>(
    null,
  );

  async function handleDecision(decision: "approved" | "rejected") {
    setLoading(decision);
    try {
      const res = await fetch(`/api/copilot/insights/${encodeURIComponent(id)}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao processar decisão.");
      }

      setFeedback({
        status: decision,
        msg: decision === "approved" ? "Ação aprovada e executada!" : "Decisão recusada.",
      });

      if (onDecided) {
        setTimeout(() => onDecided(id, decision), 1200);
      }
    } catch (err: any) {
      alert(err.message || "Falha de comunicação.");
    } finally {
      setLoading(null);
    }
  }

  const urgencyStyles = {
    high: "border-rose-500/40 bg-rose-950/20 text-rose-400",
    medium: "border-amber-500/40 bg-amber-950/20 text-amber-400",
    low: "border-army-500/40 bg-army-950/30 text-army-300",
  };

  const urgencyBadge = {
    high: "Alta Prioridade",
    medium: "Oportunidade Tática",
    low: "Otimização Contínua",
  };

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border border-white/10 bg-ink-900/90 p-4 shadow-xl backdrop-blur-xl transition-all duration-200 hover:border-army-500/50",
        compact ? "p-3 text-xs" : "p-4 text-sm",
      )}
    >
      {/* Faixa Tática Militar no Topo */}
      <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-army-600 via-army-500 to-army-400" />

      {/* Header do Card */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-army-500/20 text-army-400">
            <Sparkles className="h-3 w-3" />
          </span>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-army-400">
            HITL • Proposta AXON
          </span>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase",
            urgencyStyles[urgency],
          )}
        >
          {urgency === "high" && <ShieldAlert className="h-2.5 w-2.5" />}
          {urgencyBadge[urgency]}
        </span>
      </div>

      {/* Título */}
      <h4 className="font-semibold leading-tight text-white">{card.title}</h4>

      {/* Mensagem de Diagnóstico */}
      {message ? (
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">{message}</p>
      ) : null}

      {/* Benefícios e Riscos */}
      <div className="mt-3 rounded-lg border border-white/5 bg-ink-950/60 p-2.5 text-xs">
        <div className="flex items-start gap-1.5 text-zinc-400">
          <TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0 text-army-400" />
          <span className="leading-snug">{card.benefits_and_risks}</span>
        </div>
      </div>

      {/* Feedback ou Ações */}
      <AnimatePresence mode="wait">
        {feedback ? (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
              "mt-3 flex items-center gap-2 rounded-lg p-2 font-mono text-xs font-semibold",
              feedback.status === "approved"
                ? "bg-army-950/40 text-army-300 border border-army-500/30"
                : "bg-zinc-900 text-zinc-400 border border-white/10",
            )}
          >
            {feedback.status === "approved" ? (
              <Check className="h-4 w-4 text-army-400" />
            ) : (
              <AlertCircle className="h-4 w-4 text-zinc-400" />
            )}
            <span>{feedback.msg}</span>
          </motion.div>
        ) : (
          <div className="mt-3.5 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={loading !== null}
              onClick={() => handleDecision("rejected")}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-white/10 hover:text-zinc-200 active:scale-95 disabled:opacity-50"
            >
              {loading === "rejected" ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <X className="h-3.5 w-3.5" />
              )}
              Recusar
            </button>

            <button
              type="button"
              disabled={loading !== null}
              onClick={() => handleDecision("approved")}
              className="flex items-center gap-1.5 rounded-lg border border-army-500/40 bg-army-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg shadow-army-950/30 transition-all hover:bg-army-500 active:scale-95 disabled:opacity-50"
            >
              {loading === "approved" ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              Aprovar Ação
            </button>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

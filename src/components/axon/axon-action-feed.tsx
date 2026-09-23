"use client";

import { useEffect, useState } from "react";
import { Sparkles, Bot, ArrowRight, ShieldCheck } from "lucide-react";
import type { ActionCard, UrgencyLevel } from "@/lib/axon/types";
import { AxonActionCard } from "@/components/axon/axon-action-card";

interface PendingInsight {
  readonly id: string;
  readonly type: string;
  readonly urgency: UrgencyLevel;
  readonly message: string;
  readonly action_card_json: ActionCard;
  readonly created_at: number;
}

interface AxonActionFeedProps {
  readonly onOpenOracle?: () => void;
}

export function AxonActionFeed({ onOpenOracle }: AxonActionFeedProps) {
  const [insights, setInsights] = useState<PendingInsight[]>([]);
  const [loading, setLoading] = useState(true);

  async function fetchPending() {
    try {
      const res = await fetch("/api/copilot/insights/pending");
      if (res.ok) {
        const data = await res.json();
        setInsights(data.pendingInsights || []);
      }
    } catch {
      // Ignora erro de rede temporário
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchPending();
  }, []);

  function handleDecided(id: string) {
    setInsights((prev) => prev.filter((i) => i.id !== id));
  }

  if (loading) {
    return null;
  }

  if (insights.length === 0) {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-ink-900/60 p-4 shadow-lg backdrop-blur-xl">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-army-500/40 bg-army-500/10 text-army-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-white">AXON • Operação Monitorada</p>
                <span className="rounded-full border border-army-500/30 bg-army-500/10 px-2 py-0.5 font-mono text-[9px] font-semibold text-army-300">
                  ESTÁVEL
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Nenhuma ação crítica pendente de aprovação humana no momento. Todos os parâmetros sob controle.
              </p>
            </div>
          </div>

          {onOpenOracle && (
            <button
              type="button"
              onClick={onOpenOracle}
              className="flex shrink-0 items-center gap-2 rounded-xl border border-army-500/40 bg-army-500/10 px-3.5 py-2 text-xs font-semibold text-army-300 transition-all hover:bg-army-500/20 active:scale-95"
            >
              <Bot className="h-4 w-4 text-army-400" />
              <span>Consultar Oráculo</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-400">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-white">
            Decisões Pendentes ({insights.length}) • HITL
          </h3>
        </div>
        {onOpenOracle && (
          <button
            type="button"
            onClick={onOpenOracle}
            className="text-xs text-army-400 hover:text-army-300 font-medium transition-colors"
          >
            Abrir Oráculo →
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {insights.map((item) => (
          <AxonActionCard
            key={item.id}
            id={item.id}
            card={item.action_card_json}
            urgency={item.urgency}
            message={item.message}
            onDecided={handleDecided}
          />
        ))}
      </div>
    </div>
  );
}

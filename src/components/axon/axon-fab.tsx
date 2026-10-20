"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

interface AxonFabProps {
  readonly onOpen: () => void;
  readonly isOpen: boolean;
  readonly pendingCount?: number;
}

export function AxonFab({ onOpen, isOpen, pendingCount = 0 }: AxonFabProps) {
  const [internalPending, setInternalPending] = useState(pendingCount);

  useEffect(() => {
    let mounted = true;

    async function fetchPending() {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      try {
        const res = await fetch("/api/copilot/insights/pending");
        if (res.ok) {
          const data = await res.json();
          if (mounted && data.pendingInsights) {
            setInternalPending(data.pendingInsights.length);
          }
        }
      } catch {
        // Silencioso em caso de rede momentânea
      }
    }

    void fetchPending();
    const interval = setInterval(fetchPending, 30000);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void fetchPending();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      mounted = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const totalBadge = pendingCount > 0 ? pendingCount : internalPending;

  return (
    <div className="fixed bottom-5 right-5 z-40">
      <motion.button
        type="button"
        onClick={onOpen}
        aria-label="Abrir AXON Copilot"
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        className={cn(
          "group relative flex h-13 w-13 items-center justify-center rounded-2xl",
          "border border-amber-500/40 bg-[#0a0d0b]/90 text-white shadow-2xl backdrop-blur-xl",
          "shadow-black/80 transition-all duration-300",
          isOpen
            ? "ring-2 ring-amber-400/80 border-amber-400 bg-[#0d120e]"
            : "hover:border-amber-400/70 hover:shadow-[0_0_24px_rgba(212,175,55,0.3)]",
        )}
      >
        {/* Anel de Pulso Dourado / Militar */}
        <span className="absolute -inset-0.5 rounded-2xl bg-gradient-to-r from-amber-500/50 via-army-500/40 to-army-400/40 opacity-40 blur-sm group-hover:opacity-85 transition-opacity animate-pulse" />

        {/* Logo Sagrada Axon — Apenas a logo limpa e transparente */}
        <div className="relative flex items-center justify-center">
          <img
            src="/assets/axon-brand-emblem.png?v=20260908_clean"
            alt="AXON"
            className="h-8 w-8 object-contain drop-shadow-[0_0_12px_rgba(212,175,55,0.7)] group-hover:scale-110 transition-transform duration-300 select-none pointer-events-none"
          />
        </div>

        {/* Badge Numérica de HITL Pendente */}
        <AnimatePresence>
          {totalBadge > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[10px] font-bold text-white shadow-lg shadow-rose-900/50"
            >
              {totalBadge}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>
    </div>
  );
}

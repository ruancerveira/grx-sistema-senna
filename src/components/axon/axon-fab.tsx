"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface AxonFabProps {
  readonly onOpen: () => void;
  readonly isOpen: boolean;
  readonly pendingCount?: number;
}

export function AxonFab({ onOpen, isOpen }: AxonFabProps) {
  return (
    <div className="fixed bottom-5 right-5 z-40">
      <motion.button
        type="button"
        onClick={onOpen}
        aria-label="Abrir AXON Copilot"
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        className={cn(
          "group relative flex h-14 w-14 items-center justify-center rounded-2xl",
          "border border-emerald-500/40 bg-[#131715]/95 text-white shadow-2xl backdrop-blur-xl",
          "shadow-black/80 transition-all duration-300",
          isOpen
            ? "ring-2 ring-emerald-400/90 border-emerald-400 bg-[#17211b]"
            : "hover:border-emerald-400/80 hover:shadow-[0_0_24px_rgba(16,185,129,0.35)]",
        )}
      >
        {/* Aura de Pulso Esmeralda & Dourada da AXON AI */}
        <span className="absolute -inset-0.5 rounded-2xl bg-gradient-to-r from-emerald-500/40 via-amber-400/30 to-emerald-600/40 opacity-35 blur-sm group-hover:opacity-80 transition-opacity duration-300 animate-pulse" />

        {/* Novo Emblema Sagrado AXON AI (Nó Hexagonal Esmeralda & Ouro) */}
        <div className="relative flex items-center justify-center">
          <img
            src="/assets/axon-brand-emblem.png?v=20261111"
            alt="AXON IA"
            className="h-9 w-9 object-contain drop-shadow-[0_0_10px_rgba(16,185,129,0.5)] group-hover:scale-105 transition-transform duration-300 select-none pointer-events-none"
          />
        </div>
      </motion.button>
    </div>
  );
}

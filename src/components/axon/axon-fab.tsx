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
    <div className="fixed bottom-6 right-6 z-40">
      <motion.button
        type="button"
        onClick={onOpen}
        aria-label="Abrir AXON Copilot"
        whileHover={{ scale: 1.12, y: -4, rotate: 2 }}
        whileTap={{ scale: 0.92 }}
        className={cn(
          "group relative flex items-center justify-center p-0 m-0 border-0 bg-transparent outline-none cursor-pointer focus:outline-none select-none",
          isOpen ? "brightness-125" : ""
        )}
      >
        {/* Glow etéreo 3D sutil sob o emblema flutuante */}
        <span
          className="absolute inset-1 -z-10 rounded-full bg-gradient-to-tr from-emerald-500/30 via-amber-400/20 to-emerald-400/30 blur-xl opacity-70 group-hover:opacity-100 group-hover:scale-130 transition-all duration-500 pointer-events-none"
          aria-hidden="true"
        />

        {/* Logo 3D Oficial AXON — 100% Flutuante sem bordas, sem caixas e sem fundos */}
        <img
          src="/assets/axon-brand-emblem.png?v=20261111_pure3d"
          alt="AXON AI"
          className="relative h-16 w-16 md:h-18 md:w-18 object-contain drop-shadow-[0_14px_28px_rgba(0,0,0,0.85)] drop-shadow-[0_0_18px_rgba(16,185,129,0.55)] group-hover:drop-shadow-[0_0_28px_rgba(16,185,129,0.9)] transition-all duration-300 pointer-events-none"
        />
      </motion.button>
    </div>
  );
}

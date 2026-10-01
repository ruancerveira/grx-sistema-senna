"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { Check, User } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { Barber } from "@/lib/types";
import { cn } from "@/lib/utils";

interface BarberPickerProps {
  barbers: Barber[];
  selectedId: string | null;
  onSelect: (barberId: string) => void;
}

export function BarberPicker({
  barbers,
  selectedId,
  onSelect,
}: BarberPickerProps): ReactNode {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{ visible: { transition: { staggerChildren: 0.05 } } }}
      className="grid grid-cols-2 gap-2"
    >
      {barbers.map((barber) => {
        const selected = selectedId === barber.id;
        return (
          <motion.div
            key={barber.id}
            variants={{ hidden: { opacity: 0, y: 6 }, visible: { opacity: 1, y: 0 } }}
          >
            <Card interactive>
              <button
                type="button"
                onClick={() => onSelect(barber.id)}
                aria-pressed={selected}
                className={cn(
                  "relative z-10 flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left",
                  "transition-all duration-150 active:scale-[0.99]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400",
                  selected ? "ring-1 ring-army-500/80" : "",
                )}
              >
                {selected ? (
                  <motion.span
                    layoutId="booking-barber-active"
                    className="absolute inset-0 rounded-2xl bg-army-800/25"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                ) : null}
                <span
                  className={cn(
                    "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors",
                    selected
                      ? "bg-army-800 text-army-200 border border-army-600/40"
                      : "bg-army-900/60 text-army-400 border border-army-800/30",
                  )}
                >
                  <User className="h-4 w-4" />
                </span>
                <span className="relative min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-white">
                    {barber.name}
                  </span>
                  <span className="block truncate text-[10px] text-zinc-500 font-mono">
                    Barbeiro
                  </span>
                </span>
                {selected && (
                  <span className="relative flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-army-500/20 text-army-300">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                )}
              </button>
            </Card>
          </motion.div>
        );
      })}
    </motion.div>
  );
}

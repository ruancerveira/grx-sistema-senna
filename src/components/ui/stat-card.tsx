"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useValuesVisibility, CurrencyDisplay } from "@/components/ui/values-visibility";

interface StatCardProps {
  label: string;
  value: string;
  icon: LucideIcon;
  hint?: string;
  tone?: "default" | "positive" | "negative";
  className?: string;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  tone = "default",
  className,
}: StatCardProps): ReactNode {
  const { visible } = useValuesVisibility();
  
  // Mascarar o hint se contiver "R$" e não estiver visível
  const maskedHint = !visible && hint && hint.includes("R$") 
    ? hint.replace(/R\$\s?[\d.,-]+/g, "R$ ••••")
    : hint;

  const isCurrency = value.includes("R$");

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 14 },
        visible: { opacity: 1, y: 0 },
      }}
      transition={{ type: "spring", stiffness: 320, damping: 28 }}
      className={className}
    >
      <Card interactive className="h-full p-3.5 sm:p-5">
        <div className="flex items-start justify-between gap-2 sm:gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-zinc-500 truncate">
              {label}
            </p>
            <p
              className={cn(
                "mt-1 sm:mt-2 text-base sm:text-2xl font-semibold tracking-tight truncate",
                tone === "positive" && "text-army-300",
                tone === "negative" && "text-red-400",
                tone === "default" && "text-white",
              )}
            >
              {isCurrency ? <CurrencyDisplay value={value} /> : value}
            </p>
            {maskedHint ? (
              <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-xs text-zinc-500 line-clamp-2 leading-snug">
                {maskedHint}
              </p>
            ) : null}
          </div>
          <div className="rounded-lg sm:rounded-xl border border-army-800/50 bg-army-950/60 p-1.5 sm:p-2.5 text-army-400 shrink-0">
            <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

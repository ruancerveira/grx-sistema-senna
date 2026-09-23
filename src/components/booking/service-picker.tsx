"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { Clock3, Scissors } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { Plan, Service } from "@/lib/types";
import { isServiceCoveredByPlan, type CustomPlanDetails } from "@/lib/plans";
import { cn, formatBRL } from "@/lib/utils";

interface ServicePickerProps {
  services: Service[];
  selectedId: string | null;
  onSelect: (serviceId: string) => void;
  hasActivePlan?: boolean;
  clientPlan?: Plan | null;
  customDetails?: CustomPlanDetails | null;
}

export function ServicePicker({
  services,
  selectedId,
  onSelect,
  hasActivePlan = false,
  clientPlan = null,
  customDetails = null,
}: ServicePickerProps): ReactNode {
  return (
    <motion.ul
      initial="hidden"
      animate="visible"
      variants={{ visible: { transition: { staggerChildren: 0.05 } } }}
      className="grid grid-cols-1 gap-2"
    >
      {services.map((service) => {
        const isCovered = clientPlan
          ? isServiceCoveredByPlan(service.id, clientPlan, customDetails)
          : false;

        return (
          <motion.li
            key={service.id}
            variants={{ hidden: { opacity: 0, y: 8 }, visible: { opacity: 1, y: 0 } }}
          >
            <ServiceRow
              service={service}
              selected={selectedId === service.id}
              onSelect={() => onSelect(service.id)}
              isCovered={isCovered}
            />
          </motion.li>
        );
      })}
    </motion.ul>
  );
}

function ServiceRow({
  service,
  selected,
  onSelect,
  isCovered,
}: {
  service: Service;
  selected: boolean;
  onSelect: () => void;
  isCovered: boolean;
}): ReactNode {
  return (
    <Card interactive>
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className={cn(
          "relative z-10 flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left",
          "transition-all duration-150 active:scale-[0.99]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400",
          selected ? "ring-1 ring-army-500/80" : "",
        )}
      >
        {selected ? (
          <motion.span
            layoutId="booking-service-active"
            className="absolute inset-0 rounded-2xl bg-army-800/25"
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
          />
        ) : null}
        <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-army-900/80 text-army-300">
          <Scissors className="h-4 w-4" />
        </span>
        <span className="relative min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-white">{service.name}</span>
          <span className="mt-0.5 flex items-center gap-1 text-xs text-zinc-500">
            <Clock3 className="h-3.5 w-3.5" />
            {service.durationMin} min
          </span>
        </span>
        <div className="relative shrink-0 text-right">
          {isCovered ? (
            <div className="flex flex-col items-end">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-zinc-500 line-through font-mono">
                  {formatBRL(service.price)}
                </span>
                <span className="text-sm font-bold text-army-300 font-mono">
                  R$ 0,00
                </span>
              </div>
              <span className="inline-flex items-center gap-0.5 rounded-full border border-army-600/40 bg-army-950/60 px-1.5 py-0.5 text-[9px] font-mono font-semibold tracking-wide text-army-300">
                Incluso no Plano
              </span>
            </div>
          ) : (
            <span className="text-sm font-bold text-army-300 font-mono">
              {formatBRL(service.price)}
            </span>
          )}
        </div>
      </button>
    </Card>
  );
}

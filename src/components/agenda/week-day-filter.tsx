"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { WeekDay } from "@/lib/agenda";
import { cn } from "@/lib/utils";

export interface WeekDayChip extends WeekDay {
  appointmentCount: number;
}

interface WeekDayFilterProps {
  days: WeekDayChip[];
  selectedIso: string;
  rangeLabel: string;
  isCurrentWeek: boolean;
  onSelect: (iso: string) => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onCurrentWeek: () => void;
}

export function WeekDayFilter({
  days,
  selectedIso,
  rangeLabel,
  isCurrentWeek,
  onSelect,
  onPrevWeek,
  onNextWeek,
  onCurrentWeek,
}: WeekDayFilterProps): ReactNode {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={onPrevWeek}
            aria-label="Semana anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <p className="min-w-[8.5rem] text-center text-sm font-medium text-zinc-200">
            {rangeLabel}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={onNextWeek}
            aria-label="Próxima semana"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <Button
          variant={isCurrentWeek ? "ghost" : "outline"}
          size="sm"
          onClick={onCurrentWeek}
          disabled={isCurrentWeek}
        >
          Esta semana
        </Button>
      </div>

      <div
        role="tablist"
        aria-label="Dias da semana"
        className="grid min-w-0 grid-cols-7 gap-1 sm:gap-2"
      >
        {days.map((day) => {
          const selected = day.iso === selectedIso;
          return (
            <motion.button
              key={day.iso}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-label={`Dia ${day.dayNumber} ${day.weekdayLong}`}
              onClick={() => onSelect(day.iso)}
              whileTap={{ scale: 0.97 }}
              className={cn(
                "relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border px-0.5 py-1.5 sm:rounded-2xl sm:px-1 sm:py-2.5",
                "transition-all duration-150 focus-visible:outline-none focus-visible:ring-2",
                "focus-visible:ring-army-400 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950",
                selected
                  ? "border-army-500/80 bg-army-800/50 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                  : "border-white/10 bg-white/[0.03] text-zinc-400 hover:border-white/20 hover:bg-white/[0.05] hover:text-zinc-200",
              )}
            >
              {selected ? (
                <motion.span
                  layoutId="agenda-day-active"
                  className="absolute inset-0 rounded-xl bg-army-700/20 sm:rounded-2xl"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                />
              ) : null}
              <span className="relative hidden text-[10px] font-medium uppercase tracking-wider text-zinc-500 sm:block">
                dia
              </span>
              <span className="relative text-sm sm:text-xl font-semibold leading-tight">
                {day.dayNumber}
              </span>
              <span
                className={cn(
                  "relative text-[9px] sm:text-[11px] font-medium uppercase tracking-wide",
                  selected ? "text-army-300" : "text-zinc-500",
                )}
              >
                {day.weekdayShort}
              </span>
              {day.isToday ? (
                <span className="relative mt-0.5 h-1 w-1 rounded-full bg-army-400" />
              ) : (
                <span className="relative mt-0.5 h-1 w-1" />
              )}
              {day.appointmentCount > 0 ? (
                <span
                  className={cn(
                    "relative rounded-full px-1.5 text-[10px] font-medium",
                    selected ? "bg-army-900/80 text-army-200" : "bg-white/5 text-zinc-500",
                  )}
                >
                  {day.appointmentCount}
                </span>
              ) : (
                <span className="relative h-4" />
              )}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

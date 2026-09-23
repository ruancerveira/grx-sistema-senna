"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SegmentedTabItem<T extends string = string> {
  readonly id: T;
  readonly label: string;
  readonly icon?: LucideIcon;
  readonly badge?: string | number;
}

interface SegmentedTabsProps<T extends string = string> {
  readonly items: readonly SegmentedTabItem<T>[];
  readonly activeId: T;
  readonly onChange: (id: T) => void;
  readonly layoutId?: string;
  readonly className?: string;
  readonly size?: "sm" | "md";
}

export function SegmentedTabs<T extends string = string>({
  items,
  activeId,
  onChange,
  layoutId = "segmented-tab-active",
  className,
  size = "md",
}: SegmentedTabsProps<T>): ReactNode {
  return (
    <div
      role="tablist"
      className={cn(
        "relative flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1",
        "w-full sm:w-fit overflow-x-auto scrollbar-none",
        className,
      )}
    >
      {items.map((tab) => {
        const isActive = activeId === tab.id;
        const Icon = tab.icon;

        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={cn(
              "relative flex items-center justify-center gap-2 rounded-lg font-medium transition-colors select-none",
              "whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400",
              size === "sm"
                ? "px-2.5 sm:px-3 py-1.5 text-xs"
                : "px-3 sm:px-4 py-2 text-xs sm:text-sm",
              isActive ? "text-white" : "text-zinc-400 hover:text-zinc-200",
            )}
          >
            {isActive && (
              <motion.div
                layoutId={layoutId}
                className="absolute inset-0 rounded-lg bg-army-600 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_2px_8px_rgba(0,0,0,0.4)]"
                transition={{ type: "spring", stiffness: 480, damping: 38 }}
              />
            )}
            {Icon ? <Icon className={cn("relative h-4 w-4 shrink-0", isActive ? "text-white" : "text-zinc-400")} /> : null}
            <span className="relative">{tab.label}</span>
            {tab.badge !== undefined ? (
              <span
                className={cn(
                  "relative ml-0.5 rounded-full px-1.5 py-0.2 text-[10px] font-semibold font-mono",
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-white/5 text-zinc-400",
                )}
              >
                {tab.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

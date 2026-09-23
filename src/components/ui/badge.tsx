import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type BadgeTone =
  | "army"
  | "neutral"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "cortesia"
  | "desconto"
  | "method-mp"
  | "method-pix";

const TONE_CLASSES: Record<BadgeTone, string> = {
  army: "bg-army-500/15 text-army-200 border-army-500/40 shadow-[0_0_12px_-3px_rgba(118,143,69,0.25)]",
  neutral: "bg-white/[0.04] text-zinc-300 border-white/10",
  success: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30 shadow-[0_0_12px_-3px_rgba(52,211,153,0.2)]",
  warning: "bg-amber-500/10 text-amber-200 border-amber-500/25 shadow-[0_0_12px_-3px_rgba(245,158,11,0.15)]",
  danger: "bg-rose-500/10 text-rose-300 border-rose-500/30 shadow-[0_0_12px_-3px_rgba(244,63,94,0.2)]",
  info: "bg-sky-500/10 text-sky-300 border-sky-500/25 shadow-[0_0_12px_-3px_rgba(56,189,248,0.2)]",
  cortesia: "bg-amber-500/10 text-amber-200/90 border-amber-500/30 font-mono tracking-wider shadow-[0_0_10px_-2px_rgba(245,158,11,0.15)]",
  desconto: "bg-white/[0.05] text-zinc-300 border-white/15 font-mono tracking-wider",
  "method-mp": "bg-sky-500/10 text-sky-400 border-sky-500/25",
  "method-pix": "bg-purple-500/10 text-purple-300 border-purple-500/25",
};

const DOT_CLASSES: Partial<Record<BadgeTone, string>> = {
  army: "bg-army-400 shadow-[0_0_8px_rgba(148,171,98,0.9)]",
  success: "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]",
  warning: "bg-amber-400 shadow-[0_0_6px_rgba(245,158,11,0.8)]",
  danger: "bg-rose-400 shadow-[0_0_6px_rgba(244,63,94,0.8)]",
  info: "bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.8)]",
  cortesia: "bg-amber-400 shadow-[0_0_6px_rgba(245,158,11,0.8)]",
  desconto: "bg-zinc-400 shadow-[0_0_6px_rgba(161,161,170,0.6)]",
};

interface BadgeProps {
  tone?: BadgeTone;
  dot?: boolean;
  pulse?: boolean;
  children: ReactNode;
  className?: string;
}

export function Badge({
  tone = "neutral",
  dot = false,
  pulse = false,
  children,
  className,
}: BadgeProps): ReactNode {
  const dotColor = DOT_CLASSES[tone];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-sm transition-all",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {dot && dotColor ? (
        <span className="relative flex h-1.5 w-1.5 items-center justify-center">
          {pulse ? (
            <span
              className={cn(
                "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75",
                dotColor,
              )}
            />
          ) : null}
          <span className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", dotColor)} />
        </span>
      ) : null}
      {children}
    </span>
  );
}

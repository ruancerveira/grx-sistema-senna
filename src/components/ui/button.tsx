"use client";

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-army-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] hover:bg-army-500 focus-visible:ring-army-400",
  secondary:
    "bg-white/5 text-zinc-100 border border-white/10 backdrop-blur-md hover:bg-white/10 focus-visible:ring-army-400",
  ghost: "bg-transparent text-zinc-300 hover:bg-white/5 hover:text-white focus-visible:ring-army-400",
  danger:
    "bg-red-950/60 text-red-300 border border-red-900/60 hover:bg-red-900/60 hover:text-red-200 focus-visible:ring-red-500",
  outline:
    "bg-transparent text-army-300 border border-army-700/60 hover:border-army-500 hover:bg-army-900/30 focus-visible:ring-army-400",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-12 px-6 text-base gap-2",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", className, children, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex items-center justify-center rounded-lg font-medium select-none",
        "transition-all duration-150 cursor-pointer",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950",
        "active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
});

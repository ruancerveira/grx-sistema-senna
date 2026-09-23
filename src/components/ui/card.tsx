"use client";

import { useCallback, useRef, type ReactNode, type MouseEvent } from "react";
import { cn } from "@/lib/utils";

interface CardProps {
  children: ReactNode;
  className?: string;
  /** Ativa a borda que segue o ponteiro do mouse (mouse-tracking border). */
  interactive?: boolean;
}

/**
 * Card base com glassmorphism.
 * O glow fica em position:absolute para não quebrar flex/h-full dos filhos.
 */
export function Card({ children, className, interactive = false }: CardProps): ReactNode {
  const ref = useRef<HTMLDivElement | null>(null);

  const handleMouseMove = useCallback((event: MouseEvent<HTMLDivElement>) => {
    const element = ref.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    element.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    element.style.setProperty("--my", `${event.clientY - rect.top}px`);
  }, []);

  return (
    <div
      ref={ref}
      onMouseMove={interactive ? handleMouseMove : undefined}
      className={cn(
        "group relative min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-md",
        "shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]",
        className,
      )}
    >
      {interactive ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-0 rounded-2xl opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{
            background:
              "radial-gradient(280px circle at var(--mx, 50%) var(--my, 50%), rgba(148, 171, 98, 0.10), transparent 65%)",
          }}
        />
      ) : null}
      {children}
    </div>
  );
}

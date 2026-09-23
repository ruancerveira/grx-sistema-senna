import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SennaBrandProps {
  className?: string;
  showEmblem?: boolean;
  emblemGlow?: boolean;
  emblemSize?: string;
  size?: "sm" | "md" | "lg";
}

/**
 * Logotipo oficial Studio Senna GRX Barber em Ultra Alta Definição (Retina-Ready 4K).
 * Tipografia cirúrgica e proporções exatas conforme especificações da identidade visual do print oficial.
 */
export function SennaBrand({
  className,
  size = "md",
}: SennaBrandProps): ReactNode {
  return (
    <div className={cn("flex items-center select-none", className)}>
      <div className="flex flex-col items-center justify-center leading-none min-w-0 w-fit">
        <img
          src="/assets/senna-brand-logo.png"
          alt="SENNA GRX BARBER"
          className={cn(
            "w-auto object-contain brightness-105 drop-shadow-[0_2px_10px_rgba(255,255,255,0.08)] transition-all",
            size === "sm" && "h-6 sm:h-6.5",
            size === "md" && "h-8 sm:h-8.5",
            size === "lg" && "h-11 sm:h-12"
          )}
          loading="eager"
          decoding="async"
        />
      </div>
    </div>
  );
}

export function SennaWordmark({
  className,
  size = "md",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
}): ReactNode {
  return (
    <div className={cn("flex flex-col items-center justify-center leading-none select-none w-fit", className)}>
      <img
        src="/assets/senna-brand-logo.png"
        alt="SENNA GRX BARBER"
        className={cn(
          "w-auto object-contain brightness-105 drop-shadow-[0_2px_10px_rgba(255,255,255,0.08)] transition-all",
          size === "sm" && "h-6 sm:h-6.5",
          size === "md" && "h-8 sm:h-8.5",
          size === "lg" && "h-11 sm:h-12"
        )}
        loading="eager"
        decoding="async"
      />
    </div>
  );
}


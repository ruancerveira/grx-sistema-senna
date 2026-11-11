"use client";

import type { ReactNode } from "react";
import { BRAND_COMPANY, BRAND_EMAIL } from "@/lib/brand";
import { cn } from "@/lib/utils";

/**
 * Marca d'água corporativa discreta, minimalista e monocromática.
 * Sem cores chamativas, apenas um tom sutil acima do fundo escuro, exatamente como uma autêntica marca d'água.
 */
export function EnterpriseWatermark({ className }: { className?: string }): ReactNode {
  return (
    <aside
      aria-label="Identificação do software"
      className={cn(
        "pointer-events-none select-none fixed bottom-2 right-3 z-30 hidden sm:block max-w-[calc(100vw-2rem)] truncate",
        "text-[9px] sm:text-[10px] font-mono tracking-wider text-zinc-600/70",
        className
      )}
    >
      <span>created by </span>
      <span className="text-zinc-500/80">{BRAND_COMPANY.toLowerCase()}</span>
      <span className="mx-1 text-zinc-700">·</span>
      <span>{BRAND_EMAIL}</span>
    </aside>
  );
}

/**
 * Assinatura minimalista fixada na base da barra lateral (Sidebar).
 * Bem pequena, monocromática e sem cores vibrantes.
 */
export function EnterpriseSidebarFooter({
  className,
  collapsed = false,
}: {
  className?: string;
  collapsed?: boolean;
}): ReactNode {
  if (collapsed) {
    return (
      <div
        title={`${BRAND_COMPANY} · ${BRAND_EMAIL}`}
        className={cn(
          "mt-auto pt-3 border-t border-white/[0.04] text-[9px] font-mono text-zinc-600 text-center select-none cursor-default",
          className
        )}
      >
        <span className="text-zinc-500 hover:text-army-400 transition-colors">GRX</span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "mt-auto pt-3 border-t border-white/[0.04] text-[9px] font-mono text-zinc-600 select-none leading-relaxed",
        className
      )}
    >
      <p>
        created by <span className="text-zinc-500">{BRAND_COMPANY.toLowerCase()}</span>
      </p>
      <p className="text-zinc-600/75 truncate">
        {BRAND_EMAIL}
      </p>
    </div>
  );
}

/**
 * Rodapé mínimo em tom sutil (marca d'água), sem cards, badges ou botões coloridos.
 */
export function EnterprisePageFooter({ className }: { className?: string }): ReactNode {
  return (
    <footer
      className={cn(
        "mt-10 pt-4 border-t border-white/[0.03] text-center text-[9px] font-mono text-zinc-600/60 select-none tracking-wider",
        className
      )}
    >
      created by {BRAND_COMPANY.toLowerCase()} · {BRAND_EMAIL}
    </footer>
  );
}

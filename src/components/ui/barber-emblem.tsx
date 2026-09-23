import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface BarberEmblemProps {
  className?: string;
  glow?: boolean;
}

/**
 * Emblema de Alta Precisão Studio Senna.
 * Geometria exclusiva de lâminas de corte artesanais em ângulo de precisão com acabamento em aço polido e verde militar.
 * Substitui o ícone genérico de tesoura Lucide por um selo executivo de luxo.
 */
export function BarberEmblem({ className = "h-14 w-14", glow = true }: BarberEmblemProps): ReactNode {
  return (
    <div className={cn("relative flex items-center justify-center select-none", className)}>
      {/* Halo de iluminação ambiente sutil */}
      {glow ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -m-3 rounded-3xl bg-gradient-to-tr from-army-600/30 via-army-500/15 to-amber-500/10 blur-xl transition-all"
        />
      ) : null}

      {/* Cápsula chanfrada de alta tecnologia */}
      <div className="relative flex h-full w-full items-center justify-center rounded-2xl border border-white/15 bg-gradient-to-b from-ink-800/95 via-ink-900 to-ink-950 p-2.5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),0_10px_25px_-5px_rgba(0,0,0,0.8)] backdrop-blur-md">
        <svg
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-full w-full transition-transform duration-300 hover:scale-105"
        >
          <defs>
            {/* Gradiente Lâmina A (Verde Militar & Titânio) */}
            <linearGradient id="emblem-blade-a" x1="10" y1="8" x2="38" y2="40" gradientUnits="userSpaceOnUse">
              <stop stopColor="#f5f7ee" />
              <stop offset="0.3" stopColor="#b3c489" />
              <stop offset="0.75" stopColor="#5b7134" />
              <stop offset="1" stopColor="#191f0f" />
            </linearGradient>

            {/* Gradiente Lâmina B (Aço Polido) */}
            <linearGradient id="emblem-blade-b" x1="38" y1="8" x2="10" y2="40" gradientUnits="userSpaceOnUse">
              <stop stopColor="#ffffff" />
              <stop offset="0.4" stopColor="#d2dcb5" />
              <stop offset="0.8" stopColor="#47572b" />
              <stop offset="1" stopColor="#0e100f" />
            </linearGradient>

            {/* Gradiente Ouro Champagne do Pivô Central */}
            <linearGradient id="emblem-pivot" x1="21" y1="21" x2="27" y2="27" gradientUnits="userSpaceOnUse">
              <stop stopColor="#fef08a" />
              <stop offset="0.5" stopColor="#eab308" />
              <stop offset="1" stopColor="#854d0e" />
            </linearGradient>

            {/* Sombra suave interna */}
            <filter id="emblem-shadow" x="-10%" y="-10%" width="120%" height="120%">
              <feDropShadow dx="0" dy="2" stdDeviation="1.5" floodColor="#000000" floodOpacity="0.6" />
            </filter>
          </defs>

          {/* Anel Externo Hexagonal Geométrico */}
          <path
            d="M24 3L42 13.5V34.5L24 45L6 34.5V13.5L24 3Z"
            stroke="url(#emblem-blade-a)"
            strokeWidth="1.2"
            strokeOpacity="0.4"
            fill="none"
          />

          {/* Lâmina 1 (Esquerda para Direita) */}
          <g filter="url(#emblem-shadow)">
            <path
              d="M14 8C14 8 20 18 24 24C27 28.5 32 35 34 38C35.5 40.2 38.5 40 39.5 38C40.5 36 39.5 33 37 31C33.5 28 27 22.5 24 24L14 8Z"
              fill="url(#emblem-blade-a)"
            />
            {/* Fio de corte polido refletivo */}
            <path
              d="M14 8L24 24L37 31"
              stroke="#ffffff"
              strokeWidth="0.9"
              strokeLinecap="round"
              strokeOpacity="0.9"
            />
          </g>

          {/* Lâmina 2 (Direita para Esquerda) */}
          <g filter="url(#emblem-shadow)">
            <path
              d="M34 8C34 8 28 18 24 24C21 28.5 16 35 14 38C12.5 40.2 9.5 40 8.5 38C7.5 36 8.5 33 11 31C14.5 28 21 22.5 24 24L34 8Z"
              fill="url(#emblem-blade-b)"
            />
            {/* Fio de corte polido refletivo */}
            <path
              d="M34 8L24 24L11 31"
              stroke="#ffffff"
              strokeWidth="0.9"
              strokeLinecap="round"
              strokeOpacity="0.9"
            />
          </g>

          {/* Anéis de empunhadura inferiores */}
          <circle cx="37" cy="36" r="3" stroke="url(#emblem-blade-a)" strokeWidth="1.5" fill="#0e100f" />
          <circle cx="11" cy="36" r="3" stroke="url(#emblem-blade-b)" strokeWidth="1.5" fill="#0e100f" />

          {/* Pivô Central Hexagonal Dourado (Ponto de rotação de precisão) */}
          <circle cx="24" cy="24" r="3.2" fill="url(#emblem-pivot)" />
          <circle cx="24" cy="24" r="1.5" fill="#08090a" />
          <circle cx="24" cy="24" r="0.6" fill="#ffffff" />
        </svg>
      </div>
    </div>
  );
}



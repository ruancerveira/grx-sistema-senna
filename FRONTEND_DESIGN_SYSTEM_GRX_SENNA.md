# DESIGN SYSTEM & FRONT-END UI KIT — GRX SISTEMA SENNA

Este documento reúne toda a arquitetura de estilização de front-end do **GRX Sistema Senna**, pronta para você copiar, colar e customizar em qualquer site ou landing page (cores, tipografia, logo e componentes).

---

## 1. PALETA DE CORES & TOKENS DE DESIGN

O sistema visual adota a estética **Dark-Mode High-Tech Executivo** (estilo militar tático / titânio), com gradientes profundos, microbordas neon e glassmorphism.

### 1.1 Cores Primárias (Verde Militar Tático — Army)
Para trocar a cor primária da sua marca (ex.: azul corporativo, âmbar, roxo ou vermelho), basta alterar este mapa de variáveis:

```css
--color-army-50:  #f5f7ee;  /* Destaque suave / texto claro */
--color-army-100: #e8edd8;
--color-army-200: #d2dcb5;
--color-army-300: #b3c489;
--color-army-400: #94ab62;  /* Acento neon / subtítulos de destaque */
--color-army-500: #768f45;  /* Hover / intermediário */
--color-army-600: #5b7134;  /* Primária de botões e ações ativas */
--color-army-700: #47572b;  /* Bordas táticas e sombras */
--color-army-800: #3a4726;  /* Superfícies secundárias escuras */
--color-army-900: #333d24;  /* Fundos com sotaque militar */
--color-army-950: #191f0f;  /* Tom profundo militar */
```

### 1.2 Superfícies & Fundo Escuro (Preto Titânio — Ink)
Garante contraste profissional, sem o aspecto cinza genérico:

```css
--background:     #060806;  /* Background base da página */
--color-ink-950:  #08090a;  /* Fundo de modais / painéis profundos */
--color-ink-900:  #0e100f;  /* Fundo de cards elevados e inputs */
--color-ink-850:  #131614;  /* Fundo intermediário */
--color-ink-800:  #1a1e1b;  /* Superfície para elementos flutuantes */
--color-ink-700:  #272c28;  /* Divisórias e bordas mais sutis */
--foreground:     #f4f5f2;  /* Texto principal */
```

### 1.3 Cores Semafóricas & Status
```css
--color-success:  #34d399;  /* Emerald (Confirmações, Pago, Disponível) */
--color-warning:  #f59e0b;  /* Amber (Alertas, Pendente, Cortesias) */
--color-danger:   #f43f5e;  /* Rose (Cancelado, Erro, Exclusão) */
--color-info:     #38bdf8;  /* Sky (Mercado Pago, Notificações) */
--color-pix:      #a855f7;  /* Purple (Pix / Chave de Transferência) */
```

---

## 2. CONFIGURAÇÃO DE ESTILOS GLOBAIS

### 2.1 Tailwind CSS v4 (`globals.css`)
```css
@import "tailwindcss";

@theme {
  --color-army-50: #f5f7ee;
  --color-army-100: #e8edd8;
  --color-army-200: #d2dcb5;
  --color-army-300: #b3c489;
  --color-army-400: #94ab62;
  --color-army-500: #768f45;
  --color-army-600: #5b7134;
  --color-army-700: #47572b;
  --color-army-800: #3a4726;
  --color-army-900: #333d24;
  --color-army-950: #191f0f;

  --color-ink-950: #08090a;
  --color-ink-900: #0e100f;
  --color-ink-850: #131614;
  --color-ink-800: #1a1e1b;
  --color-ink-700: #272c28;

  --font-sans: var(--font-geist-sans), system-ui, sans-serif;
  --font-mono: var(--font-geist-mono), monospace;
}

:root {
  --background: #060806;
  --foreground: #f4f5f2;
}

html {
  color-scheme: dark;
  overflow-x: hidden;
  max-width: 100vw;
  -webkit-text-size-adjust: 100%;
}

body {
  background: var(--background);
  color: var(--foreground);
  font-family: var(--font-sans);
  min-height: 100dvh;
  max-width: 100vw;
  overflow-x: hidden;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

/* Scrollbar Tática */
::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--color-army-700) 60%, transparent);
  border-radius: 6px;
  border: 2px solid var(--color-ink-950);
}
::-webkit-scrollbar-thumb:hover {
  background: var(--color-army-600);
}

::selection {
  background: var(--color-army-600);
  color: #ffffff;
}

/* Borda Brilhante Animada */
@keyframes border-sweep {
  0% { background-position: 0% 50%; }
  100% { background-position: 200% 50%; }
}

.shiny-border {
  position: relative;
  background:
    linear-gradient(var(--color-ink-900), var(--color-ink-900)) padding-box,
    linear-gradient(
      110deg,
      color-mix(in srgb, var(--color-army-700) 45%, transparent),
      var(--color-army-400),
      color-mix(in srgb, var(--color-army-700) 45%, transparent)
    ) border-box;
  background-size: 100% 100%, 200% 100%;
  border: 1px solid transparent;
  animation: border-sweep 5s linear infinite;
}
```

### 2.2 Tailwind CSS v3 (`tailwind.config.js`)
```javascript
/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        army: {
          50: '#f5f7ee',
          100: '#e8edd8',
          200: '#d2dcb5',
          300: '#b3c489',
          400: '#94ab62',
          500: '#768f45',
          600: '#5b7134',
          700: '#47572b',
          800: '#3a4726',
          900: '#333d24',
          950: '#191f0f',
        },
        ink: {
          700: '#272c28',
          800: '#1a1e1b',
          850: '#131614',
          900: '#0e100f',
          950: '#08090a',
        },
      },
    },
  },
  plugins: [],
}
```

---

## 3. LOGO VETORIAL SVG & BRANDING

### 3.1 Emblema Geométrico de Alta Precisão (`BarberEmblem.tsx`)
Emblema vetorial escalável com halo de iluminação e cápsula chanfrada:

```tsx
import type { ReactNode } from "react";

interface BarberEmblemProps {
  className?: string;
  glow?: boolean;
}

export function BarberEmblem({
  className = "h-12 w-12",
  glow = true,
}: BarberEmblemProps): ReactNode {
  return (
    <div className={`relative flex items-center justify-center select-none ${className}`}>
      {glow ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -m-2 rounded-3xl bg-gradient-to-tr from-army-600/30 via-army-500/15 to-amber-500/10 blur-xl transition-all"
        />
      ) : null}

      <div className="relative flex h-full w-full items-center justify-center rounded-2xl border border-white/15 bg-gradient-to-b from-ink-800/95 via-ink-900 to-ink-950 p-2 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),0_10px_25px_-5px_rgba(0,0,0,0.8)] backdrop-blur-md">
        <svg
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-full w-full transition-transform duration-300 hover:scale-105"
        >
          <defs>
            <linearGradient id="emblem-blade-a" x1="10" y1="8" x2="38" y2="40" gradientUnits="userSpaceOnUse">
              <stop stopColor="#f5f7ee" />
              <stop offset="0.3" stopColor="#b3c489" />
              <stop offset="0.75" stopColor="#5b7134" />
              <stop offset="1" stopColor="#191f0f" />
            </linearGradient>

            <linearGradient id="emblem-blade-b" x1="38" y1="8" x2="10" y2="40" gradientUnits="userSpaceOnUse">
              <stop stopColor="#ffffff" />
              <stop offset="0.4" stopColor="#d2dcb5" />
              <stop offset="0.8" stopColor="#47572b" />
              <stop offset="1" stopColor="#0e100f" />
            </linearGradient>

            <linearGradient id="emblem-pivot" x1="21" y1="21" x2="27" y2="27" gradientUnits="userSpaceOnUse">
              <stop stopColor="#fef08a" />
              <stop offset="0.5" stopColor="#eab308" />
              <stop offset="1" stopColor="#854d0e" />
            </linearGradient>

            <filter id="emblem-shadow" x="-10%" y="-10%" width="120%" height="120%">
              <feDropShadow dx="0" dy="2" stdDeviation="1.5" floodColor="#000000" floodOpacity="0.6" />
            </filter>
          </defs>

          {/* Anel Hexagonal */}
          <path
            d="M24 3L42 13.5V34.5L24 45L6 34.5V13.5L24 3Z"
            stroke="url(#emblem-blade-a)"
            strokeWidth="1.2"
            strokeOpacity="0.4"
            fill="none"
          />

          {/* Lâmina 1 */}
          <g filter="url(#emblem-shadow)">
            <path
              d="M14 8C14 8 20 18 24 24C27 28.5 32 35 34 38C35.5 40.2 38.5 40 39.5 38C40.5 36 39.5 33 37 31C33.5 28 27 22.5 24 24L14 8Z"
              fill="url(#emblem-blade-a)"
            />
            <path d="M14 8L24 24L37 31" stroke="#ffffff" strokeWidth="0.9" strokeLinecap="round" strokeOpacity="0.9" />
          </g>

          {/* Lâmina 2 */}
          <g filter="url(#emblem-shadow)">
            <path
              d="M34 8C34 8 28 18 24 24C21 28.5 16 35 14 38C12.5 40.2 9.5 40 8.5 38C7.5 36 8.5 33 11 31C14.5 28 21 22.5 24 24L34 8Z"
              fill="url(#emblem-blade-b)"
            />
            <path d="M34 8L24 24L11 31" stroke="#ffffff" strokeWidth="0.9" strokeLinecap="round" strokeOpacity="0.9" />
          </g>

          {/* Anéis de empunhadura */}
          <circle cx="37" cy="36" r="3" stroke="url(#emblem-blade-a)" strokeWidth="1.5" fill="#0e100f" />
          <circle cx="11" cy="36" r="3" stroke="url(#emblem-blade-b)" strokeWidth="1.5" fill="#0e100f" />

          {/* Pivô Central */}
          <circle cx="24" cy="24" r="3.2" fill="url(#emblem-pivot)" />
          <circle cx="24" cy="24" r="1.5" fill="#08090a" />
          <circle cx="24" cy="24" r="0.6" fill="#ffffff" />
        </svg>
      </div>
    </div>
  );
}
```

### 3.2 Componente de Marca com Tipografia (`SennaBrand.tsx`)
```tsx
import type { ReactNode } from "react";
import { BarberEmblem } from "./BarberEmblem";

interface SennaBrandProps {
  className?: string;
  showEmblem?: boolean;
  emblemGlow?: boolean;
  emblemSize?: string;
  size?: "sm" | "md" | "lg";
  title?: string;
  subtitle?: string;
}

export function SennaBrand({
  className = "",
  showEmblem = true,
  emblemGlow = true,
  emblemSize = "h-10 w-10",
  size = "md",
  title = "SENNA",
  subtitle = "GRX BARBER",
}: SennaBrandProps): ReactNode {
  return (
    <div className={`flex items-center gap-3 select-none ${className}`}>
      {showEmblem && <BarberEmblem className={`${emblemSize} shrink-0`} glow={emblemGlow} />}

      <div className="flex flex-col items-center justify-center leading-none min-w-0 w-fit">
        <span
          className={`font-black tracking-widest text-white uppercase drop-shadow-[0_2px_8px_rgba(255,255,255,0.15)] ${
            size === "sm" ? "text-base tracking-[0.2em]" : ""
          } ${size === "md" ? "text-xl sm:text-2xl tracking-[0.22em]" : ""} ${
            size === "lg" ? "text-3xl sm:text-4xl tracking-[0.25em]" : ""
          }`}
        >
          {title}
        </span>

        <div className="mt-1 flex items-center justify-center w-full text-center">
          <span
            className={`font-extrabold uppercase font-mono text-army-400 leading-none text-center ${
              size === "sm" ? "text-[10px] tracking-[0.18em]" : ""
            } ${size === "md" ? "text-[12px] sm:text-[13px] tracking-[0.20em]" : ""} ${
              size === "lg" ? "text-[15px] sm:text-[17px] tracking-[0.22em]" : ""
            }`}
          >
            {subtitle}
          </span>
        </div>
      </div>
    </div>
  );
}
```

---

## 4. BIBLIOTECA DE COMPONENTES DE FRONT-END

### 4.1 Utilitário Auxiliar `cn()` (`utils.ts`)
```typescript
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
```

---

### 4.2 Botões Táticos (`Button.tsx`)
```tsx
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "./utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-army-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-army-500 focus-visible:ring-army-400",
  secondary:
    "bg-white/5 text-zinc-100 border border-white/10 backdrop-blur-md hover:bg-white/10 focus-visible:ring-army-400",
  ghost:
    "bg-transparent text-zinc-300 hover:bg-white/5 hover:text-white focus-visible:ring-army-400",
  danger:
    "bg-red-950/60 text-red-300 border border-red-900/60 hover:bg-red-900/60 hover:text-red-200 focus-visible:ring-red-500",
  outline:
    "bg-transparent text-army-300 border border-army-700/60 hover:border-army-500 hover:bg-army-900/30 focus-visible:ring-army-400",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-12 px-6 text-base gap-2.5",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", className, children, type = "button", ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex items-center justify-center rounded-xl font-medium select-none cursor-pointer",
        "transition-all duration-150 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
});
```

---

### 4.3 Cards com Iluminação ao Mouse (`Card.tsx`)
```tsx
"use client";

import { useCallback, useRef, type ReactNode, type MouseEvent } from "react";
import { cn } from "./utils";

interface CardProps {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}

export function Card({ children, className, interactive = true }: CardProps): ReactNode {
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
        "shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_12px_28px_-10px_rgba(0,0,0,0.5)]",
        className
      )}
    >
      {interactive && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-0 rounded-2xl opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{
            background:
              "radial-gradient(300px circle at var(--mx, 50%) var(--my, 50%), rgba(148, 171, 98, 0.12), transparent 65%)",
          }}
        />
      )}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
```

---

### 4.4 Badges com Ponto Pulsante (`Badge.tsx`)
```tsx
import type { ReactNode } from "react";
import { cn } from "./utils";

export type BadgeTone = "army" | "neutral" | "success" | "warning" | "danger" | "info";

const TONE_CLASSES: Record<BadgeTone, string> = {
  army: "bg-army-500/15 text-army-200 border-army-500/40 shadow-[0_0_12px_-3px_rgba(118,143,69,0.25)]",
  neutral: "bg-white/[0.04] text-zinc-300 border-white/10",
  success: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30 shadow-[0_0_12px_-3px_rgba(52,211,153,0.2)]",
  warning: "bg-amber-500/10 text-amber-200 border-amber-500/25 shadow-[0_0_12px_-3px_rgba(245,158,11,0.15)]",
  danger: "bg-rose-500/10 text-rose-300 border-rose-500/30 shadow-[0_0_12px_-3px_rgba(244,63,94,0.2)]",
  info: "bg-sky-500/10 text-sky-300 border-sky-500/25 shadow-[0_0_12px_-3px_rgba(56,189,248,0.2)]",
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  army: "bg-army-400 shadow-[0_0_8px_rgba(148,171,98,0.9)]",
  neutral: "bg-zinc-400 shadow-[0_0_6px_rgba(161,161,170,0.6)]",
  success: "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]",
  warning: "bg-amber-400 shadow-[0_0_6px_rgba(245,158,11,0.8)]",
  danger: "bg-rose-400 shadow-[0_0_6px_rgba(244,63,94,0.8)]",
  info: "bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.8)]",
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
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-sm transition-all",
        TONE_CLASSES[tone],
        className
      )}
    >
      {dot && (
        <span className="relative flex h-1.5 w-1.5 items-center justify-center">
          {pulse && (
            <span
              className={cn(
                "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75",
                DOT_CLASSES[tone]
              )}
            />
          )}
          <span className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", DOT_CLASSES[tone])} />
        </span>
      )}
      {children}
    </span>
  );
}
```

---

### 4.5 Campos de Entrada & Formulários (`Field.tsx`)
```tsx
import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "./utils";

const FIELD_BASE =
  "w-full rounded-xl border border-white/10 bg-ink-900/80 px-3.5 text-sm text-zinc-100 " +
  "placeholder:text-zinc-600 transition-all duration-150 " +
  "hover:border-white/20 focus:border-army-500 focus:outline-none focus:ring-2 focus:ring-army-500/25";

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  wrapperClassName?: string;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, error, className, wrapperClassName, ...props },
  ref
) {
  return (
    <label className={cn("flex flex-col gap-1.5 text-left", wrapperClassName)}>
      <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">{label}</span>
      <input ref={ref} className={cn(FIELD_BASE, "h-11", className)} {...props} />
      {error && <span className="text-xs text-rose-400 mt-0.5">{error}</span>}
    </label>
  );
});
```

---

### 4.6 Cards de Métricas & Destaques (`StatCard.tsx`)
```tsx
import type { ReactNode } from "react";
import { Card } from "./Card";
import { cn } from "./utils";

interface StatCardProps {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "positive" | "negative";
  icon?: ReactNode;
  className?: string;
}

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
  icon,
  className,
}: StatCardProps): ReactNode {
  return (
    <div className={className}>
      <Card interactive className="h-full p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500 truncate">
              {label}
            </p>
            <p
              className={cn(
                "mt-1.5 text-xl sm:text-2xl font-bold tracking-tight truncate",
                tone === "positive" && "text-army-300",
                tone === "negative" && "text-rose-400",
                tone === "default" && "text-white"
              )}
            >
              {value}
            </p>
            {hint && <p className="mt-1 text-xs text-zinc-500 line-clamp-2 leading-relaxed">{hint}</p>}
          </div>
          {icon && (
            <div className="rounded-xl border border-army-800/50 bg-army-950/60 p-2 text-army-400 shrink-0">
              {icon}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
```

---

### 4.7 Header / Barra de Navegação Superior (`Navbar.tsx`)
```tsx
import type { ReactNode } from "react";
import { SennaBrand } from "./SennaBrand";
import { Button } from "./Button";

export function Navbar(): ReactNode {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/10 bg-ink-950/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <SennaBrand size="sm" />

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-300">
          <a href="#recursos" className="hover:text-army-300 transition-colors">Recursos</a>
          <a href="#planos" className="hover:text-army-300 transition-colors">Planos</a>
          <a href="#depoimentos" className="hover:text-army-300 transition-colors">Depoimentos</a>
        </nav>

        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" className="hidden sm:inline-flex">
            Entrar
          </Button>
          <Button variant="primary" size="sm">
            Começar Agora
          </Button>
        </div>
      </div>
    </header>
  );
}
```

---

## 5. GUIA PRÁTICO DE ADAPTAÇÃO

### Como alterar a cor primária:
Basta alterar a variável `--color-army-*` no seu CSS:
- **Azul Corporativo / Tech**: Use tons de `#0284c7` (600) e `#38bdf8` (400).
- **Dourado Executivo / Barber Luxo**: Use tons de `#d97706` (600) e `#fbbf24` (400).
- **Esmeralda / Financeiro**: Use tons de `#059669` (600) e `#34d399` (400).

### Como trocar a logo:
- No componente `SennaBrand`, substitua `title="SENNA"` e `subtitle="GRX BARBER"` pelos nomes da sua marca.
- No componente `BarberEmblem`, você pode trocar as tags internas do SVG pelo ícone ou monograma desejado, mantendo a cápsula externa de titânio com borda chanfrada.

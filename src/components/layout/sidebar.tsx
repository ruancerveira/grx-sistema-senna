"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  Bot,
  CalendarDays,
  ClipboardList,
  LayoutDashboard,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Users,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { SennaBrand } from "@/components/ui/senna-brand";
import { EnterpriseSidebarFooter } from "@/components/ui/enterprise-watermark";
import { cn } from "@/lib/utils";

interface NavItem {
  readonly href: string;
  readonly label: string;
  readonly icon: LucideIcon;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "Visão Geral", icon: LayoutDashboard },
  { href: "/axon", label: "AXON", icon: Bot },
  { href: "/agendamentos", label: "Agendamentos", icon: CalendarDays },
  { href: "/financeiro", label: "Financeiro", icon: Wallet },
  { href: "/clientes", label: "Clientes", icon: Users },
  { href: "/planos", label: "Planos", icon: ClipboardList },
  { href: "/estoque", label: "Senna Shop", icon: Package },
  { href: "/configuracoes", label: "Configurações", icon: Settings },
] as const;

interface SidebarProps {
  onNavigate?: () => void;
  onOpenProfile?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function Sidebar({
  onNavigate,
  isCollapsed = false,
  onToggleCollapse,
}: SidebarProps): ReactNode {
  const pathname = usePathname();

  return (
    <div
      className={cn(
        "flex h-full flex-col justify-between transition-all duration-300",
        isCollapsed ? "items-center px-2.5 py-4" : "gap-6 p-4"
      )}
    >
      {/* Topo: Marca Senna + Botão Toggle pelo Cursor */}
      <div className={cn("flex flex-col", isCollapsed ? "items-center gap-3 w-full" : "gap-4")}>
        {isCollapsed ? (
          <div className="flex flex-col items-center gap-2">
            {/* Primeiro 'S' emblemático de alta precisão */}
            <Link
              href="/"
              onClick={onNavigate}
              title="Studio Senna - Início"
              className="group relative flex h-10 w-10 items-center justify-center rounded-xl border border-army-600/50 bg-gradient-to-b from-ink-800 via-ink-900 to-ink-950 shadow-[0_4px_16px_rgba(0,0,0,0.7),inset_0_1px_1px_rgba(255,255,255,0.15)] transition-all duration-300 hover:scale-105 hover:border-army-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400"
            >
              <span className="bg-gradient-to-b from-white via-army-100 to-army-400 bg-clip-text text-xl font-black tracking-tight text-transparent drop-shadow-[0_2px_8px_rgba(118,143,69,0.5)]">
                S
              </span>
              <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-army-400 ring-2 ring-[#080b09]" />
            </Link>

            {/* Toggle de Expansão pelo Cursor */}
            {onToggleCollapse ? (
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Expandir barra lateral (Ctrl + S)"
                aria-label="Expandir barra lateral"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-zinc-400 hover:text-army-300 hover:border-army-700/60 hover:bg-army-950/50 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400 cursor-pointer"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              onClick={onNavigate}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-white/5"
            >
              <SennaBrand size="md" />
            </Link>

            {/* Toggle de Colapso pelo Cursor */}
            {onToggleCollapse ? (
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Recolher barra lateral (Ctrl + S)"
                aria-label="Recolher barra lateral"
                className="hidden lg:flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-zinc-400 hover:text-army-300 hover:border-army-700/60 hover:bg-army-950/50 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400 cursor-pointer shrink-0"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        )}
      </div>

      {/* Navegação Principal */}
      <nav
        className={cn("flex flex-1 flex-col gap-1 w-full", isCollapsed ? "items-center mt-4" : "mt-2")}
        aria-label="Navegação principal"
      >
        {NAV_ITEMS.map((item) => {
          const active =
            item.href === "/configuracoes"
              ? pathname.startsWith("/configuracoes") || pathname === "/auditoria"
              : pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              title={isCollapsed ? item.label : undefined}
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex items-center rounded-lg text-sm font-medium",
                "transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400",
                "active:scale-[0.98]",
                isCollapsed
                  ? "h-10 w-10 justify-center p-0"
                  : "gap-3 px-3 py-2.5",
                active ? "text-white" : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
              )}
            >
              {active ? (
                <motion.span
                  layoutId="sidebar-active"
                  className="absolute inset-0 rounded-lg border border-army-700/60 bg-army-900/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              ) : null}
              <item.icon
                className={cn(
                  "relative shrink-0 transition-colors",
                  isCollapsed ? "h-4 w-4" : "h-4 w-4",
                  active ? "text-army-400" : "text-zinc-400"
                )}
              />
              {!isCollapsed ? (
                <span className="relative truncate">{item.label}</span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      {/* Rodapé Enterprise */}
      <EnterpriseSidebarFooter collapsed={isCollapsed} />
    </div>
  );
}

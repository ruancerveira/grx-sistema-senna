"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Bell,
  CalendarDays,
  Crown,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Scissors,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { SennaBrand } from "@/components/ui/senna-brand";
import { EnterpriseSidebarFooter } from "@/components/ui/enterprise-watermark";
import { STUDIO_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";

export type CustomerTab = "booking" | "appointments" | "my_plan" | "plans" | "notifications";

interface CustomerNavItem {
  readonly id: CustomerTab;
  readonly label: string;
  readonly icon: LucideIcon;
  readonly badge?: string | number | null;
}

interface CustomerSidebarProps {
  activeTab: CustomerTab;
  onSelectTab: (tab: CustomerTab) => void;
  clientName: string;
  clientPhone: string;
  planName: string | null;
  activeAppointmentsCount: number;
  unreadNotificationsCount?: number;
  onChangeNumber: () => void;
  onNavigate?: () => void;
  onOpenProfile?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function CustomerSidebar({
  activeTab,
  onSelectTab,
  clientName,
  clientPhone,
  planName,
  activeAppointmentsCount,
  unreadNotificationsCount,
  onChangeNumber,
  onNavigate,
  onOpenProfile,
  isCollapsed = false,
  onToggleCollapse,
}: CustomerSidebarProps): ReactNode {
  const navItems: readonly CustomerNavItem[] = [
    {
      id: "booking",
      label: "Agendar Horário",
      icon: Scissors,
    },
    {
      id: "appointments",
      label: "Meus Agendamentos",
      icon: CalendarDays,
      badge: activeAppointmentsCount > 0 ? activeAppointmentsCount : null,
    },
    {
      id: "my_plan",
      label: "Meu Plano",
      icon: Crown,
      badge: planName ? "Ativo" : null,
    },
    {
      id: "plans",
      label: "Planos Disponíveis",
      icon: Sparkles,
    },
    {
      id: "notifications",
      label: "Notificações",
      icon: Bell,
      badge: unreadNotificationsCount && unreadNotificationsCount > 0 ? unreadNotificationsCount : null,
    },
  ];

  return (
    <div
      className={cn(
        "flex h-full flex-col justify-between transition-all duration-300",
        isCollapsed ? "items-center px-2.5 py-4" : "gap-6 p-4",
      )}
    >
      {/* Topo: Marca Senna + Botão Toggle pelo Cursor */}
      <div className={cn("flex flex-col", isCollapsed ? "items-center gap-3 w-full" : "gap-4")}>
        {isCollapsed ? (
          <div className="flex flex-col items-center gap-2">
            {/* Primeiro 'S' emblemático de alta precisão */}
            <button
              type="button"
              onClick={() => {
                onSelectTab("booking");
                onNavigate?.();
              }}
              title={`${STUDIO_NAME} - Início`}
              className="group relative flex h-10 w-10 items-center justify-center rounded-xl border border-army-600/50 bg-gradient-to-b from-ink-800 via-ink-900 to-ink-950 shadow-[0_4px_16px_rgba(0,0,0,0.7),inset_0_1px_1px_rgba(255,255,255,0.15)] transition-all duration-300 hover:scale-105 hover:border-army-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400"
            >
              <span className="bg-gradient-to-b from-white via-army-100 to-army-400 bg-clip-text text-xl font-black tracking-tight text-transparent drop-shadow-[0_2px_8px_rgba(118,143,69,0.5)]">
                S
              </span>
              <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-army-400 ring-2 ring-[#080b09]" />
            </button>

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
            <button
              type="button"
              onClick={() => {
                onSelectTab("booking");
                onNavigate?.();
              }}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-white/5 text-left"
            >
              <SennaBrand size="md" />
            </button>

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
        className={cn(
          "flex flex-1 flex-col gap-1 w-full",
          isCollapsed ? "items-center mt-4" : "mt-2",
        )}
        aria-label="Navegação do cliente"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                onNavigate?.();
              }}
              title={isCollapsed ? item.label : undefined}
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex items-center rounded-lg text-sm font-medium",
                "transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400",
                "active:scale-[0.98]",
                isCollapsed
                  ? "h-10 w-10 justify-center p-0"
                  : "w-full justify-between px-3 py-2.5 text-left",
                active ? "text-white" : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200",
              )}
            >
              {active ? (
                <motion.span
                  layoutId="customer-sidebar-active"
                  className="absolute inset-0 rounded-lg border border-army-700/60 bg-army-900/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              ) : null}

              <div className={cn("relative flex items-center min-w-0", isCollapsed ? "justify-center" : "gap-3")}>
                <item.icon
                  className={cn(
                    "relative shrink-0 transition-colors",
                    "h-4 w-4",
                    active ? "text-army-400" : "text-zinc-400",
                  )}
                />
                {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
              </div>

              {!isCollapsed && item.badge !== null && item.badge !== undefined ? (
                <span
                  className={cn(
                    "relative ml-2 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold",
                    active
                      ? "bg-army-500/30 text-army-200 border border-army-500/40"
                      : "bg-white/10 text-zinc-400",
                  )}
                >
                  {item.badge}
                </span>
              ) : null}

              {isCollapsed && item.badge !== null && item.badge !== undefined ? (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-army-400 ring-2 ring-[#080b09]" />
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Card de Sessão/Perfil do Cliente no rodapé */}
      {isCollapsed ? (
        <div className="flex flex-col items-center gap-2 py-2">
          <button
            type="button"
            onClick={onOpenProfile}
            title={`${clientName || "Cliente"} - Perfil & Alertas`}
            aria-label="Abrir perfil e notificações"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-army-800 text-xs font-bold text-army-200 shadow-sm border border-white/10 hover:scale-105 active:scale-95 transition-all"
          >
            {clientName.trim() ? clientName.trim().charAt(0).toUpperCase() : "C"}
          </button>
          <button
            type="button"
            onClick={onChangeNumber}
            title="Trocar número de telefone"
            aria-label="Sair / Trocar número"
            className="rounded-lg p-2 text-zinc-500 transition-colors hover:bg-white/5 hover:text-red-400 active:scale-95"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5 transition-colors hover:border-white/20 hover:bg-white/[0.05]">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenProfile}
              title="Abrir perfil e notificações"
              className="flex flex-1 items-center gap-2.5 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400 rounded-lg p-1 transition-all"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-army-800 text-sm font-semibold text-army-200 shadow-sm">
                {clientName.trim() ? clientName.trim().charAt(0).toUpperCase() : "?"}
              </div>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-xs font-semibold text-white">
                  {clientName.trim() || "Cliente"}
                </p>
                <p className="truncate text-[10px] text-zinc-500 font-mono">Perfil & Alertas</p>
                {planName ? (
                  <p className="mt-0.5 flex items-center gap-1 text-[10px] font-semibold text-army-300 truncate">
                    <Sparkles className="h-2.5 w-2.5 shrink-0 text-amber-400" />
                    {planName}
                  </p>
                ) : null}
              </div>
            </button>
            <button
              type="button"
              onClick={onChangeNumber}
              title="Trocar número de telefone"
              aria-label="Sair / Trocar número"
              className="rounded-lg p-2 text-zinc-500 transition-colors hover:bg-white/5 hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 active:scale-95 shrink-0"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Rodapé Enterprise */}
      <EnterpriseSidebarFooter collapsed={isCollapsed} />
    </div>
  );
}

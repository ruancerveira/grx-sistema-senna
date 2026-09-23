"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import {
  CalendarDays,
  Crown,
  Menu,
  Scissors,
  Sparkles,
} from "lucide-react";
import type { CustomerTab } from "@/components/booking/customer-sidebar";
import { cn } from "@/lib/utils";

interface CustomerMobileNavBarProps {
  activeTab: CustomerTab;
  onSelectTab: (tab: CustomerTab) => void;
  onOpenMenu: () => void;
  activeAppointmentsCount?: number;
  hasPlan?: boolean;
}

export function CustomerMobileNavBar({
  activeTab,
  onSelectTab,
  onOpenMenu,
  activeAppointmentsCount = 0,
  hasPlan = false,
}: CustomerMobileNavBarProps): ReactNode {
  const navItems = [
    {
      id: "booking" as const,
      label: "Agendar",
      icon: Scissors,
      active: activeTab === "booking",
    },
    {
      id: "appointments" as const,
      label: "Cortes",
      icon: CalendarDays,
      active: activeTab === "appointments",
      badge: activeAppointmentsCount > 0 ? activeAppointmentsCount : null,
    },
    {
      id: "my_plan" as const,
      label: "Meu Plano",
      icon: Crown,
      active: activeTab === "my_plan",
      hasDot: hasPlan,
    },
    {
      id: "plans" as const,
      label: "Planos",
      icon: Sparkles,
      active: activeTab === "plans",
    },
  ];

  return (
    <nav
      aria-label="Navegação móvel do cliente"
      className={cn(
        "fixed bottom-0 inset-x-0 z-40 lg:hidden",
        "border-t border-army-900/40 bg-[#070a08]/95 backdrop-blur-2xl",
        "shadow-[0_-10px_30px_rgba(0,0,0,0.85)]",
        "pb-[max(0.6rem,env(safe-area-inset-bottom))]",
        "pt-1.5 px-2",
      )}
    >
      <div className="flex items-center justify-around max-w-lg mx-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={cn(
                "relative flex flex-col items-center justify-center py-1.5 px-3 min-w-[56px] rounded-xl transition-all",
                "active:scale-95 focus-visible:outline-none",
                item.active ? "text-army-300" : "text-zinc-400 hover:text-zinc-200",
              )}
            >
              {item.active ? (
                <motion.div
                  layoutId="customer-mobile-nav-indicator"
                  className="absolute inset-0 rounded-xl bg-army-500/15 border border-army-500/30"
                  transition={{ type: "spring", stiffness: 450, damping: 35 }}
                />
              ) : null}
              <div className="relative">
                <Icon
                  className={cn(
                    "relative h-5 w-5 transition-transform",
                    item.active && "scale-110 text-army-400",
                  )}
                />
                {item.badge !== null && item.badge !== undefined ? (
                  <span className="absolute -top-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-army-500 px-1 text-[9px] font-black text-white shadow">
                    {item.badge}
                  </span>
                ) : null}
                {item.hasDot ? (
                  <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
                ) : null}
              </div>
              <span
                className={cn(
                  "relative mt-1 text-[10px] font-medium tracking-tight",
                  item.active ? "text-white font-semibold" : "text-zinc-400",
                )}
              >
                {item.label}
              </span>
            </button>
          );
        })}

        {/* Botão Menu (abre drawer lateral com Notificações, Perfil, Trocar Número) */}
        <button
          type="button"
          onClick={onOpenMenu}
          className="relative flex flex-col items-center justify-center py-1.5 px-3 min-w-[56px] rounded-xl text-zinc-400 hover:text-zinc-200 active:scale-95 transition-all"
          aria-label="Abrir menu completo do cliente"
        >
          <div className="relative flex h-5 w-5 items-center justify-center">
            <Menu className="h-5 w-5" />
          </div>
          <span className="mt-1 text-[10px] font-medium tracking-tight text-zinc-400">
            Mais
          </span>
        </button>
      </div>
    </nav>
  );
}

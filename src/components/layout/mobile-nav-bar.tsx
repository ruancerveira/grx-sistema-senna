"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  CalendarDays,
  LayoutDashboard,
  Menu,
  Sparkles,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface MobileNavBarProps {
  onOpenMenu: () => void;
  onOpenAxon?: () => void;
  axonPendingCount?: number;
}

export function MobileNavBar({
  onOpenMenu,
  onOpenAxon,
  axonPendingCount = 0,
}: MobileNavBarProps): ReactNode {
  const pathname = usePathname();

  // Não exibir no modo de tela cheia do Axon se estivermos em /axon
  if (pathname === "/axon") {
    return null;
  }

  const navItems = [
    {
      href: "/",
      label: "Início",
      icon: LayoutDashboard,
      active: pathname === "/",
    },
    {
      href: "/agendamentos",
      label: "Agenda",
      icon: CalendarDays,
      active: pathname === "/agendamentos",
    },
    {
      action: onOpenAxon,
      href: "/axon",
      isAxon: true,
      label: "AXON",
      icon: Sparkles,
      active: pathname === "/axon",
    },
    {
      href: "/financeiro",
      label: "Financeiro",
      icon: Wallet,
      active: pathname === "/financeiro",
    },
  ];

  return (
    <nav
      aria-label="Navegação móvel"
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
          if (item.isAxon && item.action) {
            return (
              <button
                key="axon-trigger"
                type="button"
                onClick={item.action}
                className="relative flex flex-col items-center justify-center py-1 px-3 rounded-2xl transition-transform active:scale-90"
              >
                <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/40 bg-gradient-to-br from-[#12160f] to-[#0a0d0a] shadow-[0_0_12px_rgba(212,175,55,0.25)]">
                  <img
                    src="/assets/axon-brand-emblem.png?v=20260908_clean"
                    alt="AXON"
                    className="h-6 w-6 object-contain pointer-events-none select-none drop-shadow-[0_0_8px_rgba(212,175,55,0.6)]"
                  />
                  {axonPendingCount > 0 ? (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white shadow">
                      {axonPendingCount}
                    </span>
                  ) : null}
                </div>
                <span className="mt-1 text-[10px] font-bold tracking-tight text-amber-400 font-mono">
                  AXON
                </span>
              </button>
            );
          }

          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative flex flex-col items-center justify-center py-1.5 px-3 min-w-[56px] rounded-xl transition-all",
                "active:scale-95 focus-visible:outline-none",
                item.active ? "text-army-300" : "text-zinc-400 hover:text-zinc-200",
              )}
            >
              {item.active ? (
                <motion.div
                  layoutId="mobile-nav-indicator"
                  className="absolute inset-0 rounded-xl bg-army-500/15 border border-army-500/30"
                  transition={{ type: "spring", stiffness: 450, damping: 35 }}
                />
              ) : null}
              <Icon className={cn("relative h-5 w-5 transition-transform", item.active && "scale-110 text-army-400")} />
              <span className={cn("relative mt-1 text-[10px] font-medium tracking-tight", item.active ? "text-white font-semibold" : "text-zinc-400")}>
                {item.label}
              </span>
            </Link>
          );
        })}

        {/* Botão Menu (abre drawer lateral com Clientes, Estoque, Planos, Auditoria e Perfil) */}
        <button
          type="button"
          onClick={onOpenMenu}
          className="relative flex flex-col items-center justify-center py-1.5 px-3 min-w-[56px] rounded-xl text-zinc-400 hover:text-zinc-200 active:scale-95 transition-all"
          aria-label="Abrir menu completo"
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

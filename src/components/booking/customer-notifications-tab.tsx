"use client";

import { useState, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell,
  CalendarCheck,
  CalendarX,
  CheckCheck,
  Clock,
  Info,
  Radio,
  Scissors,
  Sparkles,
  ChevronRight,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { AppNotification, NotificationCategory } from "@/lib/notifications/types";
import type { RealtimeNotificationsResult } from "@/lib/notifications/use-realtime-notifications";
import { NotificationDetailModal } from "@/components/notifications/notification-detail-modal";

interface CustomerNotificationsTabProps {
  realtime: RealtimeNotificationsResult;
  onNavigateToBooking: () => void;
  onNavigateToAppointments: () => void;
  onNavigateToPlans: () => void;
}

const CATEGORY_MAP: Record<
  NotificationCategory,
  {
    icon: typeof CalendarCheck;
    color: string;
    bg: string;
    border: string;
    badge: string;
  }
> = {
  appointment_created: {
    icon: CalendarCheck,
    color: "text-army-400",
    bg: "bg-army-500/15",
    border: "border-army-500/30",
    badge: "Agendado",
  },
  appointment_canceled: {
    icon: CalendarX,
    color: "text-rose-400",
    bg: "bg-rose-500/15",
    border: "border-rose-500/30",
    badge: "Cancelado",
  },
  appointment_rescheduled: {
    icon: Clock,
    color: "text-sky-400",
    bg: "bg-sky-500/15",
    border: "border-sky-500/30",
    badge: "Remarcado",
  },
  appointment_reminder: {
    icon: Scissors,
    color: "text-amber-400",
    bg: "bg-amber-500/15",
    border: "border-amber-500/30",
    badge: "Lembrete",
  },
  ai_insight: {
    icon: Sparkles,
    color: "text-emerald-400",
    bg: "bg-emerald-500/15",
    border: "border-emerald-500/30",
    badge: "Aviso",
  },
  system: {
    icon: Info,
    color: "text-zinc-300",
    bg: "bg-zinc-800/40",
    border: "border-zinc-700",
    badge: "Comunicado",
  },
  plan_created: {
    icon: Sparkles,
    color: "text-army-400",
    bg: "bg-army-500/15",
    border: "border-army-500/30",
    badge: "Novo Plano",
  },
  plan_payment_approved: {
    icon: CalendarCheck,
    color: "text-emerald-400",
    bg: "bg-emerald-500/15",
    border: "border-emerald-500/30",
    badge: "Aprovado",
  },
  plan_payment_due: {
    icon: CalendarX,
    color: "text-amber-400",
    bg: "bg-amber-500/15",
    border: "border-amber-500/30",
    badge: "Vencimento",
  },
  plan_cancellation_requested: {
    icon: CalendarX,
    color: "text-rose-400",
    bg: "bg-rose-500/15",
    border: "border-rose-500/30",
    badge: "Cancelamento",
  },
};

export function CustomerNotificationsTab({
  realtime,
  onNavigateToBooking,
  onNavigateToAppointments,
  onNavigateToPlans,
}: CustomerNotificationsTabProps): ReactNode {
  const { notifications, unreadCount, connected, markAsRead, markAllAsRead } = realtime;

  const [activeFilter, setActiveFilter] = useState<"all" | "unread" | "appointments">("all");
  const [selectedNotification, setSelectedNotification] = useState<AppNotification | null>(null);

  const filteredNotifications = notifications.filter((notif) => {
    if (activeFilter === "unread") return !notif.read;
    if (activeFilter === "appointments") {
      return (
        notif.category === "appointment_created" ||
        notif.category === "appointment_canceled" ||
        notif.category === "appointment_reminder"
      );
    }
    return true;
  });

  function formatTime(iso: string): string {
    try {
      const date = new Date(iso);
      return date.toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "";
    }
  }

  function handleActionNavigate(destination: string) {
    if (destination === "appointments") {
      onNavigateToAppointments();
    } else if (destination === "plans" || destination === "my_plan") {
      onNavigateToPlans();
    } else {
      onNavigateToBooking();
    }
  }

  return (
    <div className="space-y-6">
      {/* Header da Aba */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-2.5 w-2.5 rounded-full bg-army-400 shadow-[0_0_8px_rgba(148,171,98,0.8)] animate-pulse" />
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-army-400 font-mono">
              Central de Avisos
            </p>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Minhas Notificações
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-zinc-400">
            Acompanhe confirmações de cortes, lembretes de horários e comunicados exclusivos do Studio.
          </p>
        </div>

        {/* Status Realtime & Ações em Massa */}
        <div className="flex flex-wrap items-center gap-2.5 sm:self-center">
          <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 font-mono text-[11px] text-zinc-400">
            <Radio
              className={cn(
                "h-3 w-3",
                connected ? "text-army-400 animate-pulse" : "text-amber-500"
              )}
            />
            <span>{connected ? "Sincronizado" : "Conectando..."}</span>
          </div>

          {unreadCount > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void markAllAsRead()}
              className="text-xs h-8 border-army-500/30 hover:border-army-500/50 hover:bg-army-950/40"
            >
              <CheckCheck className="h-3.5 w-3.5 mr-1 text-army-300" />
              Marcar todas como lidas
            </Button>
          )}
        </div>
      </div>

      {/* Cards de Resumo Rápido */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <Card className="p-4 bg-ink-900/60 border-white/10">
          <p className="text-[10px] uppercase font-mono tracking-wider text-zinc-400">
            Total Recebidas
          </p>
          <p className="mt-1 text-2xl font-bold text-white font-mono">
            {notifications.length}
          </p>
        </Card>

        <Card className="p-4 bg-ink-900/60 border-white/10">
          <p className="text-[10px] uppercase font-mono tracking-wider text-army-400">
            Não Lidas
          </p>
          <p className="mt-1 text-2xl font-bold text-army-300 font-mono">
            {unreadCount}
          </p>
        </Card>

        <Card className="p-4 bg-ink-900/60 border-white/10 col-span-2 sm:col-span-1">
          <p className="text-[10px] uppercase font-mono tracking-wider text-zinc-400">
            Sobre Agendamentos
          </p>
          <p className="mt-1 text-2xl font-bold text-zinc-200 font-mono">
            {
              notifications.filter(
                (n) =>
                  n.category === "appointment_created" ||
                  n.category === "appointment_canceled" ||
                  n.category === "appointment_reminder"
              ).length
            }
          </p>
        </Card>
      </div>

      {/* Filtros em Pílulas */}
      <div className="flex items-center gap-1.5 border-b border-white/10 pb-3">
        <button
          type="button"
          onClick={() => setActiveFilter("all")}
          className={cn(
            "rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all",
            activeFilter === "all"
              ? "bg-army-600 text-white shadow-md shadow-army-950/50"
              : "text-zinc-400 hover:text-white hover:bg-white/5"
          )}
        >
          Todas ({notifications.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveFilter("unread")}
          className={cn(
            "rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all",
            activeFilter === "unread"
              ? "bg-army-600 text-white shadow-md shadow-army-950/50"
              : "text-zinc-400 hover:text-white hover:bg-white/5"
          )}
        >
          Não lidas ({unreadCount})
        </button>
        <button
          type="button"
          onClick={() => setActiveFilter("appointments")}
          className={cn(
            "rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all",
            activeFilter === "appointments"
              ? "bg-army-600 text-white shadow-md shadow-army-950/50"
              : "text-zinc-400 hover:text-white hover:bg-white/5"
          )}
        >
          Agendamentos
        </button>
      </div>

      {/* Lista de Notificações */}
      <div className="space-y-2.5">
        <AnimatePresence mode="popLayout">
          {filteredNotifications.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center rounded-3xl border border-white/10 bg-white/[0.02] py-14 px-4 text-center"
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/5 text-zinc-500 border border-white/10">
                <Bell className="h-7 w-7 opacity-40" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-zinc-200">
                {activeFilter === "unread"
                  ? "Tudo em dia por aqui!"
                  : "Nenhuma notificação encontrada"}
              </h3>
              <p className="mt-1 text-xs text-zinc-500 max-w-sm">
                {activeFilter === "unread"
                  ? "Você leu todas as notificações recentes. Novos avisos aparecerão automaticamente."
                  : "Quando houver agendamentos, confirmações ou lembretes, você poderá consultar todos os detalhes nesta central."}
              </p>
            </motion.div>
          ) : (
            filteredNotifications.map((notif) => {
              const cfg = CATEGORY_MAP[notif.category] || CATEGORY_MAP.system;
              const Icon = cfg.icon;

              return (
                <motion.div
                  key={notif.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.2 }}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedNotification(notif)}
                    className={cn(
                      "group w-full rounded-2xl border p-4 sm:p-5 text-left transition-all relative overflow-hidden",
                      "hover:border-army-500/40 hover:bg-white/[0.05] active:scale-[0.99] cursor-pointer",
                      !notif.read
                        ? "border-army-500/30 bg-gradient-to-r from-army-950/20 via-[#0a0f0c] to-[#070b08] shadow-[0_4px_20px_rgba(0,0,0,0.5)]"
                        : "border-white/10 bg-[#080b09]/80 opacity-80 hover:opacity-100"
                    )}
                  >
                    <div className="flex items-start gap-4">
                      {/* Ícone de Categoria */}
                      <div
                        className={cn(
                          "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border",
                          cfg.bg,
                          cfg.border,
                          cfg.color,
                          "shadow-sm transition-transform group-hover:scale-105"
                        )}
                      >
                        <Icon className="h-5 w-5" />
                      </div>

                      {/* Informações da Notificação */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "rounded-md border px-2 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider",
                                cfg.bg,
                                cfg.border,
                                cfg.color
                              )}
                            >
                              {cfg.badge}
                            </span>
                            <span className="flex items-center gap-1 text-[11px] font-mono text-zinc-500">
                              <Clock className="h-3 w-3" />
                              {formatTime(notif.createdAt)}
                            </span>
                          </div>

                          {!notif.read && (
                            <span className="flex items-center gap-1 rounded-full bg-army-500/20 border border-army-500/40 px-2 py-0.5 text-[10px] font-bold text-army-300">
                              <span className="h-1.5 w-1.5 rounded-full bg-army-400 animate-pulse" />
                              Nova
                            </span>
                          )}
                        </div>

                        <h4
                          className={cn(
                            "mt-1.5 text-sm font-semibold tracking-tight sm:text-base",
                            !notif.read ? "text-white" : "text-zinc-300"
                          )}
                        >
                          {notif.title}
                        </h4>

                        <p className="mt-1 line-clamp-2 text-xs text-zinc-400 leading-relaxed">
                          {notif.body}
                        </p>

                        <div className="mt-3 flex items-center justify-between">
                          <span className="text-[11px] font-medium text-army-400 group-hover:text-army-300 flex items-center gap-1 transition-colors">
                            Abrir detalhes no modal maior
                            <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                          </span>

                          <span className="text-[10px] font-mono text-zinc-500">
                            Toque para expandir
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                </motion.div>
              );
            })
          )}
        </AnimatePresence>
      </div>

      {/* Modal Maior Expandido que Fecha ao Clicar Fora */}
      <NotificationDetailModal
        notification={selectedNotification}
        isOpen={Boolean(selectedNotification)}
        onClose={() => setSelectedNotification(null)}
        onActionNavigate={handleActionNavigate}
        onMarkAsRead={markAsRead}
      />
    </div>
  );
}

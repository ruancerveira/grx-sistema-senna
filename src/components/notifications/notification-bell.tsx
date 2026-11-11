"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Bell,
  Bot,
  CalendarCheck,
  CalendarX,
  CheckCheck,
  Clock,
  CreditCard,
  Crown,
  Info,
  Radio,
  Scissors,
  Sparkles,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { AppNotification, NotificationCategory, RecipientType } from "@/lib/notifications/types";
import type { RealtimeNotificationsResult } from "@/lib/notifications/use-realtime-notifications";

import { NotificationDetailModal } from "@/components/notifications/notification-detail-modal";
import {
  isPushNotificationSupported,
  getPushPermissionState,
  subscribeToPushNotifications,
} from "@/lib/push/client";

interface NotificationBellProps {
  realtime: RealtimeNotificationsResult;
  className?: string;
  onOpenDetail?: (notif: AppNotification) => void;
  recipientType?: RecipientType;
  recipientId?: string;
}

const CATEGORY_CONFIG: Record<
  NotificationCategory,
  { icon: typeof Bell; color: string; border: string; bg: string }
> = {
  appointment_created: {
    icon: CalendarCheck,
    color: "text-army-400",
    border: "border-army-500/30",
    bg: "bg-army-500/10",
  },
  appointment_canceled: {
    icon: CalendarX,
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/10",
  },
  appointment_rescheduled: {
    icon: Clock,
    color: "text-sky-400",
    border: "border-sky-500/30",
    bg: "bg-sky-500/10",
  },
  appointment_reminder: {
    icon: Scissors,
    color: "text-amber-400",
    border: "border-amber-500/30",
    bg: "bg-amber-500/10",
  },
  ai_insight: {
    icon: Sparkles,
    color: "text-amber-400",
    border: "border-amber-500/30",
    bg: "bg-amber-500/10",
  },
  system: {
    icon: Info,
    color: "text-zinc-300",
    border: "border-zinc-700",
    bg: "bg-zinc-800/40",
  },
  plan_created: {
    icon: Crown,
    color: "text-amber-300",
    border: "border-amber-500/40",
    bg: "bg-amber-500/15",
  },
  plan_payment_approved: {
    icon: CreditCard,
    color: "text-emerald-400",
    border: "border-emerald-500/40",
    bg: "bg-emerald-500/15",
  },
  plan_payment_due: {
    icon: Clock,
    color: "text-amber-400",
    border: "border-amber-500/40",
    bg: "bg-amber-500/15",
  },
  plan_cancellation_requested: {
    icon: AlertTriangle,
    color: "text-rose-400",
    border: "border-rose-500/40",
    bg: "bg-rose-500/15",
  },
};

export function NotificationBell({
  realtime,
  className,
  onOpenDetail,
  recipientType,
  recipientId,
}: NotificationBellProps): ReactNode {
  const router = useRouter();
  const [open, setOpen] = useState<boolean>(false);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [detailModalNotification, setDetailModalNotification] = useState<AppNotification | null>(null);
  const [pushPermission, setPushPermission] = useState<NotificationPermission>("default");
  const [activatingPush, setActivatingPush] = useState<boolean>(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && isPushNotificationSupported()) {
      setPushPermission(getPushPermissionState());
    }
  }, [open]);

  async function handleActivatePush() {
    if (!recipientType || !recipientId) return;
    setActivatingPush(true);
    try {
      const res = await subscribeToPushNotifications(recipientType, recipientId);
      if (res.success) {
        setPushPermission("granted");
      }
    } catch (err) {
      console.error("[NotificationBell] Erro ao ativar notificações:", err);
    } finally {
      setActivatingPush(false);
    }
  }

  const {
    notifications,
    unreadCount,
    connected,
    latestNotification,
    clearLatest,
    markAsRead,
    markAllAsRead,
  } = realtime;

  // Fechar ao clicar fora
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  // Auto-dismiss do toast flutuante
  useEffect(() => {
    if (latestNotification) {
      const timer = setTimeout(() => {
        clearLatest();
      }, 6000);
      return () => clearTimeout(timer);
    }
  }, [latestNotification, clearLatest]);

  const filteredNotifications = notifications.filter((n) => (tab === "unread" ? !n.read : true));

  function handleNotificationClick(notif: AppNotification) {
    void markAsRead(notif.id);
    setOpen(false);
    if (onOpenDetail) {
      onOpenDetail(notif);
      return;
    }
    setDetailModalNotification(notif);
  }

  function formatTime(iso: string): string {
    try {
      const date = new Date(iso);
      return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  }

  return (
    <div className={cn("relative inline-block", className)} ref={popoverRef}>
      {/* Botão de sino */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Abrir central de notificações"
        className={cn(
          "relative flex h-9 w-9 items-center justify-center rounded-xl border transition-all duration-200 cursor-pointer",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400 active:scale-95",
          open
            ? "border-army-500/60 bg-army-950/60 text-army-300 shadow-[0_0_20px_rgba(118,143,69,0.25)]"
            : unreadCount > 0
            ? "border-army-500/40 bg-army-950/40 text-army-300 shadow-[0_0_12px_rgba(118,143,69,0.15)] hover:border-army-500/60 hover:bg-army-950/50"
            : "border-white/10 bg-white/[0.04] text-zinc-400 hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
        )}
      >
        <Bell className={cn("h-4 w-4 transition-transform", unreadCount > 0 && "animate-[bell-ring_1.5s_infinite] text-army-300")} />

        {unreadCount > 0 ? (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-army-500 px-1 text-[10px] font-black text-white shadow-[0_0_10px_rgba(118,143,69,0.8)] animate-pulse">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>

      {/* Popover Dropdown */}
      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
            className={cn(
              "fixed sm:absolute top-14 sm:top-12 left-3 right-3 sm:left-auto sm:right-0 z-50 sm:w-96 max-w-sm sm:max-w-none mx-auto sm:mx-0",
              "rounded-[24px] border border-army-600/30 bg-[#090d0b] p-0 shadow-[0_20px_60px_rgba(0,0,0,0.95)]",
              "ring-1 ring-white/10 overflow-hidden"
            )}
          >
            {/* Header Sólido */}
            <div className="flex items-center justify-between border-b border-army-900/50 bg-[#0d120f] px-4 py-3.5">
              <div className="flex items-center gap-2">
                <span className="flex h-2 w-2 rounded-full bg-army-400 shadow-[0_0_6px_rgba(148,171,98,0.8)] animate-pulse" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">Central de Alertas</h3>
                {unreadCount > 0 ? (
                  <span className="rounded-full bg-army-500/20 px-2 py-0.5 text-[10px] font-bold text-army-300 border border-army-500/30">
                    {unreadCount} pendente{unreadCount > 1 ? "s" : ""}
                  </span>
                ) : null}
              </div>

              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={() => void markAllAsRead()}
                  className="flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-army-300 transition-colors"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Marcar todas
                </button>
              ) : null}
            </div>

            {/* Filtro de Abas */}
            <div className="flex border-b border-white/5 bg-white/[0.02] p-1">
              <button
                type="button"
                onClick={() => setTab("all")}
                className={cn(
                  "flex-1 rounded-lg py-1 text-xs font-medium transition-all",
                  tab === "all"
                    ? "bg-white/10 text-white shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200"
                )}
              >
                Todas ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("unread")}
                className={cn(
                  "flex-1 rounded-lg py-1 text-xs font-medium transition-all",
                  tab === "unread"
                    ? "bg-white/10 text-white shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200"
                )}
              >
                Não lidas ({unreadCount})
              </button>
            </div>

            {/* Aviso de ativação de Push no Aparelho */}
            {isPushNotificationSupported() && pushPermission === "default" && recipientType && recipientId ? (
              <div className="flex items-center justify-between gap-2 border-b border-army-700/40 bg-gradient-to-r from-army-950/70 to-zinc-950 px-3.5 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Bell className="h-3.5 w-3.5 shrink-0 text-army-400 animate-pulse" />
                  <span className="truncate text-[11px] text-zinc-300">Receber alertas no aparelho?</span>
                </div>
                <button
                  type="button"
                  disabled={activatingPush}
                  onClick={handleActivatePush}
                  className="shrink-0 rounded-lg bg-army-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-army-500 active:scale-95 transition-all shadow-sm"
                >
                  {activatingPush ? "Ativando..." : "Ativar Push"}
                </button>
              </div>
            ) : null}

            {/* Lista de Notificações */}
            <div className="max-h-80 overflow-y-auto divide-y divide-white/5 p-1.5 scrollbar-thin scrollbar-thumb-white/10">
              {filteredNotifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 text-zinc-500">
                    <Bell className="h-5 w-5 opacity-40" />
                  </div>
                  <p className="mt-2.5 text-xs font-medium text-zinc-300">Nenhuma notificação</p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    {tab === "unread"
                      ? "Você já leu todos os alertas recentes."
                      : "Novos avisos de agendamentos e IA aparecerão aqui."}
                  </p>
                </div>
              ) : (
                filteredNotifications.map((notif) => {
                  const cfg = CATEGORY_CONFIG[notif.category] || CATEGORY_CONFIG.system;
                  const Icon = cfg.icon;

                  return (
                    <button
                      key={notif.id}
                      type="button"
                      onClick={() => handleNotificationClick(notif)}
                      className={cn(
                        "group relative flex w-full items-start gap-3 rounded-xl p-3 text-left transition-all",
                        "hover:bg-white/[0.06] active:scale-[0.99]",
                        !notif.read ? "bg-white/[0.03]" : "opacity-75"
                      )}
                    >
                      {/* Ícone de Categoria */}
                      <div
                        className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                          cfg.bg,
                          cfg.border,
                          cfg.color
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </div>

                      {/* Conteúdo */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <p className={cn("truncate text-xs font-semibold", !notif.read ? "text-white" : "text-zinc-300")}>
                            {notif.title}
                          </p>
                          <span className="shrink-0 text-[10px] text-zinc-500 font-mono">
                            {formatTime(notif.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-zinc-400">
                          {notif.body}
                        </p>
                      </div>

                      {/* Bolinha militar de não lida */}
                      {!notif.read ? (
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-army-400 shadow-[0_0_6px_rgba(148,171,98,0.8)]" />
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>

            {/* Rodapé de Status Realtime */}
            <div className="flex items-center justify-between border-t border-white/10 bg-white/[0.01] px-4 py-2 text-[11px] text-zinc-500">
              <span className="flex items-center gap-1.5 font-mono text-[10px]">
                <Radio
                  className={cn(
                    "h-3 w-3",
                    connected ? "text-army-400 animate-pulse" : "text-amber-500"
                  )}
                />
                {connected ? "Realtime Conectado" : "Sincronizando..."}
              </span>
              <span className="text-[10px] text-zinc-600">Studio Senna Shield</span>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Floating Toast Notification ao receber nova mensagem ao vivo */}
      <AnimatePresence>
        {latestNotification ? (
          <motion.div
            initial={{ opacity: 0, y: -20, x: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, x: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 420, damping: 28 }}
            className={cn(
              "fixed top-4 right-4 z-[9999] max-w-sm w-[calc(100vw-2rem)]",
              "rounded-2xl border border-army-500/40 bg-[#090d0b] p-4 shadow-2xl backdrop-blur-2xl",
              "ring-1 ring-army-500/20"
            )}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-army-500/20 border border-army-500/40 text-army-300">
                <CalendarCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white tracking-wide">
                  {latestNotification.title}
                </p>
                <p className="mt-1 text-xs text-zinc-300 leading-relaxed">
                  {latestNotification.body}
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleNotificationClick(latestNotification)}
                    className="rounded-lg bg-army-500/20 px-2.5 py-1 text-[11px] font-medium text-army-200 border border-army-500/30 hover:bg-army-500/30 transition-colors"
                  >
                    Ver detalhes
                  </button>
                  <button
                    type="button"
                    onClick={clearLatest}
                    className="text-[11px] text-zinc-400 hover:text-zinc-200"
                  >
                    Dispensar
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={clearLatest}
                className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <NotificationDetailModal
        notification={detailModalNotification}
        isOpen={Boolean(detailModalNotification)}
        onClose={() => setDetailModalNotification(null)}
        onMarkAsRead={markAsRead}
      />
    </div>
  );
}

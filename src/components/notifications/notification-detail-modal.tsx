"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  CalendarX,
  CheckCheck,
  Clock,
  CreditCard,
  Crown,
  Info,
  Scissors,
  Sparkles,
  X,
} from "lucide-react";
import { STUDIO_NAME } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { ClientPortal } from "@/components/ui/portal";
import { cn } from "@/lib/utils";
import type { AppNotification, NotificationCategory } from "@/lib/notifications/types";

interface NotificationDetailModalProps {
  notification: AppNotification | null;
  isOpen: boolean;
  onClose: () => void;
  onActionNavigate?: (destination: string) => void;
  onMarkAsRead?: (id: string) => void;
}

const CATEGORY_STYLES: Record<
  NotificationCategory,
  {
    icon: typeof CalendarCheck;
    color: string;
    bg: string;
    border: string;
    label: string;
  }
> = {
  appointment_created: {
    icon: CalendarCheck,
    color: "text-army-400",
    bg: "bg-army-500/15",
    border: "border-army-500/30",
    label: "Agendamento Confirmado",
  },
  appointment_canceled: {
    icon: CalendarX,
    color: "text-rose-400",
    bg: "bg-rose-500/15",
    border: "border-rose-500/30",
    label: "Horário Cancelado",
  },
  appointment_rescheduled: {
    icon: CalendarCheck,
    color: "text-sky-400",
    bg: "bg-sky-500/15",
    border: "border-sky-500/30",
    label: "Horário Remarcado",
  },
  appointment_reminder: {
    icon: Scissors,
    color: "text-amber-400",
    bg: "bg-amber-500/15",
    border: "border-amber-500/30",
    label: "Lembrete de Atendimento",
  },
  ai_insight: {
    icon: Sparkles,
    color: "text-emerald-400",
    bg: "bg-emerald-500/15",
    border: "border-emerald-500/30",
    label: "Aviso Inteligente",
  },
  system: {
    icon: Info,
    color: "text-zinc-300",
    bg: "bg-zinc-800/40",
    border: "border-zinc-700",
    label: "Comunicado do Studio",
  },
  plan_created: {
    icon: Crown,
    color: "text-amber-300",
    bg: "bg-amber-500/15",
    border: "border-amber-500/40",
    label: "Plano Feito / Contratado",
  },
  plan_payment_approved: {
    icon: CreditCard,
    color: "text-emerald-400",
    bg: "bg-emerald-500/15",
    border: "border-emerald-500/40",
    label: "Pagamento do Plano Aceito",
  },
  plan_payment_due: {
    icon: Clock,
    color: "text-amber-400",
    bg: "bg-amber-500/15",
    border: "border-amber-500/40",
    label: "Pagamento Pendente (Vence Hoje)",
  },
  plan_cancellation_requested: {
    icon: AlertTriangle,
    color: "text-rose-400",
    bg: "bg-rose-500/15",
    border: "border-rose-500/40",
    label: "Solicitação de Cancelamento",
  },
};

export function NotificationDetailModal({
  notification,
  isOpen,
  onClose,
  onActionNavigate,
  onMarkAsRead,
}: NotificationDetailModalProps): ReactNode {
  // Fechar ao pressionar Escape
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && isOpen) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Marca como lida ao abrir
  useEffect(() => {
    if (isOpen && notification && !notification.read && onMarkAsRead) {
      onMarkAsRead(notification.id);
    }
  }, [isOpen, notification, onMarkAsRead]);

  if (!notification) return null;

  const styleConfig =
    CATEGORY_STYLES[notification.category] || CATEGORY_STYLES.system;
  const CategoryIcon = styleConfig.icon;

  function formatFullDateTime(iso: string): string {
    try {
      const date = new Date(iso);
      return date.toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "";
    }
  }

  const router = useRouter();

  function handleAction() {
    onClose();
    const targetUrl =
      (notification?.data?.url as string) ||
      (notification?.category.startsWith("plan_")
        ? "/planos?tab=recorrentistas"
        : notification?.category === "appointment_reminder" ||
          notification?.category === "appointment_created"
        ? "appointments"
        : "booking");

    if (onActionNavigate) {
      onActionNavigate(targetUrl);
    } else {
      router.push(targetUrl);
    }
  }

  return (
    <ClientPortal>
      <AnimatePresence>
        {isOpen ? (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          >
            {/* Backdrop Escuro 100% Opaco — Fecha ao clicar fora */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/90 backdrop-blur-md"
              onClick={onClose}
            />

            {/* Modal Container Ergonômico */}
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 16 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "relative z-10 w-full max-w-lg overflow-hidden rounded-[24px] sm:rounded-[28px] my-auto",
                "max-h-[calc(100dvh-2rem)] flex flex-col",
                "border border-army-600/30 bg-[#090d0b] text-white shadow-[0_25px_80px_rgba(0,0,0,0.95),0_0_0_1px_rgba(255,255,255,0.06)]"
              )}
            >
              {/* Ambient Glow Sutil */}
              <div
                aria-hidden
                className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-army-600/10 blur-[80px]"
              />

              {/* Tactical Header */}
              <div className="flex items-center justify-between border-b border-army-900/50 bg-[#0d120f] px-5 sm:px-6 py-3.5 shrink-0">
                <div className="flex items-center gap-2 font-mono text-[10px] tracking-wider uppercase text-zinc-400">
                  <span className="flex h-2 w-2 rounded-full bg-army-400 shadow-[0_0_6px_rgba(148,171,98,0.8)] animate-pulse" />
                  <span className="text-zinc-300 font-semibold">{STUDIO_NAME}</span>
                  <span className="text-zinc-600">/</span>
                  <span className="text-army-300 truncate max-w-[140px] sm:max-w-none">{styleConfig.label}</span>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar notificação"
                  className="rounded-xl border border-white/10 bg-white/5 p-1.5 text-zinc-400 hover:border-army-500/30 hover:bg-white/10 hover:text-white transition-all active:scale-95"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Conteúdo Expansivo do Modal com Scroll Interno Fluido */}
              <div className="p-4 sm:p-7 space-y-4 sm:space-y-5 overflow-y-auto">
                {/* Header do Alerta com Ícone Grande */}
                <div className="flex items-start gap-3 sm:gap-4">
                  <div
                    className={cn(
                      "flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-2xl border",
                      styleConfig.bg,
                      styleConfig.border,
                      styleConfig.color,
                      "shadow-[0_0_20px_rgba(118,143,69,0.2)]"
                    )}
                  >
                    <CategoryIcon className="h-5 w-5 sm:h-6 sm:w-6" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1">
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider font-mono",
                          styleConfig.bg,
                          styleConfig.border,
                          styleConfig.color
                        )}
                      >
                        {styleConfig.label}
                      </span>
                      <span className="flex items-center gap-1 text-[10px] sm:text-[11px] font-mono text-zinc-400">
                        <Clock className="h-3 w-3 text-zinc-500" />
                        {formatFullDateTime(notification.createdAt)}
                      </span>
                    </div>

                    <h3 className="text-base sm:text-lg font-bold text-white tracking-tight leading-snug">
                      {notification.title}
                    </h3>
                  </div>
                </div>

                {/* Mensagem Completa */}
                <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.04] to-transparent p-4 sm:p-5 backdrop-blur-sm">
                  <p className="text-xs sm:text-sm leading-relaxed text-zinc-200 whitespace-pre-line">
                    {notification.body}
                  </p>

                  {notification.data && Object.keys(notification.data).length > 0 && (
                    <div className="mt-3 sm:mt-4 pt-3 border-t border-white/5 flex flex-wrap gap-2 text-[10px] sm:text-[11px] text-zinc-400 font-mono">
                      {Boolean(notification.data.serviceName) && (
                        <span className="rounded-lg bg-black/40 px-2.5 py-1 border border-white/5">
                          Serviço: <strong className="text-zinc-200">{String(notification.data.serviceName)}</strong>
                        </span>
                      )}
                      {Boolean(notification.data.planName) && (
                        <span className="rounded-lg bg-black/40 px-2.5 py-1 border border-white/5">
                          Plano: <strong className="text-amber-300">{String(notification.data.planName)}</strong>
                        </span>
                      )}
                      {notification.data.amount !== undefined && notification.data.amount !== null && (
                        <span className="rounded-lg bg-black/40 px-2.5 py-1 border border-white/5">
                          Valor: <strong className="text-emerald-300">R$ {Number(notification.data.amount).toFixed(2).replace(".", ",")}</strong>
                        </span>
                      )}
                      {Boolean(notification.data.clientName) && (
                        <span className="rounded-lg bg-black/40 px-2.5 py-1 border border-white/5">
                          Cliente: <strong className="text-zinc-200">{String(notification.data.clientName)}</strong>
                        </span>
                      )}
                      {Boolean(notification.data.paymentMethod) && (
                        <span className="rounded-lg bg-black/40 px-2.5 py-1 border border-white/5">
                          Método: <strong className="text-zinc-200">{String(notification.data.paymentMethod) === "mercadopago" || String(notification.data.paymentMethod) === "credit_card" ? "Cartão de Crédito" : "PIX"}</strong>
                        </span>
                      )}
                      {Boolean(notification.data.dueDate) && (
                        <span className="rounded-lg bg-black/40 px-2.5 py-1 border border-white/5">
                          Vencimento: <strong className="text-amber-300">{String(notification.data.dueDate)}</strong>
                        </span>
                      )}
                      {Boolean(notification.data.date) && (
                        <span className="rounded-lg bg-black/40 px-2.5 py-1 border border-white/5">
                          Data: <strong className="text-zinc-200">{String(notification.data.date)}</strong>
                        </span>
                      )}
                      {Boolean(notification.data.time) && (
                        <span className="rounded-lg bg-black/40 px-2.5 py-1 border border-white/5">
                          Horário: <strong className="text-zinc-200">{String(notification.data.time)}</strong>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Rodapé de Ações com Toque Ergonômico */}
                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={onClose}
                    className="text-zinc-400 hover:text-white h-11 sm:h-10 text-xs sm:text-sm"
                  >
                    <CheckCheck className="h-4 w-4 mr-1.5" />
                    Fechar
                  </Button>

                  <Button
                    type="button"
                    onClick={handleAction}
                    className={cn(
                      "h-11 sm:h-10 text-xs sm:text-sm font-semibold shadow-lg active:scale-[0.99] transition-all",
                      notification.category === "plan_cancellation_requested"
                        ? "bg-gradient-to-r from-rose-700 via-rose-600 to-rose-700 hover:from-rose-600 hover:to-rose-500 text-white shadow-rose-950/70"
                        : "bg-gradient-to-r from-army-600 via-army-500 to-army-600 hover:from-army-500 hover:to-army-400 text-white shadow-army-950/70"
                    )}
                  >
                    {notification.category === "plan_cancellation_requested"
                      ? "Gerenciar Recorrentistas / Cancelar"
                      : notification.category.startsWith("plan_")
                      ? "Ver no Painel de Planos"
                      : "Acessar no Portal"}
                    <ArrowRight className="h-4 w-4 ml-1.5" />
                  </Button>
                </div>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </ClientPortal>
  );
}

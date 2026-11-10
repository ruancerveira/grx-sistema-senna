"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  HelpCircle,
  LogOut,
  Phone,
  Radio,
  Scissors,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wifi,
  X,
} from "lucide-react";
import { STUDIO_NAME } from "@/lib/brand";
import { formatPhoneBR } from "@/lib/phone";
import {
  getPushPermissionState,
  sendTestPushNotification,
  subscribeToPushNotifications,
  unsubscribeFromPushNotifications,
} from "@/lib/push/client";
import { cn } from "@/lib/utils";
import { ClientPortal } from "@/components/ui/portal";
import type { RealtimeNotificationsResult } from "@/lib/notifications/use-realtime-notifications";

import type { Barber } from "@/lib/types";
import { postCustomerPreferredBarber } from "@/lib/store-remote";

interface CustomerProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  clientName: string;
  clientPhone: string;
  planName: string | null;
  quotaRemaining?: {
    cutsRemaining: number | null;
    beardsRemaining: number | null;
  } | null;
  onChangeNumber: () => void;
  realtime?: RealtimeNotificationsResult | null;
  preferredBarberId?: string | null;
  onUpdatePreferredBarber?: (barberId: string) => Promise<void>;
  barbers?: Barber[];
}

export function CustomerProfileModal({
  isOpen,
  onClose,
  clientName,
  clientPhone,
  planName,
  quotaRemaining,
  onChangeNumber,
  realtime,
  preferredBarberId,
  onUpdatePreferredBarber,
  barbers,
}: CustomerProfileModalProps): ReactNode {
  const [permissionState, setPermissionState] = useState<NotificationPermission>("default");
  const [pushLoading, setPushLoading] = useState<boolean>(false);
  const [testSuccess, setTestSuccess] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isIOS, setIsIOS] = useState<boolean>(false);
  const [copiedPhone, setCopiedPhone] = useState<boolean>(false);
  const [selectedBarberId, setSelectedBarberId] = useState<string>(preferredBarberId || "senna");
  const [barberLoading, setBarberLoading] = useState<boolean>(false);
  const [barberMessage, setBarberMessage] = useState<string | null>(null);

  const activeBarbers: Barber[] = useMemo(() => {
    if (barbers && barbers.length > 0) {
      return barbers.filter((b: Barber) => b.active);
    }
    return [{ id: "senna", name: "Caio Miranda", slug: "senna", active: true }];
  }, [barbers]);

  useEffect(() => {
    if (preferredBarberId) {
      setSelectedBarberId(preferredBarberId);
    }
  }, [preferredBarberId]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setPermissionState(getPushPermissionState());
      const userAgent = window.navigator.userAgent.toLowerCase();
      setIsIOS(/iphone|ipad|ipod/.test(userAgent));
    }
    setTestSuccess(null);
    setErrorMessage(null);
    setBarberMessage(null);
  }, [isOpen]);

  async function handleChooseBarber(newBarberId: string) {
    if (newBarberId === selectedBarberId && preferredBarberId === newBarberId) return;
    setBarberLoading(true);
    setBarberMessage(null);
    try {
      if (onUpdatePreferredBarber) {
        await onUpdatePreferredBarber(newBarberId);
      } else {
        await postCustomerPreferredBarber(clientPhone, newBarberId);
      }
      setSelectedBarberId(newBarberId);
      setBarberMessage("Barbeiro favorito atualizado!");
      setTimeout(() => setBarberMessage(null), 3000);
    } catch {
      setBarberMessage("Erro ao atualizar preferência.");
    } finally {
      setBarberLoading(false);
    }
  }

  async function handleTogglePush() {
    setPushLoading(true);
    setErrorMessage(null);
    setTestSuccess(null);

    if (permissionState === "granted") {
      await unsubscribeFromPushNotifications();
      setPermissionState("default");
      setPushLoading(false);
      return;
    }

    const result = await subscribeToPushNotifications("client", clientPhone);
    setPushLoading(false);

    if (result.success) {
      setPermissionState("granted");
      setTestSuccess("Notificações ativadas! Você receberá avisos dos seus cortes no seu smartphone.");
    } else {
      setErrorMessage(result.error || "Não foi possível ativar as notificações.");
    }
  }

  async function handleSendTestPush() {
    setPushLoading(true);
    setErrorMessage(null);
    setTestSuccess(null);

    const res = await sendTestPushNotification("client", clientPhone);
    setPushLoading(false);

    if (res.success) {
      setTestSuccess("Aviso enviado! Verifique a barra de notificações do seu celular.");
    } else {
      setErrorMessage(res.error || "Falha ao enviar notificação de teste.");
    }
  }

  function handleCopyPhone() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(clientPhone);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 2000);
    }
  }

  const isPushActive = permissionState === "granted";

  return (
    <ClientPortal>
      <AnimatePresence>
        {isOpen ? (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          {/* Backdrop Escuro Opaco — Impede transpassamento do sistema */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/90 backdrop-blur-md"
            onClick={onClose}
          />

          {/* Modal Container 100% Opaco */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            transition={{ type: "spring", stiffness: 400, damping: 32 }}
            className={cn(
              "relative z-10 w-full max-w-lg overflow-hidden rounded-[28px] my-auto",
              "border border-army-600/30 bg-[#090d0b] text-white shadow-[0_25px_80px_rgba(0,0,0,0.95),0_0_0_1px_rgba(255,255,255,0.06)]",
            )}
          >
            {/* Ambient Glow Sutil */}
            <div
              aria-hidden
              className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-army-600/10 blur-[80px]"
            />

            {/* Tactical Header Sólido */}
            <div className="flex items-center justify-between border-b border-army-900/50 bg-[#0d120f] px-6 py-3">
              <div className="flex items-center gap-2 font-mono text-[10px] tracking-wider uppercase text-zinc-400">
                <span className="flex h-1.5 w-1.5 rounded-full bg-army-400 shadow-[0_0_6px_rgba(148,171,98,0.8)] animate-pulse" />
                <span className="text-zinc-300 font-semibold">{STUDIO_NAME}</span>
                <span className="text-zinc-600">/</span>
                <span>PORTAL DO CLIENTE</span>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar modal"
                className="rounded-xl border border-white/10 bg-white/5 p-1.5 text-zinc-400 hover:border-army-500/30 hover:bg-white/10 hover:text-white transition-all active:scale-95"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 sm:p-7 space-y-6">
              {/* Card de Identificação VIP do Cliente */}
              <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#121b16] via-[#0e1612] to-[#080d0a] p-5 shadow-inner">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-army-500 via-army-700 to-ink-950 p-[1px] shadow-[0_0_20px_rgba(118,143,69,0.25)]">
                      <div className="flex h-full w-full items-center justify-center rounded-[15px] bg-[#0c120f]">
                        <span className="text-lg font-black tracking-tight text-army-300">
                          {clientName.trim() ? clientName.trim().charAt(0).toUpperCase() : "C"}
                        </span>
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-base font-bold text-white tracking-tight sm:text-lg">
                          {clientName.trim() || "Cliente Studio Senna"}
                        </h3>
                        {planName ? (
                          <span className="shrink-0 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-300 shadow-[0_0_8px_rgba(245,158,11,0.25)]">
                            VIP
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-1 flex items-center gap-2 text-xs text-zinc-400 font-mono">
                        <span>{formatPhoneBR(clientPhone) || clientPhone}</span>
                        <button
                          type="button"
                          onClick={handleCopyPhone}
                          title="Copiar número"
                          className="text-zinc-500 hover:text-white transition-colors"
                        >
                          {copiedPhone ? (
                            <Check className="h-3 w-3 text-army-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="hidden sm:block text-right">
                    <p className="font-mono text-[9px] uppercase tracking-wider text-zinc-500">Membro</p>
                    <p className="text-xs font-semibold text-zinc-300">
                      {planName ? "Assinante Ativo" : "Cliente Avulso"}
                    </p>
                  </div>
                </div>

                {/* Seção de Plano / Cota Restante se for Assinante */}
                {planName ? (
                  <div className="mt-4 rounded-xl border border-amber-500/25 bg-amber-950/20 p-3.5 backdrop-blur-sm">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Crown className="h-4 w-4 text-amber-400" />
                        <span className="text-xs font-bold text-amber-200">{planName}</span>
                      </div>
                      <span className="text-[10px] font-mono uppercase text-amber-400/80">Ciclo Vigente</span>
                    </div>

                    {quotaRemaining?.cutsRemaining !== undefined && quotaRemaining.cutsRemaining !== null ? (
                      <div className="mt-2.5">
                        <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
                          <span>Cortes restantes na assinatura:</span>
                          <strong className="text-amber-300 font-mono text-xs">
                            {quotaRemaining.cutsRemaining} corte{quotaRemaining.cutsRemaining !== 1 ? "s" : ""}
                          </strong>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-amber-500 to-amber-300 rounded-full"
                            style={{
                              width: `${Math.min(100, Math.max(15, (quotaRemaining.cutsRemaining / 4) * 100))}%`,
                            }}
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {/* Card de Barbeiro Favorito (apenas se houver mais de 1 barbeiro ativo) */}
              {activeBarbers.length > 1 && (
                <div className="relative overflow-hidden rounded-2xl border border-army-700/50 bg-gradient-to-br from-army-950/40 via-[#0e1310] to-[#080b09] p-5 shadow-[0_0_25px_rgba(118,143,69,0.08)]">
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-army-500/40 bg-army-500/15 text-army-300">
                        <Scissors className="h-4 w-4" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-white tracking-wide">
                          Barbeiro Favorito
                        </h4>
                        <p className="text-[11px] text-zinc-400">
                          Sua agenda e agendamentos serão priorizados para ele.
                        </p>
                      </div>
                    </div>
                    {barberLoading && (
                      <span className="text-[10px] font-mono text-army-400 animate-pulse">
                        Salvando...
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    {activeBarbers.map((b) => {
                      const isSelected = selectedBarberId === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          disabled={barberLoading}
                          onClick={() => void handleChooseBarber(b.id)}
                          className={cn(
                            "relative flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-all cursor-pointer active:scale-95",
                            isSelected
                              ? "border-army-500/80 bg-army-500/20 text-white shadow-[0_0_15px_rgba(118,143,69,0.25)] ring-1 ring-army-400/40"
                              : "border-white/10 bg-white/5 text-zinc-400 hover:border-white/20 hover:text-zinc-200 hover:bg-white/[0.08]"
                          )}
                        >
                          {isSelected && (
                            <div className="absolute top-2 right-2 flex h-4 w-4 items-center justify-center rounded-full bg-army-500 text-white">
                              <Check className="h-2.5 w-2.5" />
                            </div>
                          )}
                          <span className="text-xs font-bold tracking-tight">{b.name}</span>
                          <span className="mt-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                            {isSelected ? "Favorito Atual" : "Selecionar"}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {barberMessage && (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mt-3 flex items-center gap-2 rounded-lg bg-army-500/15 border border-army-500/30 p-2 text-xs font-medium text-army-300"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-army-400" />
                      <span>{barberMessage}</span>
                    </motion.div>
                  )}
                </div>
              )}

              {/* Card de Notificações no Celular do Cliente */}
              <div className="relative overflow-hidden rounded-2xl border border-army-700/50 bg-gradient-to-br from-army-950/40 via-[#0e1310] to-[#080b09] p-5 shadow-[0_0_25px_rgba(118,143,69,0.08)]">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-army-500/40 bg-army-500/15 text-army-300 shadow-[0_0_15px_rgba(118,143,69,0.2)]">
                      <Smartphone className="h-5 w-5" />
                      {isPushActive ? (
                        <span className="absolute -top-1 -right-1 flex h-3 w-3">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-army-400 opacity-75" />
                          <span className="relative inline-flex h-3 w-3 rounded-full bg-army-500" />
                        </span>
                      ) : null}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-white tracking-wide">
                          Alertas no Celular (Web Push)
                        </h4>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider",
                            isPushActive
                              ? "bg-army-500/20 text-army-300 border border-army-500/40"
                              : "bg-white/10 text-zinc-400 border border-white/10"
                          )}
                        >
                          {isPushActive ? "Ativo" : "Disponível"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-zinc-400 leading-relaxed max-w-sm">
                        Receba confirmações de cortes agendados e avisos se o horário for cancelado ou reagendado.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={pushLoading}
                    onClick={handleTogglePush}
                    className={cn(
                      "w-full sm:w-auto shrink-0 rounded-xl px-4 py-2.5 text-xs font-bold transition-all active:scale-95 cursor-pointer",
                      isPushActive
                        ? "border border-white/15 bg-white/5 text-zinc-300 hover:bg-rose-500/10 hover:border-rose-500/30 hover:text-rose-300"
                        : "bg-army-600 hover:bg-army-500 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15),0_4px_16px_rgba(58,71,38,0.4)] border border-army-500/40"
                    )}
                  >
                    {pushLoading
                      ? "Conectando..."
                      : isPushActive
                      ? "Desativar Alertas"
                      : "Ativar no Meu Celular"}
                  </button>
                </div>

                {isPushActive ? (
                  <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between border-t border-white/10 pt-3.5 gap-2">
                    <span className="flex items-center gap-1.5 font-mono text-[11px] text-army-400">
                      <Wifi className="h-3.5 w-3.5" />
                      Dispositivo vinculado e pronto para alertas
                    </span>

                    <button
                      type="button"
                      disabled={pushLoading}
                      onClick={handleSendTestPush}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-army-500/30 bg-army-500/10 px-3 py-1.5 text-xs font-semibold text-army-300 hover:bg-army-500/20 transition-all active:scale-95 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Testar no Meu Celular
                    </button>
                  </div>
                ) : null}

                {isIOS && !isPushActive ? (
                  <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2.5">
                    <HelpCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                    <div className="leading-relaxed">
                      <strong>Dica para iPhone:</strong> Toque no ícone de{" "}
                      <strong>Compartilhar</strong> no Safari e selecione{" "}
                      <strong>Adicionar à Tela de Início</strong> para habilitar as notificações push na tela de bloqueio.
                    </div>
                  </div>
                ) : null}

                {testSuccess ? (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-3 flex items-center gap-2 rounded-lg bg-army-500/15 border border-army-500/30 p-2 text-xs font-medium text-army-300"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-army-400" />
                    <span>{testSuccess}</span>
                  </motion.div>
                ) : null}

                {errorMessage ? (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-3 rounded-lg bg-rose-500/15 border border-rose-500/30 p-2 text-xs text-rose-300"
                  >
                    {errorMessage}
                  </motion.div>
                ) : null}
              </div>

              {/* Rodapé / Troca de Sessão */}
              <div className="flex items-center justify-between border-t border-white/10 pt-4">
                <div className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-500">
                  <ShieldCheck className="h-3.5 w-3.5 text-army-400" />
                  <span>Acesso Seguro via Telefone</span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onChangeNumber();
                  }}
                  className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-300 hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-300 transition-all active:scale-95"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Trocar Número
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      ) : null}
      </AnimatePresence>
    </ClientPortal>
  );
}

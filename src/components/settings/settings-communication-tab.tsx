"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Globe,
  HelpCircle,
  Megaphone,
  Pencil,
  Radio,
  Search,
  Send,
  SendHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  User,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import {
  getPushPermissionState,
  sendTestPushNotification,
  subscribeToPushNotifications,
  unsubscribeFromPushNotifications,
} from "@/lib/push/client";
import { useBarberStore } from "@/lib/store";
import type { AppNotification } from "@/lib/notifications/types";
import type { RealtimeNotificationsResult } from "@/lib/notifications/use-realtime-notifications";
import { cn } from "@/lib/utils";

interface SettingsCommunicationTabProps {
  realtime: RealtimeNotificationsResult;
}

export function SettingsCommunicationTab({
  realtime,
}: SettingsCommunicationTabProps): ReactNode {
  const session = useBarberStore((s) => s.session);
  const clients = useBarberStore((s) => s.clients);

  const [permissionState, setPermissionState] = useState<NotificationPermission>("default");
  const [pushLoading, setPushLoading] = useState<boolean>(false);
  const [testSuccess, setTestSuccess] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isIOS, setIsIOS] = useState<boolean>(false);

  // Estados de Lembretes & Anti-No-Show
  const [remindersLoading, setRemindersLoading] = useState<boolean>(false);
  const [remindersFeedback, setRemindersFeedback] = useState<string | null>(null);

  // Estados de Publicação de Comunicados
  const [showBroadcastBox, setShowBroadcastBox] = useState<boolean>(false);
  const [recipientMode, setRecipientMode] = useState<"all" | "specific">("all");
  const [selectedClientPhones, setSelectedClientPhones] = useState<string[]>([]);
  const [clientSearch, setClientSearch] = useState<string>("");
  const [broadcastTitle, setBroadcastTitle] = useState<string>("");
  const [broadcastBody, setBroadcastBody] = useState<string>("");
  const [broadcastLoading, setBroadcastLoading] = useState<boolean>(false);
  const [broadcastFeedback, setBroadcastFeedback] = useState<string | null>(null);

  // Estados da Lista de Comunicados Postados
  const [postedNotifications, setPostedNotifications] = useState<AppNotification[]>([]);
  const [loadingPosted, setLoadingPosted] = useState<boolean>(true);
  const [postedSearch, setPostedSearch] = useState<string>("");

  // Modais de Edição e Exclusão
  const [editingNotification, setEditingNotification] = useState<AppNotification | null>(null);
  const [editTitle, setEditTitle] = useState<string>("");
  const [editBody, setEditBody] = useState<string>("");
  const [editLoading, setEditLoading] = useState<boolean>(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [deletingNotification, setDeletingNotification] = useState<AppNotification | null>(null);
  const [deleteLoading, setDeleteLoading] = useState<boolean>(false);

  const { preferences, updatePreferences, connected } = realtime;

  useEffect(() => {
    if (typeof window !== "undefined") {
      setPermissionState(getPushPermissionState());
      const ua = window.navigator.userAgent.toLowerCase();
      setIsIOS(/iphone|ipad|ipod/.test(ua));
    }
    void fetchPostedNotifications();
  }, []);

  async function fetchPostedNotifications() {
    setLoadingPosted(true);
    try {
      const res = await fetch("/api/notifications?mode=manage");
      if (!res.ok) return;
      const data = (await res.json()) as { notifications: AppNotification[] };
      if (data.notifications) {
        setPostedNotifications(data.notifications);
      }
    } catch (err) {
      console.error("Erro ao carregar comunicados:", err);
    } finally {
      setLoadingPosted(false);
    }
  }

  async function handleTogglePush() {
    setPushLoading(true);
    setErrorMessage(null);
    setTestSuccess(null);

    const email = session?.email || "gestor@studiosenna.com.br";

    if (permissionState === "granted" && preferences.pushEnabled) {
      await unsubscribeFromPushNotifications();
      updatePreferences({ pushEnabled: false });
      setPushLoading(false);
      return;
    }

    const result = await subscribeToPushNotifications("manager", email);
    setPushLoading(false);

    if (result.success) {
      setPermissionState("granted");
      updatePreferences({ pushEnabled: true });
      setTestSuccess("Aparelho conectado com sucesso! As notificações estão ativas no seu dispositivo.");
    } else {
      setErrorMessage(result.error || "Não foi possível ativar as notificações.");
    }
  }

  async function handleSendTestPush() {
    setPushLoading(true);
    setErrorMessage(null);
    setTestSuccess(null);

    const email = session?.email || "gestor@studiosenna.com.br";
    const res = await sendTestPushNotification("manager", email);
    setPushLoading(false);

    if (res.success) {
      setTestSuccess("Ping enviado! Verifique a barra de notificações do seu celular.");
    } else {
      setErrorMessage(res.error || "Falha ao enviar notificação de teste.");
    }
  }

  async function handleDispatchReminders() {
    setRemindersLoading(true);
    setRemindersFeedback(null);
    try {
      const res = await fetch("/api/notifications/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remind" }),
      });
      const data = (await res.json()) as {
        success: boolean;
        tomorrowRemindersSent?: number;
        todayRemindersSent?: number;
      };
      if (data.success) {
        setRemindersFeedback(
          `Varredura concluída: ${data.tomorrowRemindersSent ?? 0} lembrete(s) para amanhã (D-1) e ${
            data.todayRemindersSent ?? 0
          } para hoje (D-0).`
        );
        void fetchPostedNotifications();
      } else {
        setRemindersFeedback("Não foi possível processar a varredura.");
      }
    } catch {
      setRemindersFeedback("Falha na comunicação com o servidor.");
    } finally {
      setRemindersLoading(false);
    }
  }

  async function handlePostNotification() {
    if (!broadcastTitle.trim() || !broadcastBody.trim()) {
      setBroadcastFeedback("Informe o título e a mensagem antes de disparar.");
      return;
    }

    if (recipientMode === "specific" && selectedClientPhones.length === 0) {
      setBroadcastFeedback("Selecione pelo menos um cliente para enviar.");
      return;
    }

    setBroadcastLoading(true);
    setBroadcastFeedback(null);
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: broadcastTitle.trim(),
          body: broadcastBody.trim(),
          category: "system",
          recipientMode,
          recipientIds: recipientMode === "specific" ? selectedClientPhones : undefined,
        }),
      });

      const data = (await res.json()) as {
        success?: boolean;
        dispatchedCount?: number;
        targetCount?: number;
        error?: string;
      };

      if (data.success) {
        setBroadcastFeedback(
          recipientMode === "all"
            ? `Transmitido com sucesso para todos os clientes!`
            : `Enviado com sucesso para ${data.targetCount ?? selectedClientPhones.length} cliente(s)!`
        );
        setBroadcastTitle("");
        setBroadcastBody("");
        setSelectedClientPhones([]);
        void fetchPostedNotifications();
      } else {
        setBroadcastFeedback(data.error || "Falha ao postar comunicado.");
      }
    } catch {
      setBroadcastFeedback("Erro de conexão com o servidor.");
    } finally {
      setBroadcastLoading(false);
    }
  }

  function handleOpenEdit(notif: AppNotification) {
    setEditingNotification(notif);
    setEditTitle(notif.title);
    setEditBody(notif.body);
    setEditError(null);
  }

  async function handleSaveEdit() {
    if (!editingNotification) return;
    if (!editTitle.trim() || !editBody.trim()) {
      setEditError("Título e mensagem são obrigatórios.");
      return;
    }

    setEditLoading(true);
    setEditError(null);
    try {
      const res = await fetch("/api/notifications", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingNotification.id,
          title: editTitle.trim(),
          body: editBody.trim(),
        }),
      });

      if (res.ok) {
        setEditingNotification(null);
        void fetchPostedNotifications();
      } else {
        const data = (await res.json()) as { error?: string };
        setEditError(data.error || "Erro ao salvar alterações.");
      }
    } catch {
      setEditError("Erro de comunicação com o servidor.");
    } finally {
      setEditLoading(false);
    }
  }

  async function handleDeleteNotification() {
    if (!deletingNotification) return;

    setDeleteLoading(true);
    try {
      const res = await fetch(`/api/notifications?id=${deletingNotification.id}`, {
        method: "DELETE",
      });

      if (res.ok) {
        setDeletingNotification(null);
        void fetchPostedNotifications();
      }
    } catch (err) {
      console.error("Erro ao deletar:", err);
    } finally {
      setDeleteLoading(false);
    }
  }

  // Filtragem de clientes para seleção
  const filteredClients = useMemo(() => {
    const term = clientSearch.trim().toLowerCase();
    if (!term) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(term) ||
        (c.phone && c.phone.includes(term))
    );
  }, [clients, clientSearch]);

  function toggleClientPhone(phone: string) {
    setSelectedClientPhones((prev) =>
      prev.includes(phone) ? prev.filter((p) => p !== phone) : [...prev, phone]
    );
  }

  function toggleSelectAllClients() {
    if (selectedClientPhones.length === filteredClients.length) {
      setSelectedClientPhones([]);
    } else {
      setSelectedClientPhones(filteredClients.map((c) => c.phone).filter(Boolean));
    }
  }

  // Filtragem dos comunicados postados
  const filteredPosted = useMemo(() => {
    const term = postedSearch.trim().toLowerCase();
    if (!term) return postedNotifications;
    return postedNotifications.filter(
      (n) =>
        n.title.toLowerCase().includes(term) ||
        n.body.toLowerCase().includes(term) ||
        n.recipientId.toLowerCase().includes(term)
    );
  }, [postedNotifications, postedSearch]);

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

  function getClientNameByPhone(phone: string): string | null {
    const normalized = phone.replace(/\D/g, "");
    const match = clients.find((c) => {
      const cNorm = (c.phone || "").replace(/\D/g, "");
      return cNorm === normalized || (cNorm.length >= 10 && normalized.endsWith(cNorm.slice(-9)));
    });
    return match ? match.name : null;
  }

  const isPushActive = permissionState === "granted" && preferences.pushEnabled;

  return (
    <div className="space-y-6">
      {/* HUD Cards Informativos */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="p-4 bg-ink-900/60 border-white/10">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Web Push Gestor
            </span>
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                isPushActive
                  ? "bg-army-400 shadow-[0_0_8px_rgba(148,171,98,0.8)] animate-pulse"
                  : "bg-zinc-600"
              )}
            />
          </div>
          <p className="mt-2 text-xl font-bold text-white font-mono">
            {isPushActive ? "Ativo no Aparelho" : "Desconectado"}
          </p>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            {isPushActive ? "Notificações na tela de bloqueio" : "Ative para receber avisos instantâneos"}
          </p>
        </Card>

        <Card className="p-4 bg-ink-900/60 border-white/10">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Realtime Supabase
            </span>
            <Radio
              className={cn(
                "h-3.5 w-3.5",
                connected ? "text-army-400 animate-pulse" : "text-amber-500"
              )}
            />
          </div>
          <p className="mt-2 text-xl font-bold text-white font-mono">
            {connected ? "Ao Vivo E2E" : "Conectando..."}
          </p>
          <p className="text-[11px] text-zinc-400 mt-0.5">Canal de baixa latência militar</p>
        </Card>

        <Card className="p-4 bg-ink-900/60 border-white/10">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Comunicados Ativos
            </span>
            <Megaphone className="h-3.5 w-3.5 text-army-400" />
          </div>
          <p className="mt-2 text-xl font-bold text-white font-mono">
            {postedNotifications.length}
          </p>
          <p className="text-[11px] text-zinc-400 mt-0.5">Postagens e avisos no sistema</p>
        </Card>
      </div>

      {/* Seção 1: Web Push no Aparelho */}
      <div className="relative overflow-hidden rounded-2xl border border-army-700/40 bg-gradient-to-br from-army-950/30 via-[#0e1310] to-[#080b09] p-5 sm:p-6 shadow-[0_0_25px_rgba(118,143,69,0.08)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-army-500/40 bg-army-500/15 text-army-300">
              <Smartphone className="h-6 w-6" />
              {isPushActive ? (
                <span className="absolute -top-1 -right-1 flex h-3 w-3">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-army-400 opacity-75" />
                  <span className="relative inline-flex h-3 w-3 rounded-full bg-army-500" />
                </span>
              ) : null}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white tracking-wide">
                  Ativação de Notificações no Celular
                </h3>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider",
                    isPushActive
                      ? "bg-army-500/20 text-army-300 border border-army-500/40 shadow-[0_0_8px_rgba(148,171,98,0.3)]"
                      : "bg-white/10 text-zinc-400 border border-white/10"
                  )}
                >
                  {isPushActive ? "Ativo" : "Inativo"}
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-1 max-w-xl">
                Receba agendamentos, cancelamentos e lembretes instantaneamente na barra do seu sistema, mesmo com o navegador fechado.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            {permissionState === "granted" ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pushLoading}
                onClick={handleSendTestPush}
                className="flex-1 sm:flex-initial border-army-500/30 bg-army-500/10 text-army-300 hover:bg-army-500/20"
              >
                <Send className="h-3.5 w-3.5 mr-1.5" />
                Testar Ping
              </Button>
            ) : null}

            <Button
              type="button"
              disabled={pushLoading}
              onClick={handleTogglePush}
              className={cn(
                "flex-1 sm:flex-initial text-xs font-bold transition-all",
                isPushActive
                  ? "border border-white/15 bg-white/5 text-zinc-300 hover:bg-rose-500/10 hover:border-rose-500/30 hover:text-rose-300"
                  : "bg-army-600 hover:bg-army-500 text-white shadow-[0_4px_16px_rgba(58,71,38,0.4)] border border-army-500/40"
              )}
            >
              {pushLoading
                ? "Conectando..."
                : isPushActive
                ? "Desativar Alertas"
                : "Ativar no Aparelho"}
            </Button>
          </div>
        </div>

        {isIOS && permissionState !== "granted" ? (
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-center gap-2.5">
            <HelpCircle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              <strong>Dica no iOS (iPhone):</strong> Toque em <strong>Compartilhar</strong> no Safari e selecione <strong>Adicionar à Tela de Início</strong> para habilitar o recebimento de notificações Push.
            </span>
          </div>
        ) : null}

        {testSuccess ? (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 flex items-center gap-2 rounded-xl bg-army-500/15 border border-army-500/30 p-3 text-xs font-medium text-army-300"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-army-400" />
            <span>{testSuccess}</span>
          </motion.div>
        ) : null}

        {errorMessage ? (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs text-rose-300"
          >
            {errorMessage}
          </motion.div>
        ) : null}
      </div>

      {/* Seção 2: Publicador de Comunicados & Lembretes Anti-Faltas */}
      <div className="rounded-2xl border border-white/10 bg-[#080c09] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-army-500/20 text-army-300 border border-army-500/30">
              <Megaphone className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                  Postar & Transmitir Mensagens
                </h3>
                <span className="flex h-1.5 w-1.5 rounded-full bg-army-400 animate-pulse" />
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Envie avisos, lembretes ou comunicados para todos os clientes ou para clientes selecionados.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={remindersLoading}
              onClick={handleDispatchReminders}
              className="border-army-500/30 hover:border-army-500/50 hover:bg-army-950/40 text-xs"
            >
              <SendHorizontal className="h-3.5 w-3.5 mr-1.5 text-army-400" />
              <span>{remindersLoading ? "Varrendo..." : "Disparar Lembretes D-1 e D-0"}</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowBroadcastBox(!showBroadcastBox)}
              className={cn(
                "border-white/10 hover:border-army-500/40 text-xs",
                showBroadcastBox && "bg-army-950/50 border-army-500/50 text-white"
              )}
            >
              <Megaphone className="h-3.5 w-3.5 mr-1.5 text-army-400" />
              <span>{showBroadcastBox ? "Ocultar Formulário" : "Criar Nova Mensagem"}</span>
              {showBroadcastBox ? (
                <ChevronUp className="h-3.5 w-3.5 ml-1 text-zinc-400" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 ml-1 text-zinc-400" />
              )}
            </Button>
          </div>
        </div>

        {remindersFeedback ? (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl bg-army-500/10 border border-army-500/30 p-3 text-xs text-army-300 flex items-center gap-2"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-army-400" />
            <span>{remindersFeedback}</span>
          </motion.div>
        ) : null}

        {/* Formulário Expandível de Nova Mensagem */}
        <AnimatePresence>
          {showBroadcastBox ? (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden space-y-4 pt-4 border-t border-white/10"
            >
              {/* Seleção de Destinatário */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-army-400" />
                  Destinatários da Mensagem:
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRecipientMode("all")}
                    className={cn(
                      "flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold border transition-all cursor-pointer",
                      recipientMode === "all"
                        ? "border-army-500 bg-army-950/40 text-white shadow-[0_0_12px_rgba(71,87,43,0.3)]"
                        : "border-white/10 bg-white/[0.02] text-zinc-400 hover:text-white"
                    )}
                  >
                    <Globe className="h-3.5 w-3.5 text-army-400" />
                    <span>Todos os Clientes (Transmissão Global)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRecipientMode("specific")}
                    className={cn(
                      "flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold border transition-all cursor-pointer",
                      recipientMode === "specific"
                        ? "border-army-500 bg-army-950/40 text-white shadow-[0_0_12px_rgba(71,87,43,0.3)]"
                        : "border-white/10 bg-white/[0.02] text-zinc-400 hover:text-white"
                    )}
                  >
                    <User className="h-3.5 w-3.5 text-army-400" />
                    <span>Clientes Específicos ({selectedClientPhones.length} selecionado{selectedClientPhones.length !== 1 ? "s" : ""})</span>
                  </button>
                </div>

                {/* Caixa de Seleção de Clientes Específicos */}
                {recipientMode === "specific" && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-xl border border-white/10 bg-black/40 p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="relative flex-1">
                        <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                        <input
                          type="text"
                          value={clientSearch}
                          onChange={(e) => setClientSearch(e.target.value)}
                          placeholder="Buscar cliente por nome ou telefone..."
                          className="w-full rounded-lg border border-white/10 bg-black/50 pl-8 pr-2.5 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-army-500/50"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={toggleSelectAllClients}
                        className="text-xs h-8 shrink-0"
                      >
                        {selectedClientPhones.length === filteredClients.length
                          ? "Desmarcar Todos"
                          : "Selecionar Todos"}
                      </Button>
                    </div>

                    <div className="max-h-44 overflow-y-auto space-y-1 pr-1 scrollbar-thin">
                      {filteredClients.length === 0 ? (
                        <p className="text-xs text-zinc-500 py-2 text-center">
                          Nenhum cliente encontrado.
                        </p>
                      ) : (
                        filteredClients.map((client) => {
                          const phone = client.phone || "";
                          const isSelected = selectedClientPhones.includes(phone);

                          return (
                            <label
                              key={client.id}
                              className={cn(
                                "flex items-center justify-between p-2 rounded-lg border text-xs cursor-pointer transition-colors",
                                isSelected
                                  ? "border-army-500/50 bg-army-950/30 text-white"
                                  : "border-white/5 bg-white/[0.02] text-zinc-300 hover:bg-white/5"
                              )}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleClientPhone(phone)}
                                  className="rounded border-white/20 bg-black/40 text-army-500 focus:ring-army-400 h-3.5 w-3.5"
                                />
                                <span className="font-semibold truncate">{client.name}</span>
                              </div>
                              <span className="text-[11px] font-mono text-zinc-400 shrink-0">
                                {phone || "Sem telefone"}
                              </span>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </motion.div>
                )}
              </div>

              {/* Modelos rápidos */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-zinc-400 font-mono">Modelos:</span>
                <button
                  type="button"
                  onClick={() => {
                    setBroadcastTitle("💎 Planos VIP Studio Senna");
                    setBroadcastBody("Cortes ilimitados e prioridade na agenda. Assine pelo portal!");
                  }}
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-zinc-300 hover:border-army-500/40 hover:text-white transition-all active:scale-95"
                >
                  💎 Planos VIP
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBroadcastTitle("⚡ Vagas Disponíveis Hoje");
                    setBroadcastBody("Horários livres na grade para você alinhar o corte hoje!");
                  }}
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-zinc-300 hover:border-army-500/40 hover:text-white transition-all active:scale-95"
                >
                  ⚡ Vagas Hoje
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBroadcastTitle("🔥 Condição Especial");
                    setBroadcastBody("Garanta seu horário com antecedência e aproveite o atendimento exclusivo.");
                  }}
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-zinc-300 hover:border-army-500/40 hover:text-white transition-all active:scale-95"
                >
                  🔥 Promoção
                </button>
              </div>

              {/* Campos do Comunicado */}
              <div className="space-y-3">
                <input
                  type="text"
                  value={broadcastTitle}
                  onChange={(e) => setBroadcastTitle(e.target.value)}
                  placeholder="Título do comunicado (ex: Horários especiais de feriado)"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-army-500/50 focus:outline-none focus:ring-1 focus:ring-army-500/50"
                />
                <textarea
                  value={broadcastBody}
                  onChange={(e) => setBroadcastBody(e.target.value)}
                  rows={3}
                  placeholder="Conteúdo completo do aviso para os clientes..."
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-army-500/50 focus:outline-none focus:ring-1 focus:ring-army-500/50 resize-none"
                />
              </div>

              {broadcastFeedback ? (
                <p className="text-xs text-army-300 bg-army-950/40 border border-army-500/30 rounded-xl p-3">
                  {broadcastFeedback}
                </p>
              ) : null}

              <div className="flex justify-end">
                <Button
                  type="button"
                  disabled={
                    broadcastLoading ||
                    !broadcastTitle.trim() ||
                    !broadcastBody.trim() ||
                    (recipientMode === "specific" && selectedClientPhones.length === 0)
                  }
                  onClick={handlePostNotification}
                  className="bg-army-600 hover:bg-army-500 text-white font-bold text-xs"
                >
                  {broadcastLoading
                    ? "Transmitindo..."
                    : recipientMode === "all"
                    ? "Disparar para Todos os Clientes"
                    : `Disparar para ${selectedClientPhones.length} Selecionado(s)`}
                </Button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Seção 3: Lista de Comunicados & Mensagens Postadas (Com Editar e Excluir) */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-army-400" />
              Histórico de Mensagens & Comunicados
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Visualize, edite ou apague da existência comunicados que foram emitidos no sistema.
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="search"
              placeholder="Buscar comunicados..."
              value={postedSearch}
              onChange={(e) => setPostedSearch(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-black/40 pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-army-500/50"
            />
          </div>
        </div>

        {loadingPosted ? (
          <div className="flex items-center justify-center p-12 text-zinc-500 text-xs font-mono">
            Carregando comunicados do sistema...
          </div>
        ) : filteredPosted.length === 0 ? (
          <EmptyState
            icon={Megaphone}
            title="Nenhum comunicado encontrado"
            description="Não há avisos recentes registrados no sistema com os critérios de busca."
          />
        ) : (
          <div className="space-y-2.5">
            {filteredPosted.map((notif) => {
              const isBroadcast = notif.recipientId === "*" || notif.recipientType === "all";
              const clientName = !isBroadcast ? getClientNameByPhone(notif.recipientId) : null;

              return (
                <div
                  key={notif.id}
                  className="group rounded-2xl border border-white/10 bg-[#080c09] p-4 sm:p-5 transition-all hover:border-army-500/30 hover:bg-white/[0.02]"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {isBroadcast ? (
                          <span className="rounded-md border border-army-500/30 bg-army-500/10 px-2 py-0.5 text-[9px] font-mono font-bold uppercase text-army-300 flex items-center gap-1">
                            <Globe className="h-2.5 w-2.5" />
                            Todos os Clientes
                          </span>
                        ) : (
                          <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[9px] font-mono font-bold uppercase text-amber-300 flex items-center gap-1">
                            <User className="h-2.5 w-2.5" />
                            {clientName ? `${clientName} (${notif.recipientId})` : notif.recipientId}
                          </span>
                        )}

                        <span className="flex items-center gap-1 text-[11px] font-mono text-zinc-500">
                          <Clock className="h-3 w-3" />
                          {formatTime(notif.createdAt)}
                        </span>
                      </div>

                      <h4 className="text-sm font-bold text-white tracking-wide break-words">
                        {notif.title}
                      </h4>
                      <p className="text-xs text-zinc-300 leading-relaxed break-words whitespace-pre-line">
                        {notif.body}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-start pt-2 sm:pt-0">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenEdit(notif)}
                        className="h-8 text-xs border-white/10 hover:border-army-500/40 hover:text-white"
                      >
                        <Pencil className="h-3.5 w-3.5 mr-1 text-army-400" />
                        Editar
                      </Button>

                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => setDeletingNotification(notif)}
                        className="h-8 text-xs"
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1" />
                        Apagar
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Seção 4: Preferências de Áudio & Alertas */}
      <div className="space-y-3 pt-2">
        <h4 className="font-mono text-[11px] uppercase tracking-wider text-zinc-400 px-1">
          Preferências de Alerta & Comportamento
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Toggle: Sons de Alerta */}
          <div
            onClick={() => updatePreferences({ soundEnabled: !preferences.soundEnabled })}
            className={cn(
              "flex items-center justify-between rounded-2xl border p-4 cursor-pointer transition-all",
              preferences.soundEnabled
                ? "border-army-600/40 bg-army-950/20 text-white"
                : "border-white/10 bg-white/[0.02] text-zinc-400 hover:border-white/15"
            )}
          >
            <div className="flex items-center gap-3 min-w-0">
              {preferences.soundEnabled ? (
                <Volume2 className="h-5 w-5 text-army-400 shrink-0" />
              ) : (
                <VolumeX className="h-5 w-5 text-zinc-500 shrink-0" />
              )}
              <div>
                <p className="text-xs font-semibold">Sons de Notificação</p>
                <p className="text-[11px] text-zinc-400">Feedback sonoro ao receber agendamentos</p>
              </div>
            </div>

            <div
              className={cn(
                "h-5 w-9 rounded-full transition-colors relative flex items-center p-0.5",
                preferences.soundEnabled ? "bg-army-500" : "bg-white/15"
              )}
            >
              <motion.div
                animate={{ x: preferences.soundEnabled ? 16 : 0 }}
                className="h-4 w-4 rounded-full bg-white shadow-sm"
              />
            </div>
          </div>

          {/* Toggle: Insights da IA Axon */}
          <div
            onClick={() =>
              updatePreferences({ notifyAiInsights: !preferences.notifyAiInsights })
            }
            className={cn(
              "flex items-center justify-between rounded-2xl border p-4 cursor-pointer transition-all",
              preferences.notifyAiInsights
                ? "border-army-600/40 bg-army-950/20 text-white"
                : "border-white/10 bg-white/[0.02] text-zinc-400 hover:border-white/15"
            )}
          >
            <div className="flex items-center gap-3 min-w-0">
              <Sparkles
                className={cn(
                  "h-5 w-5 shrink-0",
                  preferences.notifyAiInsights ? "text-amber-400" : "text-zinc-500"
                )}
              />
              <div>
                <p className="text-xs font-semibold">Alertas da IA Axon</p>
                <p className="text-[11px] text-zinc-400">Notificar quando a IA detectar anomalias ou insights</p>
              </div>
            </div>

            <div
              className={cn(
                "h-5 w-9 rounded-full transition-colors relative flex items-center p-0.5",
                preferences.notifyAiInsights ? "bg-army-500" : "bg-white/15"
              )}
            >
              <motion.div
                animate={{ x: preferences.notifyAiInsights ? 16 : 0 }}
                className="h-4 w-4 rounded-full bg-white shadow-sm"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Modal: Editar Comunicado */}
      <Modal
        open={Boolean(editingNotification)}
        title="Editar Comunicado"
        onClose={() => setEditingNotification(null)}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <p className="text-xs text-zinc-400">
            Atualize o título e a mensagem deste comunicado. A alteração será sincronizada no sistema.
          </p>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1">
                Título
              </label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white focus:outline-none focus:border-army-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1">
                Mensagem
              </label>
              <textarea
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                rows={4}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white focus:outline-none focus:border-army-500 resize-none"
              />
            </div>
          </div>

          {editError && (
            <p className="text-xs text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded-lg p-2">
              {editError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setEditingNotification(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={editLoading}
              onClick={handleSaveEdit}
            >
              {editLoading ? "Salvando..." : "Salvar Alterações"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal: Excluir Comunicado Permanentemente */}
      <Modal
        open={Boolean(deletingNotification)}
        title="⚠️ Apagar Comunicado do Sistema"
        onClose={() => setDeletingNotification(null)}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-950/30 p-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
            <div className="text-xs text-red-300">
              <p className="font-semibold">Exclusão Permanente</p>
              <p className="mt-1 text-red-400/80">
                Este comunicado será removido permanentemente da base de dados. Nenhum cliente verá mais esta mensagem no portal.
              </p>
            </div>
          </div>

          {deletingNotification && (
            <div className="rounded-xl border border-white/10 bg-black/40 p-3 space-y-1">
              <p className="text-xs font-bold text-white">{deletingNotification.title}</p>
              <p className="text-xs text-zinc-400 line-clamp-2">{deletingNotification.body}</p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setDeletingNotification(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={deleteLoading}
              onClick={handleDeleteNotification}
            >
              {deleteLoading ? "Apagando..." : "Sim, Apagar Definitivamente"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

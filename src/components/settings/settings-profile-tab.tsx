"use client";

import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera,
  Check,
  CheckCircle2,
  Lock,
  LogOut,
  Save,
  ShieldCheck,
  Store,
  Trash2,
  Upload,
  User,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { STUDIO_NAME } from "@/lib/brand";
import { useBarberStore } from "@/lib/store";
import type { RealtimeNotificationsResult } from "@/lib/notifications/use-realtime-notifications";
import { cn } from "@/lib/utils";

interface SettingsProfileTabProps {
  realtime?: RealtimeNotificationsResult;
}

export function SettingsProfileTab({}: SettingsProfileTabProps): ReactNode {
  const router = useRouter();
  const session = useBarberStore((s) => s.session);
  const logout = useBarberStore((s) => s.logout);
  const updateSessionProfile = useBarberStore((s) => s.updateSessionProfile);

  // Estados dos campos do formulário
  const [name, setName] = useState<string>(session?.name ?? "Caio Miranda");
  const [phone, setPhone] = useState<string>(session?.phone ?? "");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(session?.avatarUrl ?? null);
  const [studioName, setStudioName] = useState<string>(STUDIO_NAME);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Estados de controle de interface
  const [saving, setSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmLogout, setConfirmLogout] = useState<boolean>(false);
  const [loggingOut, setLoggingOut] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Carrega configurações iniciais da API ao montar
  useEffect(() => {
    async function loadProfile() {
      try {
        const res = await fetch("/api/staff/profile");
        if (!res.ok) return;
        const data = await res.json();
        if (data.managerName) setName(data.managerName);
        if (data.managerPhone) setPhone(data.managerPhone);
        if (data.managerAvatarUrl) setAvatarUrl(data.managerAvatarUrl);
        if (data.studioName) setStudioName(data.studioName);
        if (typeof data.soundEnabled === "boolean") setSoundEnabled(data.soundEnabled);

        // Atualiza a store global para sincronizar cabeçalhos e menu
        updateSessionProfile({
          name: data.managerName || session?.name,
          avatarUrl: data.managerAvatarUrl || session?.avatarUrl,
          phone: data.managerPhone || session?.phone,
        });
      } catch (err) {
        console.warn("Falha ao carregar perfil do gestor:", err);
      }
    }

    void loadProfile();
  }, [updateSessionProfile, session?.name, session?.avatarUrl, session?.phone]);

  // Processamento e compressão da foto de perfil
  function handleImageUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setErrorMessage("Por favor, selecione um arquivo de imagem válido (JPG, PNG ou WEBP).");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_SIZE = 360;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_SIZE) {
            height = Math.round((height * MAX_SIZE) / width);
            width = MAX_SIZE;
          }
        } else {
          if (height > MAX_SIZE) {
            width = Math.round((width * MAX_SIZE) / height);
            height = MAX_SIZE;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.drawImage(img, 0, 0, width, height);
        const compressedBase64 = canvas.toDataURL("image/webp", 0.85);

        setAvatarUrl(compressedBase64);
        setErrorMessage(null);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  }

  function handleRemovePhoto() {
    setAvatarUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleSaveProfile(e?: React.FormEvent) {
    if (e) e.preventDefault();

    if (!name.trim()) {
      setErrorMessage("O nome do gestor não pode ficar em branco.");
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    setSaveSuccess(false);

    try {
      const res = await fetch("/api/staff/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim() || null,
          avatarUrl: avatarUrl || null,
          studioName: studioName.trim() || STUDIO_NAME,
          soundEnabled,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        setErrorMessage(data.error || "Não foi possível salvar as alterações.");
        return;
      }

      // Sincroniza estado na store Zustand
      updateSessionProfile({
        name: name.trim(),
        avatarUrl: avatarUrl || null,
        phone: phone.trim() || null,
      });

      // Puxa o estado atualizado do servidor para atualizar todos os componentes
      void useBarberStore.getState().pullStaffState(true);

      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch {
      setErrorMessage("Erro de conexão ao salvar os dados.");
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      router.replace("/login");
    } catch {
      setLoggingOut(false);
    }
  }

  const initials = name
    .trim()
    .split(/\s+/)
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() || "G";

  return (
    <div className="space-y-6 max-w-5xl">
      {/* =========================================================================
          PAINEL DE IDENTIDADE PRINCIPAL DO USUÁRIO GESTOR
      ========================================================================= */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#090d0b] p-6 sm:p-8 shadow-xl">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-army-600/10 blur-[80px]"
        />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            {/* Foto de Perfil / Avatar Interativo */}
            <div className="relative group self-start sm:self-center">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/jpg"
                onChange={handleImageUpload}
                className="hidden"
                id="avatar-file-input"
              />

              <div className="relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-army-500/40 bg-gradient-to-br from-army-950 via-[#0e1411] to-black shadow-lg">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={name}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <span className="text-3xl font-extrabold tracking-tight text-army-300 font-mono">
                    {initials}
                  </span>
                )}

                {/* Overlay de Edição ao Hover */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Alterar foto de perfil"
                  className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 opacity-0 transition-opacity duration-200 group-hover:opacity-100 cursor-pointer backdrop-blur-[2px]"
                >
                  <Camera className="h-6 w-6 text-white" />
                  <span className="text-[10px] font-semibold text-zinc-200 mt-1">Alterar</span>
                </button>
              </div>

              {/* Selo de Administrador Ativo */}
              <div
                title="Conta verificada e ativa"
                className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-army-500 text-white shadow-md ring-2 ring-[#090d0b]"
              >
                <Check className="h-3.5 w-3.5 stroke-[3]" />
              </div>
            </div>

            {/* Hierarquia Visual Corrigida: Nome Principal + E-mail Subtítulo */}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white truncate">
                  {name || "Gestor Geral"}
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-army-500/30 bg-army-500/10 px-2.5 py-0.5 text-xs font-semibold text-army-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {session?.role === "barbeiro" ? "Profissional" : "Administrador"}
                </span>
              </div>

              {/* Subtítulo: E-mail menor e discreto */}
              <p className="mt-1 text-sm text-zinc-400 font-normal">
                {session?.email ?? "caiomiranda979@gmail.com"}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-army-400" />
                  <span>Unidade: <strong>{studioName}</strong></span>
                </span>
                {phone && (
                  <>
                    <span>•</span>
                    <span>Contato: <strong>{phone}</strong></span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Ações de Foto Rápidas no Header */}
          <div className="flex sm:flex-col items-center sm:items-end gap-2 shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              className="text-xs border-white/10 hover:border-army-500/40"
            >
              <Upload className="h-3.5 w-3.5 mr-1.5 text-army-400" />
              {avatarUrl ? "Trocar Foto" : "Adicionar Foto"}
            </Button>

            {avatarUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleRemovePhoto}
                className="text-xs text-zinc-400 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1 text-rose-500/70" />
                Remover Foto
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Feedbacks Visuais de Salvamento */}
      <AnimatePresence>
        {saveSuccess && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="flex items-center gap-3 rounded-xl border border-army-500/40 bg-army-950/40 p-4 text-xs font-medium text-army-300 shadow-sm"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0 text-army-400" />
            <span>Perfil atualizado com sucesso! As alterações já estão sincronizadas em todo o sistema.</span>
          </motion.div>
        )}

        {errorMessage && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-xs text-rose-300 shadow-sm"
          >
            {errorMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {/* =========================================================================
          FORMULÁRIO DE EDIÇÃO DE DADOS PESSOAIS & CONTA
      ========================================================================= */}
      <form onSubmit={handleSaveProfile} className="space-y-6">
        <Card className="p-6 bg-[#080c09] border-white/10 space-y-5">
          <div className="border-b border-white/5 pb-4">
            <h2 className="text-base font-bold text-white tracking-wide flex items-center gap-2">
              <User className="h-4 w-4 text-army-400" />
              Informações Pessoais & Acesso
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Personalize seu nome de exibição no sistema e seus dados corporativos de contato.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Nome Completo */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-300 block">
                {session?.role === "barbeiro" ? "Nome Completo do Profissional" : "Nome Completo do Gestor"}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={session?.role === "barbeiro" ? "Ex.: Will Senna" : "Ex.: Caio Miranda"}
                required
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-zinc-500 focus:border-army-500/60 focus:outline-none focus:ring-1 focus:ring-army-500/50"
              />
            </div>

            {/* Telefone / WhatsApp */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-300 block">
                Telefone / WhatsApp de Contato
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ex.: (11) 99999-9999"
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-zinc-500 focus:border-army-500/60 focus:outline-none focus:ring-1 focus:ring-army-500/50"
              />
            </div>

            {/* E-mail Cadastrado */}
            <div className="space-y-1.5 sm:col-span-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-zinc-300 block">
                  {session?.role === "barbeiro" ? "E-mail de Acesso do Profissional" : "E-mail de Login Corporativo"}
                </label>
                <span className="text-[11px] text-zinc-400 font-mono">
                  {session?.role === "barbeiro" ? "Credencial do Barbeiro" : "Credencial Master"}
                </span>
              </div>
              <input
                type="email"
                value={session?.email ?? "caiomiranda979@gmail.com"}
                disabled
                className="w-full rounded-xl border border-white/5 bg-white/[0.03] px-3.5 py-2.5 text-xs sm:text-sm text-zinc-400 cursor-not-allowed font-mono"
              />
              <p className="text-[11px] text-zinc-400">
                {session?.role === "barbeiro"
                  ? "E-mail oficial associado ao seu perfil de atendimento na barbearia."
                  : "O e-mail de login é a chave mestre de autenticação configurada no servidor."}
              </p>
            </div>
          </div>
        </Card>

        {/* =========================================================================
            PREFERÊNCIAS DA UNIDADE & BARBEARIA
        ========================================================================= */}
        <Card className="p-6 bg-[#080c09] border-white/10 space-y-5">
          <div className="border-b border-white/5 pb-4">
            <h2 className="text-base font-bold text-white tracking-wide flex items-center gap-2">
              <Store className="h-4 w-4 text-army-400" />
              Preferências do Estabelecimento & Sistema
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Ajustes de identidade da barbearia e comportamento de avisos na rotina diária.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Nome da Barbearia */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-300 block">
                Nome da Barbearia / Estúdio
              </label>
              <input
                type="text"
                value={studioName}
                disabled={session?.role === "barbeiro"}
                onChange={(e) => setStudioName(e.target.value)}
                placeholder="Studio Senna"
                className={cn(
                  "w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-zinc-500 focus:border-army-500/60 focus:outline-none focus:ring-1 focus:ring-army-500/50",
                  session?.role === "barbeiro" && "bg-white/[0.03] text-zinc-400 cursor-not-allowed border-white/5",
                )}
              />
              {session?.role === "barbeiro" && (
                <p className="text-[10px] text-zinc-500">
                  Gerenciado exclusivamente pelo administrador geral da barbearia.
                </p>
              )}
            </div>

            {/* Alerta Sonoro */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-300 block">
                Alertas Sonoros no Painel
              </label>
              <button
                type="button"
                onClick={() => setSoundEnabled(!soundEnabled)}
                className={cn(
                  "w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs transition-colors cursor-pointer",
                  soundEnabled
                    ? "border-army-500/40 bg-army-950/30 text-white"
                    : "border-white/10 bg-black/40 text-zinc-400 hover:text-white"
                )}
              >
                <div className="flex items-center gap-2">
                  {soundEnabled ? (
                    <Volume2 className="h-4 w-4 text-army-400" />
                  ) : (
                    <VolumeX className="h-4 w-4 text-zinc-500" />
                  )}
                  <span>{soundEnabled ? "Som Ativado para Novos Cortes" : "Silencioso (Mudo)"}</span>
                </div>
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    soundEnabled ? "bg-army-400 shadow-[0_0_8px_rgba(118,143,69,0.8)]" : "bg-zinc-600"
                  )}
                />
              </button>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              variant="primary"
              disabled={saving}
              className="w-full sm:w-auto font-bold text-xs flex items-center justify-center gap-2"
            >
              {saving ? (
                <span>Salvando Dados...</span>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  <span>Salvar Alterações</span>
                </>
              )}
            </Button>
          </div>
        </Card>
      </form>

      {/* =========================================================================
          SESSÃO & SEGURANÇA (LOGOUT CORPORATIVO)
      ========================================================================= */}
      <Card className="p-6 bg-[#080c09] border-white/10 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-white tracking-wide flex items-center gap-2">
              <Lock className="h-4 w-4 text-army-400" />
              Sessão Ativa & Segurança
            </h3>
            <p className="text-xs text-zinc-400">
              Sua sessão está autenticada com cookies seguros e assinatura criptográfica.
            </p>
          </div>

          <div>
            {!confirmLogout ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setConfirmLogout(true)}
                className="border-rose-500/30 text-rose-300 hover:bg-rose-500/10 hover:border-rose-500/50 text-xs w-full sm:w-auto"
              >
                <LogOut className="h-3.5 w-3.5 mr-1.5" />
                Encerrar Sessão
              </Button>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-2">
                <span className="text-xs text-rose-200">Deseja realmente sair?</span>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  disabled={loggingOut}
                  onClick={handleLogout}
                  className="h-8 text-xs font-bold"
                >
                  {loggingOut ? "Saindo..." : "Sim, Sair"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmLogout(false)}
                  className="h-8 text-xs text-zinc-400 hover:text-white"
                >
                  Cancelar
                </Button>
              </div>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}

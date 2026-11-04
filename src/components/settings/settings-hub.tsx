"use client";

import { useMemo, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Database,
  ShieldCheck,
  Smartphone,
  UserCheck,
  CreditCard,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { SettingsCommunicationTab } from "@/components/settings/settings-communication-tab";
import { SettingsProfileTab } from "@/components/settings/settings-profile-tab";
import { SettingsBackupTab } from "@/components/settings/settings-backup-tab";
import { SettingsFeesTab } from "@/components/settings/settings-fees-tab";
import { AuditView } from "@/components/audit/audit-view";
import { useBarberStore } from "@/lib/store";
import { useRealtimeNotifications } from "@/lib/notifications/use-realtime-notifications";
import type { RealtimeNotificationsResult } from "@/lib/notifications/use-realtime-notifications";
import { cn } from "@/lib/utils";

export type SettingsTabId = "perfil" | "ativacao" | "taxas" | "backup" | "auditoria";

interface SettingsTabConfig {
  id: SettingsTabId;
  label: string;
  badge?: string;
  icon: LucideIcon;
  description: string;
}

const SETTINGS_TABS: readonly SettingsTabConfig[] = [
  {
    id: "perfil",
    label: "Perfil & Conta",
    icon: UserCheck,
    description: "Identificação do gestor, foto de perfil, dados de acesso e segurança da conta.",
  },
  {
    id: "taxas",
    label: "Taxas (Gateways)",
    icon: CreditCard,
    description: "Configuração de taxas de pagamento (Pix, Débito, Crédito).",
  },
  {
    id: "ativacao",
    label: "Notificações & Avisos",
    icon: Smartphone,
    description: "Configuração de Web Push no celular, lembretes automáticos e transmissão de comunicados.",
  },
  {
    id: "backup",
    label: "Backup & Dados",
    icon: Database,
    description: "Exportação de segurança do banco de dados, histórico de agendamentos e restauração de snapshots.",
  },
  {
    id: "auditoria",
    label: "Auditoria do Sistema",
    icon: ShieldCheck,
    description: "Registro imutável de todas as ações operacionais, alterações e acessos.",
  },
] as const;

interface SettingsHubProps {
  realtime?: RealtimeNotificationsResult;
}

export function SettingsHub({
  realtime: propRealtime,
}: SettingsHubProps): ReactNode {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const session = useBarberStore((s) => s.session);

  const hookRealtime = useRealtimeNotifications("manager", session?.email || "caiomiranda979@gmail.com");
  const realtime = propRealtime ?? hookRealtime;

  const visibleTabs = SETTINGS_TABS;

  const activeTab = useMemo<SettingsTabId>(() => {
    const tabParam = searchParams.get("tab") as SettingsTabId | null;
    if (tabParam && visibleTabs.some((t) => t.id === tabParam)) {
      return tabParam;
    }
    return "perfil";
  }, [searchParams, visibleTabs]);

  function handleTabChange(newTab: SettingsTabId) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", newTab);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Configurações & Governança"
        description="Painel de perfil, canais de comunicação, automações, auditoria e preferências do gestor."
      />

      {/* Barra Superior de Sub-Abas */}
      <div className="overflow-x-auto pb-1 scrollbar-none">
        <div className="flex items-center gap-2 border-b border-army-900/40 pb-3 min-w-max">
          {visibleTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={cn(
                  "relative flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all active:scale-95 cursor-pointer",
                  isActive
                    ? "text-white shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]"
                )}
              >
                {isActive ? (
                  <motion.div
                    layoutId="settings-tab-active-pill"
                    className="absolute inset-0 rounded-xl bg-army-600/30 border border-army-500/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_0_16px_rgba(71,87,43,0.3)]"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  />
                ) : null}

                <Icon
                  className={cn(
                    "relative h-4 w-4 transition-colors",
                    isActive ? "text-army-400" : "text-zinc-500"
                  )}
                />
                <span className="relative">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Conteúdo Dinâmico da Aba Ativa */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="min-h-[400px]"
        >
          {activeTab === "perfil" && (
            <SettingsProfileTab realtime={realtime} />
          )}

          {activeTab === "taxas" && (
            <SettingsFeesTab />
          )}

          {activeTab === "ativacao" && (
            <SettingsCommunicationTab realtime={realtime} />
          )}

          {activeTab === "backup" && (
            <SettingsBackupTab />
          )}

          {activeTab === "auditoria" && (
            <div className="rounded-2xl border border-white/10 bg-[#080c09] p-4 sm:p-6">
              <AuditView />
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

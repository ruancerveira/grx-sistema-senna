"use client";

import { useMemo, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  KeyRound,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { useBarberStore } from "@/lib/store";
import type { AuditAction, AuditEntity } from "@/lib/types";
import { formatTimestamp } from "@/lib/utils";

const ACTION_META: Record<AuditAction, { label: string; icon: LucideIcon; tone: "army" | "info" | "danger" | "success" | "warning" | "neutral" }> = {
  criar: { label: "Criação", icon: Plus, tone: "success" },
  editar: { label: "Edição", icon: Pencil, tone: "info" },
  excluir: { label: "Exclusão", icon: Trash2, tone: "danger" },
  vender: { label: "Venda", icon: ShoppingCart, tone: "army" },
  login: { label: "Login", icon: KeyRound, tone: "neutral" },
  logout: { label: "Logout", icon: KeyRound, tone: "neutral" },
};

const ENTITY_LABEL: Record<AuditEntity, string> = {
  cliente: "Cliente",
  plano: "Plano",
  agendamento: "Agendamento",
  produto: "Produto",
  venda: "Venda",
  despesa: "Despesa",
  servico: "Serviço",
  sessao: "Sessão",
  agenda_closure: "Fechamento de agenda",
  settings: "Configurações",
};

type ActionFilter = AuditAction | "todas";

export function AuditView(): ReactNode {
  const audit = useBarberStore((s) => s.audit);
  const resetDemoData = useBarberStore((s) => s.resetDemoData);
  const clearAuditOnly = useBarberStore((s) => s.clearAuditOnly);

  const [filter, setFilter] = useState<ActionFilter>("todas");
  const [search, setSearch] = useState<string>("");
  const [confirmClearAudit, setConfirmClearAudit] = useState<boolean>(false);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [resetConfirmText, setResetConfirmText] = useState<string>("");

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return audit.filter((entry) => {
      if (filter !== "todas" && entry.action !== filter) return false;
      if (term === "") return true;
      return (
        entry.details.toLowerCase().includes(term) ||
        entry.actor.toLowerCase().includes(term) ||
        ENTITY_LABEL[entry.entity].toLowerCase().includes(term)
      );
    });
  }, [audit, filter, search]);

  const isResetConfirmed = resetConfirmText.trim().toLowerCase() === "confirmar";

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-white tracking-tight">
            Trilha de Auditoria & Governança
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Histórico cronológico de cada ação executada no sistema: quem fez o quê e quando.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setConfirmClearAudit(true)} className="text-xs">
            <Trash2 className="h-3.5 w-3.5 mr-1" />
            Limpar auditoria
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setConfirmReset(true)} className="text-xs border-white/10 hover:border-red-500/40 hover:text-red-300">
            <RotateCcw className="h-3.5 w-3.5 mr-1" />
            Limpar dados operacionais
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="search"
            placeholder="Buscar na auditoria…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-full rounded-xl border border-white/10 bg-black/40 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 transition-colors hover:border-white/20 focus:border-army-500 focus:outline-none focus:ring-1 focus:ring-army-500"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full scrollbar-none">
          {(["todas", "criar", "editar", "excluir", "vender", "login", "logout"] as const).map(
            (action) => (
              <button
                key={action}
                type="button"
                onClick={() => setFilter(action)}
                className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-all duration-150 active:scale-95 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-army-400 cursor-pointer ${
                  filter === action
                    ? "border-army-600 bg-army-800/60 text-white"
                    : "border-white/10 bg-white/[0.03] text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                }`}
              >
                {action === "todas" ? "Todas" : ACTION_META[action].label}
              </button>
            ),
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="Nenhum registro encontrado"
          description="Ajuste os filtros ou realize ações no sistema para gerar a trilha de auditoria."
        />
      ) : (
        <Card className="overflow-hidden border-white/10 bg-black/30">
          <motion.ul
            initial="hidden"
            animate="visible"
            variants={{ visible: { transition: { staggerChildren: 0.02 } } }}
            className="divide-y divide-white/5"
          >
            {filtered.map((entry) => {
              const meta = ACTION_META[entry.action];
              return (
                <motion.li
                  key={entry.id}
                  variants={{ hidden: { opacity: 0, x: -10 }, visible: { opacity: 1, x: 0 } }}
                  transition={{ type: "spring", stiffness: 340, damping: 30 }}
                  className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-white/[0.02]"
                >
                  <div className="mt-0.5 rounded-lg border border-white/10 bg-white/[0.03] p-2 text-army-400 shrink-0">
                    <meta.icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm text-zinc-200 break-words">{entry.details}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-500 font-mono">
                      {entry.actor} · {formatTimestamp(entry.timestamp)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    <span className="text-[9px] uppercase tracking-wider text-zinc-500 font-mono">
                      {ENTITY_LABEL[entry.entity]}
                    </span>
                  </div>
                </motion.li>
              );
            })}
          </motion.ul>
        </Card>
      )}

      {/* Modal: Limpar APENAS auditoria */}
      <Modal
        open={confirmClearAudit}
        title="Limpar trilha de auditoria"
        onClose={() => setConfirmClearAudit(false)}
        maxWidth="max-w-sm"
      >
        <p className="text-xs text-zinc-400">
          Remove apenas os registros de auditoria. Clientes, agendamentos, estoque, vendas e despesas
          permanecem intactos.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setConfirmClearAudit(false)}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              void clearAuditOnly();
              setConfirmClearAudit(false);
            }}
          >
            <Trash2 className="h-3.5 w-3.5 mr-1" />
            Limpar auditoria
          </Button>
        </div>
      </Modal>

      {/* Modal: Limpar dados operacionais */}
      <Modal
        open={confirmReset}
        title="⚠️ Limpar dados operacionais"
        onClose={() => { setConfirmReset(false); setResetConfirmText(""); }}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-950/30 p-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
            <div className="text-xs text-red-300">
              <p className="font-semibold">Ação irreversível</p>
              <p className="mt-1 text-red-400/80">
                Apaga <strong>clientes, agenda, estoque, vendas e despesas</strong>. Planos, serviços
                e a trilha de auditoria são preservados. Um backup é criado automaticamente na lixeira do banco.
              </p>
            </div>
          </div>
          <div>
            <label htmlFor="reset-confirm" className="block text-xs font-medium text-zinc-400 mb-1.5">
              Digite <span className="font-mono text-red-400">confirmar</span> para prosseguir
            </label>
            <input
              id="reset-confirm"
              type="text"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder="confirmar"
              className="h-9 w-full rounded-xl border border-white/10 bg-ink-900/80 px-3 text-xs text-zinc-100 placeholder:text-zinc-600 transition-colors hover:border-white/20 focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500"
              autoComplete="off"
            />
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => { setConfirmReset(false); setResetConfirmText(""); }}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={!isResetConfirmed}
            onClick={() => {
              void resetDemoData();
              setConfirmReset(false);
              setResetConfirmText("");
            }}
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1" />
            Limpar dados operacionais
          </Button>
        </div>
      </Modal>
    </div>
  );
}

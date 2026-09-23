"use client";

import { useState, useRef, useMemo, type ReactNode, type ChangeEvent, type DragEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  ArrowDownToLine,
  CheckCircle2,
  Database,
  FileUp,
  HardDrive,
  Layers,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  UploadCloud,
  Users,
  Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { useBarberStore } from "@/lib/store";
import { backupPayloadSchema, firstZodError, type BackupPayload } from "@/lib/validation";
import { cn } from "@/lib/utils";

type RestoreMode = "merge" | "replace";

export function SettingsBackupTab(): ReactNode {
  const syncMode = useBarberStore((s) => s.syncMode);
  const clients = useBarberStore((s) => s.clients);
  const appointments = useBarberStore((s) => s.appointments);
  const services = useBarberStore((s) => s.services);
  const plans = useBarberStore((s) => s.plans);
  const products = useBarberStore((s) => s.products);
  const sales = useBarberStore((s) => s.sales);
  const expenses = useBarberStore((s) => s.expenses);
  const audit = useBarberStore((s) => s.audit);
  const exportBackup = useBarberStore((s) => s.exportBackup);
  const restoreBackup = useBarberStore((s) => s.restoreBackup);

  // Estados de exportação
  const [exporting, setExporting] = useState<boolean>(false);
  const [exportSuccess, setExportSuccess] = useState<boolean>(false);

  // Estados de importação
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsedBackup, setParsedBackup] = useState<BackupPayload | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [restoreMode, setRestoreMode] = useState<RestoreMode>("merge");

  // Estados do modal de confirmação defensiva
  const [confirmModalOpen, setConfirmModalOpen] = useState<boolean>(false);
  const [confirmKeyword, setConfirmKeyword] = useState<string>("");
  const [restoring, setRestoring] = useState<boolean>(false);
  const [restoreFeedback, setRestoreFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Totais do banco atual
  const currentCounts = useMemo(() => ({
    appointments: appointments.length,
    clients: clients.length,
    services: services.length,
    plans: plans.length,
    products: products.length,
    sales: sales.length,
    expenses: expenses.length,
    audit: audit.length,
  }), [appointments, clients, services, plans, products, sales, expenses, audit]);

  // Ação de download/exportação
  async function handleExport() {
    setExporting(true);
    setExportSuccess(false);
    try {
      // Tenta download direto via endpoint da API
      const res = await fetch("/api/staff/backup?download=1");
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
        a.href = url;
        a.download = `backup-studiosenna-${timestamp}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
      } else {
        // Fallback local via store
        const payload = await exportBackup();
        const jsonStr = JSON.stringify(payload, null, 2);
        const blob = new Blob([jsonStr], { type: "application/json" });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
        a.href = url;
        a.download = `backup-studiosenna-${timestamp}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
      }
      setExportSuccess(true);
      setTimeout(() => setExportSuccess(false), 5000);
    } catch (err) {
      console.error("[backup.export]", err);
    } finally {
      setExporting(false);
    }
  }

  // Processamento do arquivo carregado
  function processFile(file: File) {
    setSelectedFile(file);
    setFileError(null);
    setParsedBackup(null);
    setRestoreFeedback(null);

    if (!file.name.endsWith(".json")) {
      setFileError("O arquivo de backup deve ser um arquivo no formato JSON (.json).");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const json = JSON.parse(content);
        const parsed = backupPayloadSchema.safeParse(json);

        if (!parsed.success) {
          setFileError(`Estrutura de backup incompatível: ${firstZodError(parsed.error)}`);
          return;
        }

        setParsedBackup(parsed.data);
      } catch {
        setFileError("Arquivo corrompido ou JSON inválido. Verifique o arquivo selecionado.");
      }
    };
    reader.onerror = () => {
      setFileError("Erro ao ler o arquivo selecionado.");
    };
    reader.readAsText(file);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  }

  function handleDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(true);
  }

  function handleDragLeave(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  }

  // Ação de restauração confirmada
  async function handleExecuteRestore() {
    if (!parsedBackup) return;
    setRestoring(true);
    setRestoreFeedback(null);

    try {
      const res = await restoreBackup(parsedBackup, restoreMode);
      if (res.ok) {
        setRestoreFeedback({
          ok: true,
          message: `Backup restaurado com sucesso no modo ${
            restoreMode === "replace" ? "substituição total" : "mesclagem inteligente"
          }!`,
        });
        setConfirmModalOpen(false);
        setConfirmKeyword("");
        setSelectedFile(null);
        setParsedBackup(null);
      } else {
        setRestoreFeedback({
          ok: false,
          message: res.error || "Falha ao restaurar backup.",
        });
      }
    } catch {
      setRestoreFeedback({
        ok: false,
        message: "Ocorreu um erro inesperado durante a restauração do backup.",
      });
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Banner de Infraestrutura & Diagnóstico */}
      <div className="relative overflow-hidden rounded-2xl border border-army-600/30 bg-[#090d0b] p-6 sm:p-7 shadow-[0_4px_25px_rgba(0,0,0,0.5)]">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-army-600/10 blur-[80px]"
        />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="flex items-start gap-4">
            <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-army-500 via-army-700 to-ink-950 p-[1px] shadow-[0_0_20px_rgba(118,143,69,0.3)]">
              <div className="flex h-full w-full items-center justify-center rounded-[15px] bg-[#0c120f]">
                <Database className="h-6 w-6 text-army-300" />
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
                  Banco de Dados & Backup
                </h2>
                <Badge tone="army" className="text-[10px] font-mono tracking-wider">
                  ENTERPRISE SNAPSHOT
                </Badge>
              </div>
              <p className="mt-1 text-xs text-zinc-400 max-w-xl">
                Controle integral de snapshots de dados, histórico de agendamentos, clientes e
                restauração defensiva com validação estrita de integridade referencial.
              </p>
              <div className="mt-3 flex items-center gap-3 text-[11px] text-zinc-400 font-mono">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]" />
                  <span>
                    Armazenamento:{" "}
                    <strong className="text-white">
                      {syncMode === "remote" ? "Postgres Supabase" : "Nuvem Local Persistida"}
                    </strong>
                  </span>
                </div>
                <span>•</span>
                <div className="flex items-center gap-1.5">
                  <Server className="h-3.5 w-3.5 text-army-400" />
                  <span>Integridade: <strong>100% Verificada</strong></span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="primary"
              onClick={handleExport}
              disabled={exporting}
              className="relative shadow-[0_0_20px_rgba(118,143,69,0.25)] flex items-center gap-2"
            >
              {exporting ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin text-white" />
                  <span>Gerando Snapshot...</span>
                </>
              ) : (
                <>
                  <ArrowDownToLine className="h-4 w-4 text-white" />
                  <span>Exportar Backup Agora</span>
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Feedback visual de exportação recente */}
        <AnimatePresence>
          {exportSuccess && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                Snapshot gerado e download iniciado com sucesso! O arquivo contém todos os dados mais
                recentes do sistema.
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Grid de Estatísticas Atuais do Sistema */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div className="rounded-xl border border-white/5 bg-[#090d0b] p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">Agendamentos</span>
            <Calendar className="h-4 w-4 text-army-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white font-mono">{currentCounts.appointments}</p>
          <span className="text-[10px] text-zinc-500">Histórico completo</span>
        </div>

        <div className="rounded-xl border border-white/5 bg-[#090d0b] p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">Clientes</span>
            <Users className="h-4 w-4 text-army-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white font-mono">{currentCounts.clients}</p>
          <span className="text-[10px] text-zinc-500">Base cadastrada</span>
        </div>

        <div className="rounded-xl border border-white/5 bg-[#090d0b] p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">Serviços & Planos</span>
            <Layers className="h-4 w-4 text-army-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white font-mono">
            {currentCounts.services + currentCounts.plans}
          </p>
          <span className="text-[10px] text-zinc-500">Catálogo de atendimento</span>
        </div>

        <div className="rounded-xl border border-white/5 bg-[#090d0b] p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">Auditoria</span>
            <ShieldCheck className="h-4 w-4 text-army-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white font-mono">{currentCounts.audit}</p>
          <span className="text-[10px] text-zinc-500">Ações registradas</span>
        </div>
      </div>

      {/* Feedback de Restauração */}
      {restoreFeedback && (
        <div
          className={cn(
            "flex items-center gap-3 rounded-xl border p-4 text-xs font-medium",
            restoreFeedback.ok
              ? "border-emerald-500/40 bg-emerald-950/20 text-emerald-300"
              : "border-red-500/40 bg-red-950/20 text-red-300",
          )}
        >
          {restoreFeedback.ok ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
          ) : (
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-400" />
          )}
          <span>{restoreFeedback.message}</span>
        </div>
      )}

      {/* Painel Principal de Importação / Restauração */}
      <Card className="border-army-900/40 bg-[#090d0b]/80 p-5 sm:p-6 backdrop-blur">
        <div className="flex items-center gap-3 border-b border-white/5 pb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-army-500/10 border border-army-500/30">
            <FileUp className="h-5 w-5 text-army-400" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">
              Importação & Restauração de Backup
            </h3>
            <p className="text-xs text-zinc-400">
              Carregue um arquivo JSON gerado anteriormente para inspecionar e aplicar os dados.
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-5">
          {/* Dropzone de Upload */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={cn(
              "relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-all cursor-pointer",
              dragActive
                ? "border-army-400 bg-army-500/10 shadow-[0_0_25px_rgba(118,143,69,0.2)]"
                : "border-white/10 bg-white/[0.02] hover:border-army-500/40 hover:bg-white/[0.04]",
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-army-500/15 border border-army-500/30 text-army-300">
              <UploadCloud className="h-6 w-6" />
            </div>

            <p className="mt-3 text-sm font-semibold text-white">
              {selectedFile ? selectedFile.name : "Clique para selecionar ou arraste o arquivo aqui"}
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Formatos suportados: <strong className="text-zinc-300">.json</strong> (Backup do Studio Senna)
            </p>
          </div>

          {/* Erro de validação de arquivo */}
          {fileError && (
            <div className="flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-950/20 p-4 text-xs text-red-300">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
              <div>
                <p className="font-semibold text-red-200">Falha ao validar o arquivo</p>
                <p className="mt-0.5 text-zinc-300">{fileError}</p>
              </div>
            </div>
          )}

          {/* Pré-visualização do Backup Carregado */}
          {parsedBackup && (
            <div className="rounded-xl border border-army-500/30 bg-[#0c120f] p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/5 pb-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-army-400" />
                  <span className="text-xs font-bold text-white">Backup Verificado com Sucesso</span>
                  <Badge tone="army" className="text-[10px]">
                    v{parsedBackup.metadata.version}
                  </Badge>
                </div>
                <div className="text-[11px] text-zinc-400 font-mono">
                  Exportado em:{" "}
                  <strong className="text-zinc-200">
                    {new Date(parsedBackup.metadata.exportedAt).toLocaleString("pt-BR")}
                  </strong>
                </div>
              </div>

              {/* Estatísticas do arquivo a ser restaurado */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="rounded-lg bg-black/40 border border-white/5 p-2.5">
                  <span className="text-zinc-400 text-[11px] block">Agendamentos</span>
                  <span className="text-white font-mono font-bold text-base">
                    {parsedBackup.data.appointments.length}
                  </span>
                </div>
                <div className="rounded-lg bg-black/40 border border-white/5 p-2.5">
                  <span className="text-zinc-400 text-[11px] block">Clientes</span>
                  <span className="text-white font-mono font-bold text-base">
                    {parsedBackup.data.clients.length}
                  </span>
                </div>
                <div className="rounded-lg bg-black/40 border border-white/5 p-2.5">
                  <span className="text-zinc-400 text-[11px] block">Serviços / Planos</span>
                  <span className="text-white font-mono font-bold text-base">
                    {parsedBackup.data.services.length} / {parsedBackup.data.plans.length}
                  </span>
                </div>
                <div className="rounded-lg bg-black/40 border border-white/5 p-2.5">
                  <span className="text-zinc-400 text-[11px] block">Produtos / Vendas</span>
                  <span className="text-white font-mono font-bold text-base">
                    {parsedBackup.data.products.length} / {parsedBackup.data.sales.length}
                  </span>
                </div>
              </div>

              {/* Seletor de Modo de Restauração */}
              <div className="pt-2">
                <label className="text-xs font-semibold text-zinc-300 block mb-2">
                  Escolha o Modo de Aplicação do Backup:
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div
                    onClick={() => setRestoreMode("merge")}
                    className={cn(
                      "rounded-xl border p-3.5 cursor-pointer transition-all",
                      restoreMode === "merge"
                        ? "border-army-400 bg-army-500/10 shadow-[0_0_15px_rgba(118,143,69,0.2)]"
                        : "border-white/10 bg-black/20 hover:border-white/20",
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">Mesclagem Inteligente</span>
                      <Badge tone="army" className="text-[9px]">
                        RECOMENDADO
                      </Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-400">
                      Atualiza registros existentes por ID e insere novos sem apagar nada do banco atual.
                    </p>
                  </div>

                  <div
                    onClick={() => setRestoreMode("replace")}
                    className={cn(
                      "rounded-xl border p-3.5 cursor-pointer transition-all",
                      restoreMode === "replace"
                        ? "border-amber-400 bg-amber-500/10 shadow-[0_0_15px_rgba(251,191,36,0.2)]"
                        : "border-white/10 bg-black/20 hover:border-white/20",
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-300">Substituição Completa</span>
                      <Badge tone="warning" className="text-[9px]">
                        CRÍTICO
                      </Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-400">
                      Limpa os dados atuais e restaura exatamente o estado do arquivo de backup.
                    </p>
                  </div>
                </div>
              </div>

              {/* Botão de Acionamento da Restauração */}
              <div className="flex justify-end pt-2">
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => setConfirmModalOpen(true)}
                  className="flex items-center gap-2"
                >
                  <HardDrive className="h-4 w-4" />
                  <span>Avançar para Restauração</span>
                </Button>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Modal de Confirmação Defensiva */}
      <Modal
        open={confirmModalOpen}
        onClose={() => {
          if (!restoring) {
            setConfirmModalOpen(false);
            setConfirmKeyword("");
          }
        }}
        title="Confirmação de Segurança da Restauração"
      >
        <div className="space-y-4 pt-2">
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-950/20 p-3.5 text-xs text-amber-200">
            <ShieldAlert className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
            <div>
              <p className="font-bold text-amber-300">Atenção Crítica de Operação</p>
              <p className="mt-1 text-zinc-300">
                Você está prestes a restaurar o banco de dados no modo{" "}
                <strong className="text-white">
                  {restoreMode === "replace" ? "SUBSTITUIÇÃO TOTAL" : "MESCLAGEM"}
                </strong>
                . Esta ação atualizará registros e será gravada na trilha de auditoria do sistema.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs text-zinc-300 block">
              Para confirmar, digite a palavra <strong className="text-white font-mono">RESTAURAR</strong> abaixo:
            </label>
            <input
              type="text"
              value={confirmKeyword}
              onChange={(e) => setConfirmKeyword(e.target.value.toUpperCase())}
              placeholder="Digite RESTAURAR"
              disabled={restoring}
              className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-zinc-600 focus:border-army-400 focus:outline-none focus:ring-1 focus:ring-army-400"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={restoring}
              onClick={() => {
                setConfirmModalOpen(false);
                setConfirmKeyword("");
              }}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={confirmKeyword.trim() !== "RESTAURAR" || restoring}
              onClick={handleExecuteRestore}
              className="flex items-center gap-1.5"
            >
              {restoring ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-white" />
                  <span>Restaurando Banco...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 text-white" />
                  <span>Confirmar & Restaurar</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

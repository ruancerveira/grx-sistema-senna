"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { motion } from "framer-motion";
import {
  CalendarPlus,
  CheckCircle2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Users,
  WalletCards,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SelectField, TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { useBarberStore } from "@/lib/store";
import type { Client } from "@/lib/types";
import {
  clientSchema,
  firstZodError,
  type ClientInput,
} from "@/lib/validation";
import {
  redirectToCheckout,
  startMercadoPagoCheckout,
} from "@/lib/mercadopago/client";
import { formatBRL, formatISODate } from "@/lib/utils";
import {
  ToggleValuesButton,
  CurrencyDisplay,
  useMaskedBRL,
} from "@/components/ui/values-visibility";

interface ClientFormState {
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  planId: string;
  defaultPrice: string;
  customCuts: string;
  customBeards: string;
  customEyebrows: string;
  planStartDate: string;
  planEndDate: string;
  birthDate: string;
}

function emptyClientForm(): ClientFormState {
  return {
    name: "",
    phone: "",
    email: "",
    address: "",
    notes: "",
    planId: "",
    defaultPrice: "",
    customCuts: "",
    customBeards: "",
    customEyebrows: "",
    planStartDate: "",
    planEndDate: "",
    birthDate: "",
  };
}

export default function ClientsPage(): ReactNode {
  const clients = useBarberStore((s) => s.clients);
  const plans = useBarberStore((s) => s.plans);
  const appointments = useBarberStore((s) => s.appointments);
  const createClient = useBarberStore((s) => s.createClient);
  const updateClient = useBarberStore((s) => s.updateClient);
  const deleteClient = useBarberStore((s) => s.deleteClient);
  const archiveClient = useBarberStore((s) => s.archiveClient);

  const [search, setSearch] = useState<string>("");
  const deferredSearch = useDeferredValue(search);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [isDeletingClient, setIsDeletingClient] = useState<boolean>(false);
  const [deleteClientError, setDeleteClientError] = useState<string | null>(
    null,
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = useCallback((msg: string, duration = 3500) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToastMessage(msg);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimeoutRef.current = null;
    }, duration);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    };
  }, []);

  const [cancelingClient, setCancelingClient] = useState<Client | null>(null);
  const [cancelBusy, setCancelBusy] = useState<boolean>(false);
  const [form, setForm] = useState<ClientFormState>(emptyClientForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmittingClient, setIsSubmittingClient] = useState<boolean>(false);
  const [chargeError, setChargeError] = useState<string | null>(null);
  const [chargingId, setChargingId] = useState<string | null>(null);

  const planMap = useMemo(() => new Map<string, string>(plans.map((p) => [p.id, p.name])), [plans]);

  const visitCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of appointments) {
      if (a.status === "concluido") {
        map.set(a.clientId, (map.get(a.clientId) ?? 0) + 1);
      }
    }
    return map;
  }, [appointments]);

  const filtered = useMemo(() => {
    const term = deferredSearch.trim().toLowerCase();
    const base = [...clients].filter((c) => c.active !== false).sort((a, b) =>
      a.name.localeCompare(b.name, "pt-BR"),
    );
    if (term === "") return base;
    return base.filter(
      (c) =>
        c.name.toLowerCase().includes(term) ||
        c.phone.toLowerCase().includes(term) ||
        (c.email && c.email.toLowerCase().includes(term)) ||
        (c.address && c.address.toLowerCase().includes(term)),
    );
  }, [clients, deferredSearch]);

  const planName = useCallback((planId: string | null): string | null => {
    if (planId === null) return null;
    return planMap.get(planId) ?? null;
  }, [planMap]);

  const visitCount = useCallback((clientId: string): number => {
    return visitCountMap.get(clientId) ?? 0;
  }, [visitCountMap]);

  function openCreate(): void {
    setEditingId(null);
    setForm(emptyClientForm());
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(client: Client): void {
    setEditingId(client.id);
    setForm({
      name: client.name,
      phone: client.phone,
      email: client.email ?? "",
      address: client.address ?? "",
      notes: client.notes ?? "",
      planId: client.planId ?? "",
      defaultPrice: String(client.defaultPrice),
      customCuts: client.customCuts ? String(client.customCuts) : "",
      customBeards: client.customBeards ? String(client.customBeards) : "",
      customEyebrows: client.customEyebrows
        ? String(client.customEyebrows)
        : "",
      planStartDate: client.planStartDate ?? "",
      planEndDate: client.planEndDate ?? "",
      birthDate: client.birthDate ?? "",
    });
    setFormError(null);
    setModalOpen(true);
  }

  function handlePlanSelect(selectedPlanId: string): void {
    const selectedPlan = plans.find((p) => p.id === selectedPlanId);
    setForm((f) => ({
      ...f,
      planId: selectedPlanId,
      defaultPrice: selectedPlan ? String(selectedPlan.price) : f.defaultPrice,
      customCuts: selectedPlan?.customPrice
        ? f.customCuts || "2"
        : f.customCuts,
      customBeards: selectedPlan?.customPrice
        ? f.customBeards || "0"
        : f.customBeards,
      customEyebrows: selectedPlan?.customPrice
        ? f.customEyebrows || "0"
        : f.customEyebrows,
    }));
  }

  function handleSet30Days(): void {
    const today = new Date();
    const startDate = today.toISOString().split("T")[0];
    const endDateObj = new Date(today);
    endDateObj.setDate(endDateObj.getDate() + 30);
    const endDate = endDateObj.toISOString().split("T")[0];
    setForm((f) => ({
      ...f,
      planStartDate: f.planStartDate ? f.planStartDate : startDate,
      planEndDate: endDate,
    }));
  }

  async function handleConfirmCancelPlan(): Promise<void> {
    if (!cancelingClient) return;
    setCancelBusy(true);
    setChargeError(null);
    try {
      const res = await fetch("/api/staff/subscriptions/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "manual",
          targetId: cancelingClient.id,
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setChargeError(data.error || "Erro ao cancelar o plano do cliente.");
        return;
      }
      await useBarberStore.getState().pullStaffState();
      setCancelingClient(null);
      showToast(
        "Plano cancelado com sucesso. Serviços restantes mantidos gratuitamente até o fim da vigência.",
      );
    } catch {
      setChargeError("Falha de comunicação ao cancelar plano.");
    } finally {
      setCancelBusy(false);
    }
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (isSubmittingClient) return;
    setFormError(null);
    const payload = {
      name: form.name,
      phone: form.phone,
      address: form.address,
      email: form.email.trim() === "" ? null : form.email.trim(),
      planId: form.planId === "" ? null : form.planId,
      defaultPrice:
        form.defaultPrice === ""
          ? 0
          : Number(form.defaultPrice.replace(",", ".")),
      notes: form.notes.trim() === "" ? null : form.notes.trim(),
      customCuts:
        form.customCuts.trim() !== "" ? Number(form.customCuts) : undefined,
      customBeards:
        form.customBeards.trim() !== "" ? Number(form.customBeards) : undefined,
      customEyebrows:
        form.customEyebrows.trim() !== ""
          ? Number(form.customEyebrows)
          : undefined,
      planStartDate:
        form.planStartDate.trim() === "" ? null : form.planStartDate.trim(),
      planEndDate:
        form.planEndDate.trim() === "" ? null : form.planEndDate.trim(),
      birthDate:
        form.birthDate.trim() === "" ? null : form.birthDate.trim(),
    };
    const parsed = clientSchema.safeParse(payload);
    if (!parsed.success) {
      setFormError(firstZodError(parsed.error));
      return;
    }
    setIsSubmittingClient(true);
    const input: ClientInput = parsed.data;
    const result =
      editingId === null
        ? await createClient(input)
        : await updateClient(editingId, input);
    setIsSubmittingClient(false);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setModalOpen(false);
    showToast(
      editingId === null
        ? "Cliente cadastrado com sucesso!"
        : "Dados do cliente atualizados.",
    );
  }

  async function chargePlan(client: Client): Promise<void> {
    setChargeError(null);
    if (client.planId === null) {
      setChargeError("Vincule um plano antes de cobrar no Mercado Pago.");
      return;
    }
    if (client.email === null || client.email.length === 0) {
      setChargeError(
        "Para cobrança online automática via Mercado Pago, informe um e-mail.",
      );
      return;
    }
    setChargingId(client.id);
    const foundPlan = plans.find((p) => p.id === client.planId);
    const result = await startMercadoPagoCheckout({
      plan: foundPlan ?? { id: client.planId },
      customerEmail: client.email,
    });
    setChargingId(null);
    if (!result.ok) {
      setChargeError(result.error);
      return;
    }
    window.open(result.url, "_blank", "noopener");
  }

  async function handleConfirmDeleteClient(): Promise<void> {
    if (deletingId === null) return;
    setIsDeletingClient(true);
    setDeleteClientError(null);
    const clientName = deletingClient?.name ?? "Cliente";
    const isArchiving = appointments.some(a => a.clientId === deletingId);

    const result = isArchiving ? await archiveClient(deletingId) : await deleteClient(deletingId);
    
    setIsDeletingClient(false);
    if (!result.ok) {
      setDeleteClientError(result.error);
      return;
    }
    setDeletingId(null);
    showToast(isArchiving ? `Cliente "${clientName}" arquivado com sucesso.` : `Cliente "${clientName}" removido com sucesso.`, 4000);
  }

  const deletingClient =
    deletingId !== null ? clients.find((c) => c.id === deletingId) : undefined;
  const isArchiving = deletingId !== null && appointments.some(a => a.clientId === deletingId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clientes"
        description="Cadastro simplificado: nome, WhatsApp, plano e valor cobrado."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Novo cliente
          </Button>
        }
      />

      {toastMessage ? (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300 shadow-[0_0_15px_-3px_rgba(52,211,153,0.15)]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-emerald-400/80 hover:text-emerald-200 ml-3"
          >
            ✕
          </button>
        </motion.div>
      ) : null}

      <div className="relative w-full sm:max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          type="search"
          placeholder="Buscar por nome ou WhatsApp…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-10 w-full rounded-xl border border-white/10 bg-ink-900/80 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 transition-colors hover:border-white/20 focus:border-army-500 focus:outline-none focus:ring-2 focus:ring-army-500/25"
        />
      </div>

      {chargeError ? (
        <p
          role="alert"
          className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300"
        >
          {chargeError}
        </p>
      ) : null}

      {filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title={
            search === "" ? "Nenhum cliente cadastrado" : "Nenhum resultado"
          }
          description={
            search === ""
              ? "Cadastre o primeiro cliente para começar a agendar."
              : "Tente buscar por outro nome ou WhatsApp."
          }
          action={
            search === "" ? (
              <Button onClick={openCreate} className="w-full sm:w-auto">
                <Plus className="h-4 w-4" />
                Novo cliente
              </Button>
            ) : undefined
          }
        />
      ) : (
        <motion.div
          initial="hidden"
          animate="visible"
          variants={{ visible: { transition: { staggerChildren: 0.03 } } }}
          className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"
        >
          {filtered.map((client) => {
            const plan = planName(client.planId);
            const cleanPhone = client.phone.replace(/\D/g, "");
            return (
              <motion.div
                key={client.id}
                variants={{
                  hidden: { opacity: 0, y: 12 },
                  visible: { opacity: 1, y: 0 },
                }}
                transition={{ type: "spring", stiffness: 320, damping: 28 }}
              >
                <Card
                  interactive
                  className="flex h-full flex-col gap-3 p-4 sm:p-5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full bg-army-800 text-base font-semibold text-army-200">
                        {client.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">
                          {client.name}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {visitCount(client.id)} corte(s) concluído(s)
                        </p>
                      </div>
                    </div>
                    {plan !== null ? (
                      <Badge tone="army" className="shrink-0">
                        {plan}
                      </Badge>
                    ) : (
                      <Badge className="shrink-0">Avulso</Badge>
                    )}
                  </div>

                  <div className="space-y-1.5 text-xs text-zinc-400">
                    <a
                      href={
                        cleanPhone ? `https://wa.me/55${cleanPhone}` : undefined
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      title={cleanPhone ? "Conversar no WhatsApp" : undefined}
                      className={`flex items-center gap-2 transition-colors ${
                        cleanPhone
                          ? "text-zinc-300 hover:text-emerald-400 group"
                          : ""
                      }`}
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0 text-army-500 group-hover:text-emerald-400" />
                      <span className="truncate underline-offset-2 group-hover:underline">
                        {client.phone}
                      </span>
                    </a>
                    {client.address &&
                    client.address.trim() !== "" &&
                    client.address !== "Agendamento online" ? (
                      <p className="flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-army-500" />
                        <span className="truncate">{client.address}</span>
                      </p>
                    ) : null}
                    {client.planId !== null && client.planEndDate ? (
                      <p className="text-[11px] text-zinc-500 flex items-center gap-1.5 pt-0.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                        <span className="truncate">
                          Vigência:{" "}
                          <strong className="text-zinc-400 font-medium">
                            {formatISODate(client.planEndDate)}
                          </strong>
                        </span>
                      </p>
                    ) : null}
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-white/5 pt-3">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-zinc-500 truncate">
                        Valor cobrado
                      </p>
                      <p className="text-sm font-semibold text-army-300 font-mono truncate">
                        {client.defaultPrice === 0
                          ? "Gratuito / Isento"
                          : formatBRL(client.defaultPrice)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {client.planId !== null ? (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            title="Cobrar plano no Mercado Pago"
                            disabled={chargingId === client.id}
                            onClick={() => void chargePlan(client)}
                          >
                            <WalletCards className="h-4 w-4 text-zinc-300 hover:text-white" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Cancelar plano do cliente"
                            className="h-8 w-8 p-0 text-amber-400 hover:text-amber-300 hover:bg-amber-950/40"
                            onClick={() => setCancelingClient(client)}
                          >
                            <XCircle className="h-4 w-4" />
                          </Button>
                        </>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0"
                        title="Editar"
                        onClick={() => openEdit(client)}
                      >
                        <Pencil className="h-4 w-4 text-zinc-300 hover:text-white" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0"
                        title="Excluir"
                        onClick={() => setDeletingId(client.id)}
                      >
                        <Trash2 className="h-4 w-4 text-red-400 hover:text-red-300" />
                      </Button>
                    </div>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </motion.div>
      )}

      <Modal
        open={modalOpen}
        title={editingId === null ? "Novo cliente" : "Editar cliente"}
        onClose={() => setModalOpen(false)}
      >
        <form
          onSubmit={handleSubmit}
          className="grid gap-4 sm:grid-cols-2"
          noValidate
        >
          <TextField
            label="Nome completo"
            placeholder="Ex.: Carlos Andrade"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            wrapperClassName="sm:col-span-2"
            required
            autoFocus
          />
          <TextField
            label="WhatsApp / Telefone com DDD"
            placeholder="(11) 99999-0000"
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            wrapperClassName="sm:col-span-2"
            required
          />
          <TextField
            label="E-mail (usado para cobrança automática Mercado Pago)"
            placeholder="cliente@email.com"
            type="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            wrapperClassName="sm:col-span-2"
          />
          <TextField
            label="Endereço (opcional)"
            placeholder="Rua, número, bairro"
            value={form.address}
            onChange={(e) =>
              setForm((f) => ({ ...f, address: e.target.value }))
            }
            wrapperClassName="sm:col-span-2"
          />
          <TextField
            label="Data de Nascimento (Opcional)"
            type="date"
            value={form.birthDate}
            onChange={(e) =>
              setForm((f) => ({ ...f, birthDate: e.target.value }))
            }
            wrapperClassName="sm:col-span-2"
          />
          <TextField
            label="Observações / Preferências de corte"
            placeholder="Ex.: Disfarce na 0, tesoura em cima"
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            wrapperClassName="sm:col-span-2"
          />
          <SelectField
            label="Plano de Assinatura"
            value={form.planId}
            onChange={(e) => handlePlanSelect(e.target.value)}
          >
            <option value="">Sem plano (avulso)</option>
            {plans
              .filter((p) => p.active)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} —{" "}
                  {p.price === 0
                    ? "Gratuito / Custom"
                    : `$<CurrencyDisplay value={formatBRL(p.price)} />/mês`}
                </option>
              ))}
          </SelectField>
          <TextField
            label="Valor cobrado (R$)"
            type="number"
            min={0}
            step="0.01"
            placeholder="0.00"
            value={form.defaultPrice}
            onChange={(e) =>
              setForm((f) => ({ ...f, defaultPrice: e.target.value }))
            }
          />

          {form.planId !== "" ? (
            <>
              {/* Se for plano personalizado, exibe os inputs de cota contratada */}
              {(() => {
                const selectedPlan = plans.find((p) => p.id === form.planId);
                const isCustom =
                  Boolean(selectedPlan?.customPrice) ||
                  selectedPlan?.price === 0 ||
                  selectedPlan?.name.toLowerCase().includes("personalizado");
                if (!isCustom) return null;
                return (
                  <div className="sm:col-span-2 rounded-xl border border-amber-500/20 bg-amber-950/10 p-3 sm:p-3.5 space-y-2.5 sm:space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <p className="text-xs font-semibold text-amber-300">
                        Cotas de Frequência Contratadas
                      </p>
                      <span className="text-[10px] text-zinc-400">
                        Agendamentos serão cobertos a R$ 0,00 até essa cota
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                      <TextField
                        label="Cortes"
                        type="number"
                        min={0}
                        placeholder="2"
                        value={form.customCuts}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, customCuts: e.target.value }))
                        }
                      />
                      <TextField
                        label="Barbas"
                        type="number"
                        min={0}
                        placeholder="0"
                        value={form.customBeards}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            customBeards: e.target.value,
                          }))
                        }
                      />
                      <TextField
                        label="Sobrancelha"
                        type="number"
                        min={0}
                        placeholder="0"
                        value={form.customEyebrows}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            customEyebrows: e.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Datas de Vigência do Plano com atalho de +30 dias */}
              <div className="sm:col-span-2 space-y-2 pt-1 border-t border-white/5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                  <span className="text-xs font-semibold text-zinc-300">
                    Período de Vigência do Plano
                  </span>
                  <button
                    type="button"
                    onClick={handleSet30Days}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-army-400 hover:text-army-300 transition-colors w-fit"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    Definir +30 dias a partir de hoje
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 gap-3 sm:gap-4">
                  <TextField
                    label="Data de início (balcão/adesão)"
                    type="date"
                    value={form.planStartDate}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, planStartDate: e.target.value }))
                    }
                  />
                  <TextField
                    label="Data de término / renovação"
                    type="date"
                    value={form.planEndDate}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, planEndDate: e.target.value }))
                    }
                  />
                </div>
              </div>

              {editingId !== null && (
                <div className="sm:col-span-2 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-red-400 hover:bg-red-950/40 hover:text-red-300 w-full justify-center text-xs"
                    onClick={() => {
                      setForm((f) => ({
                        ...f,
                        planId: "",
                        planStartDate: "",
                        planEndDate: "",
                        customCuts: "",
                        customBeards: "",
                        customEyebrows: "",
                        defaultPrice: "0",
                      }));
                    }}
                  >
                    <XCircle className="h-4 w-4 mr-1.5" />
                    Desvincular plano deste cliente (tornar avulso)
                  </Button>
                </div>
              )}
            </>
          ) : null}
          {formError ? (
            <p
              role="alert"
              className="sm:col-span-2 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300"
            >
              {formError}
            </p>
          ) : null}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:col-span-2 pt-2">
            <Button
              variant="ghost"
              className="w-full sm:w-auto"
              onClick={() => setModalOpen(false)}
              disabled={isSubmittingClient}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              className="w-full sm:w-auto"
              disabled={isSubmittingClient}
            >
              {isSubmittingClient
                ? "Salvando..."
                : editingId === null
                  ? "Cadastrar cliente"
                  : "Salvar alterações"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={deletingId !== null}
        title={isArchiving ? "Arquivar cliente" : "Excluir cliente"}
        onClose={() => {
          if (!isDeletingClient) {
            setDeletingId(null);
            setDeleteClientError(null);
          }
        }}
        maxWidth="max-w-sm"
      >
        <p className="text-sm text-zinc-400">
          {isArchiving ? (
            <>
              Arquivar{" "}
              <span className="font-semibold text-white">
                {deletingClient?.name ?? "cliente"}
              </span>{" "}
              preservará o histórico de agendamentos contábeis, mas ele não
              aparecerá mais na lista de clientes ativos.
            </>
          ) : (
            <>
              Excluir{" "}
              <span className="font-semibold text-white">
                {deletingClient?.name ?? "cliente"}
              </span>{" "}
              também remove todos os agendamentos vinculados. Essa ação não pode ser desfeita.
            </>
          )}
        </p>

        {deleteClientError ? (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300"
          >
            {deleteClientError}
          </p>
        ) : null}

        <div className="mt-5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <Button
            variant="ghost"
            className="w-full sm:w-auto"
            onClick={() => {
              setDeletingId(null);
              setDeleteClientError(null);
            }}
            disabled={isDeletingClient}
          >
            Cancelar
          </Button>
          <Button
            variant={isArchiving ? "secondary" : "danger"}
            className="w-full sm:w-auto"
            onClick={() => void handleConfirmDeleteClient()}
            disabled={isDeletingClient}
          >
            <Trash2 className="h-4 w-4" />
            {isDeletingClient
              ? isArchiving ? "Arquivando..." : "Excluindo..."
              : isArchiving ? "Arquivar cliente" : "Excluir cliente"}
          </Button>
        </div>
      </Modal>

      {/* Modal de Cancelamento de Plano pelo Staff */}
      <Modal
        open={cancelingClient !== null}
        title="Cancelar Plano do Cliente"
        onClose={() => {
          if (!cancelBusy) setCancelingClient(null);
        }}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-amber-900/40 bg-amber-950/30 p-3.5 text-xs text-amber-200">
            <ShieldAlert className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
            <div className="space-y-1.5">
              <p className="font-semibold text-amber-300">
                Garantia de Direitos no Cancelamento:
              </p>
              <p className="text-zinc-300 leading-relaxed">
                Tem certeza de que deseja cancelar o plano de{" "}
                <strong className="text-white">{cancelingClient?.name}</strong>?
              </p>
              <p className="text-amber-200/90 leading-relaxed pt-1">
                A renovação recorrente será desativada e nenhuma nova cobrança
                será realizada. O cliente continuará podendo usufruir
                gratuitamente dos serviços restantes da sua cota contratada até
                o término da vigência deste ciclo.
              </p>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <Button
              variant="ghost"
              className="w-full sm:w-auto"
              onClick={() => setCancelingClient(null)}
              disabled={cancelBusy}
            >
              Voltar
            </Button>
            <Button
              variant="danger"
              className="w-full sm:w-auto"
              onClick={() => void handleConfirmCancelPlan()}
              disabled={cancelBusy}
            >
              {cancelBusy ? "Cancelando..." : "Confirmar Cancelamento"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

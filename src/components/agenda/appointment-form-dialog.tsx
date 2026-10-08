"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Plus, Sparkles, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { ClientSearchCombobox } from "@/components/agenda/client-search-combobox";
import { AGENDA_CONFIG, listAvailableStarts } from "@/lib/agenda";
import { normalizePhone } from "@/lib/phone";
import { resolvePriceKind } from "@/lib/pricing";
import { isServiceCoveredByPlan } from "@/lib/plans";
import { useBarberStore } from "@/lib/store";
import type { Appointment, AppointmentStatus, Client, PriceKind, Service, StoreResult } from "@/lib/types";
import { APPOINTMENT_STATUS_LABEL, APPOINTMENT_STATUSES, PRICE_KIND_LABEL, isAppointmentStatus } from "@/lib/types";
import { appointmentSchema, firstZodError, type AppointmentInput, type ClientInput } from "@/lib/validation";
import { formatBRL } from "@/lib/utils";

export interface AppointmentFormSeed {
  editingId: string | null;
  clientId: string;
  serviceId: string;
  date: string;
  time: string;
  price: string;
  status: AppointmentStatus;
  notes: string;
}

interface AppointmentFormState {
  clientId: string;
  serviceId: string;
  date: string;
  time: string;
  price: string;
  status: AppointmentStatus;
  notes: string;
}

interface AppointmentFormDialogProps {
  open: boolean;
  seed: AppointmentFormSeed | null;
  clients: Client[];
  services: Service[];
  appointments: Appointment[];
  onClose: () => void;
  onPersist: (input: AppointmentInput) => StoreResult | Promise<StoreResult>;
}

function stateFromSeed(seed: AppointmentFormSeed): AppointmentFormState {
  return {
    clientId: seed.clientId,
    serviceId: seed.serviceId,
    date: seed.date,
    time: seed.time,
    price: seed.price,
    status: seed.status,
    notes: seed.notes,
  };
}

export function AppointmentFormDialog({
  open,
  seed,
  clients,
  services,
  appointments,
  onClose,
  onPersist,
}: AppointmentFormDialogProps): ReactNode {
  const [form, setForm] = useState<AppointmentFormState | null>(
    seed ? stateFromSeed(seed) : null,
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [showNewClient, setShowNewClient] = useState<boolean>(false);
  const [newClientName, setNewClientName] = useState<string>("");
  const [newClientPhone, setNewClientPhone] = useState<string>("");
  const [newClientError, setNewClientError] = useState<string | null>(null);
  const [creatingClient, setCreatingClient] = useState<boolean>(false);
  const createClient = useBarberStore((state) => state.createClient);
  const plans = useBarberStore((state) => state.plans);

  function handleClientSelect(clientId: string): void {
    const client = clients.find((c) => c.id === clientId);
    const clientP = client?.planId ? plans.find((p) => p.id === client.planId) : null;
    let newPrice = form?.price;

    if (client?.planId && clientP && form?.serviceId) {
      const covered = isServiceCoveredByPlan(form.serviceId, clientP, {
        cuts: client.customCuts,
        beards: client.customBeards,
        eyebrows: client.customEyebrows,
      });
      if (covered) {
        newPrice = "0";
      }
    } else if (client && client.defaultPrice > 0 && (!form?.price || form.price === "" || form.price === "0")) {
      newPrice = String(client.defaultPrice);
    }

    patchForm({
      clientId,
      ...(newPrice !== undefined ? { price: newPrice } : {}),
    });
  }

  function handleRequestCreateClient(initialName: string): void {
    setNewClientName(initialName);
    setNewClientPhone("");
    setNewClientError(null);
    setShowNewClient(true);
  }

  async function handleCreateClient(): Promise<void> {
    setNewClientError(null);
    const name = newClientName.trim();
    const phone = newClientPhone.trim();
    if (name.length < 2) {
      setNewClientError("Informe o nome do cliente.");
      return;
    }
    if (phone.length < 8) {
      setNewClientError("Informe um telefone válido.");
      return;
    }
    setCreatingClient(true);
    const input: ClientInput = {
      name,
      phone,
      address: "",
      email: "",
      planId: null,
      defaultPrice: 0,
      notes: "",
    };
    const result = await createClient(input);
    setCreatingClient(false);
    if (!result.ok) {
      setNewClientError(result.error);
      return;
    }
    // Seleciona o cliente recém-criado a partir do estado mais recente.
    const phoneKey = normalizePhone(phone);
    const created = useBarberStore
      .getState()
      .clients.find((client) => normalizePhone(client.phone) === phoneKey);
    if (created) {
      patchForm({ clientId: created.id });
    }
    setShowNewClient(false);
    setNewClientName("");
    setNewClientPhone("");
  }

  const [prevSeed, setPrevSeed] = useState<AppointmentFormSeed | null>(seed);
  if (seed !== prevSeed) {
    setPrevSeed(seed);
    if (seed !== null) {
      setForm(stateFromSeed(seed));
      setFormError(null);
      setSubmitting(false);
    }
  }

  const selectedClient = clients.find((c) => c.id === form?.clientId);
  const clientPlan = selectedClient?.planId ? plans.find((p) => p.id === selectedClient.planId) : null;

  const selectedService = services.find((service) => service.id === form?.serviceId);
  const isCoveredByPlan = useMemo(() => {
    if (!selectedClient?.planId || !clientPlan || !selectedService) return false;
    return isServiceCoveredByPlan(selectedService.id, clientPlan, {
      cuts: selectedClient.customCuts,
      beards: selectedClient.customBeards,
      eyebrows: selectedClient.customEyebrows,
    });
  }, [selectedClient, clientPlan, selectedService]);

  const listPrice = selectedService?.price ?? 0;
  const chargedPreview = Number((form?.price ?? "").replace(",", "."));
  const priceKindPreview: PriceKind | null =
    form !== null && form.price.trim().length > 0 && Number.isFinite(chargedPreview)
      ? resolvePriceKind(listPrice, chargedPreview)
      : null;
  const discountPreview =
    priceKindPreview === "desconto" && Number.isFinite(chargedPreview)
      ? Math.max(0, listPrice - chargedPreview)
      : 0;

  const formDate = form?.date;
  const formTime = form?.time;
  const editingId = seed?.editingId;

  const availableTimes = useMemo(() => {
    if (!form || !selectedService || !formDate) return [];
    const starts = listAvailableStarts({
      date: formDate,
      durationMin: selectedService.durationMin,
      appointments,
      services,
      ignoreAppointmentId: editingId ?? undefined,
    });
    if (formTime && formTime.length > 0 && !starts.includes(formTime)) {
      return [formTime, ...starts];
    }
    return starts;
  }, [
    appointments,
    form,
    formDate,
    formTime,
    editingId,
    selectedService,
    services,
  ]);

  function patchForm(patch: Partial<AppointmentFormState>): void {
    setForm((current) => (current === null ? current : { ...current, ...patch }));
  }

  function handleServiceChange(serviceId: string): void {
    const service = services.find((item) => item.id === serviceId);
    let newPrice = service ? String(service.price) : form?.price;

    if (selectedClient?.planId && clientPlan && service) {
      const covered = isServiceCoveredByPlan(service.id, clientPlan, {
        cuts: selectedClient.customCuts,
        beards: selectedClient.customBeards,
        eyebrows: selectedClient.customEyebrows,
      });
      if (covered) {
        newPrice = "0";
      }
    }

    patchForm({
      serviceId,
      price: newPrice,
    });
  }

  function handleStatusChange(value: string): void {
    if (!isAppointmentStatus(value)) return;
    patchForm({ status: value });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (form === null || submitting) return;
    const session = useBarberStore.getState().session;
    const defaultBarberId = session?.role === "barbeiro" && session.barberId ? session.barberId : undefined;
    const payload: unknown = {
      clientId: form.clientId,
      serviceId: form.serviceId,
      date: form.date,
      time: form.time,
      price: Number(form.price.replace(",", ".")),
      status: form.status,
      notes: form.notes,
      ...(defaultBarberId ? { barberId: defaultBarberId } : {}),
    };
    const parsed = appointmentSchema.safeParse(payload);
    if (!parsed.success) {
      setFormError(firstZodError(parsed.error));
      return;
    }
    setSubmitting(true);
    const result = await onPersist(parsed.data);
    setSubmitting(false);
    if (!result.ok) {
      setFormError(result.error);
    }
  }

  if (form === null) {
    return (
      <Modal open={open} title="Novo agendamento" onClose={onClose}>
        <p className="text-sm text-zinc-500">Carregando formulário…</p>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      title={seed?.editingId === null ? "Novo agendamento" : "Editar agendamento"}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <ClientSearchCombobox
          clients={clients}
          plans={plans}
          selectedClientId={form.clientId}
          onSelectClient={handleClientSelect}
          onRequestCreateNew={handleRequestCreateClient}
        />
        <div className="sm:col-span-2">
          {showNewClient ? (
            <div className="space-y-3 rounded-xl border border-army-800/50 bg-army-950/30 p-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-army-300">
                  Novo cliente
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewClient(false)}
                  className="rounded p-1 text-zinc-500 transition-colors hover:bg-white/5 hover:text-white"
                  aria-label="Fechar cadastro rápido"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField
                  label="Nome"
                  placeholder="Nome do cliente"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                />
                <TextField
                  label="Telefone / WhatsApp"
                  placeholder="(11) 99999-0000"
                  value={newClientPhone}
                  onChange={(e) => setNewClientPhone(e.target.value)}
                />
              </div>
              {newClientError ? (
                <p role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
                  {newClientError}
                </p>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setShowNewClient(false)}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  disabled={creatingClient}
                  onClick={() => void handleCreateClient()}
                >
                  <Plus className="h-4 w-4" />
                  {creatingClient ? "Criando..." : "Cadastrar cliente"}
                </Button>
              </div>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowNewClient(true)}
            >
              <UserPlus className="h-4 w-4" />
              Cadastrar novo cliente
            </Button>
          )}
        </div>
        <SelectField
          label="Serviço"
          value={form.serviceId}
          onChange={(event) => handleServiceChange(event.target.value)}
          wrapperClassName="sm:col-span-2"
        >
          <option value="">Selecione o serviço…</option>
          {services
            .filter((service) => service.active)
            .map((service) => (
              <option key={service.id} value={service.id}>
                {service.name} — {formatBRL(service.price)} ({service.durationMin} min)
              </option>
            ))}
        </SelectField>
        <TextField
          label="Data"
          type="date"
          value={form.date}
          onChange={(event) => patchForm({ date: event.target.value })}
        />
        <SelectField
          label="Horário"
          value={form.time}
          onChange={(event) => patchForm({ time: event.target.value })}
        >
          <option value="">
            {selectedService
              ? `Livres · bloco de ${selectedService.durationMin} min`
              : "Escolha o serviço primeiro"}
          </option>
          {availableTimes.map((time) => (
            <option key={time} value={time}>
              {time}
            </option>
          ))}
        </SelectField>
        <div className="sm:col-span-2 grid gap-2">
          <TextField
            label="Valor cobrado (R$)"
            type="number"
            min={0}
            step="0.01"
            placeholder="55.00"
            value={form.price}
            onChange={(event) => patchForm({ price: event.target.value })}
          />
          <div className="flex flex-wrap items-center gap-2">
            {clientPlan && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-emerald-600/50 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/50"
                disabled={selectedService === undefined}
                onClick={() => patchForm({ price: "0" })}
              >
                <Sparkles className="h-3 w-3 mr-1 text-amber-400" />
                Incluso no Plano (R$ 0)
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={selectedService === undefined}
              onClick={() => patchForm({ price: "0" })}
            >
              Cortesia
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={selectedService === undefined}
              onClick={() =>
                patchForm({ price: selectedService ? String(selectedService.price) : form.price })
              }
            >
              Valor da tabela
            </Button>
            {selectedService ? (
              <span className="text-[11px] text-zinc-500">
                Tabela: {formatBRL(selectedService.price)}
              </span>
            ) : null}
          </div>
          {isCoveredByPlan && form.price === "0" ? (
            <p className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1.5 rounded-lg border border-emerald-900/40 bg-emerald-950/30 px-2.5 py-1.5">
              <Sparkles className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              Cliente Assinante — Incluso no plano {clientPlan?.name} (R$ 0,00).
            </p>
          ) : null}
          {priceKindPreview === "cortesia" ? (
            <p className="text-[11px] text-amber-400/90">
              Cortesia — não gera receita de corte no Financeiro ao concluir.
            </p>
          ) : null}
          {priceKindPreview === "desconto" ? (
            <p className="text-[11px] text-army-300">
              {PRICE_KIND_LABEL.desconto} de {formatBRL(discountPreview)}. O Financeiro usa o valor
              cobrado ({formatBRL(chargedPreview)}) quando o status for Concluído.
            </p>
          ) : null}
          {priceKindPreview === "tabela" ? (
            <p className="text-[11px] text-zinc-500">
              Valor de tabela. Entra no Financeiro ao marcar o agendamento como concluído.
            </p>
          ) : null}
        </div>
        <SelectField
          label="Status"
          value={form.status}
          onChange={(event) => handleStatusChange(event.target.value)}
        >
          {APPOINTMENT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {APPOINTMENT_STATUS_LABEL[status]}
            </option>
          ))}
        </SelectField>
        <p className="sm:col-span-2 text-[11px] text-zinc-600">
          Expediente {AGENDA_CONFIG.openTime}–{AGENDA_CONFIG.closeTime} · grade de{" "}
          {AGENDA_CONFIG.slotMinutes} min. Combos com barba ocupam 1 hora.
        </p>
        {formError ? (
          <p
            role="alert"
            className="sm:col-span-2 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300"
          >
            {formError}
          </p>
        ) : null}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting
              ? "Salvando..."
              : seed?.editingId === null
                ? "Criar agendamento"
                : "Salvar alterações"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

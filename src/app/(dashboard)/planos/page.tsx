"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Calendar, Check, ClipboardList, Pencil, Plus, Scissors, Trash2, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedTabs, type SegmentedTabItem } from "@/components/ui/segmented-tabs";
import { SellPlanModal } from "@/components/plans/sell-plan-modal";
import { SubscriptionLinkCard } from "@/components/billing/subscription-link-card";
import { Recorrentistas } from "@/components/billing/recorrentistas";
import {
  PLAN_LINES,
  parsePlanLine,
  resolvePlanLine,
  sortPlansStable,
  type PlanLineId,
} from "@/lib/plans";
import { getMercadoPagoLink } from "@/lib/mercadopago/plan-links";
import { useBarberStore } from "@/lib/store";
import type { Plan, Service } from "@/lib/types";
import {
  firstZodError,
  planSchema,
  serviceSchema,
  type PlanInput,
  type ServiceInput,
} from "@/lib/validation";
import { cn, formatBRL, formatISODate } from "@/lib/utils";
import { ToggleValuesButton, CurrencyDisplay, useMaskedBRL } from "@/components/ui/values-visibility";

const PLAN_TABS: readonly SegmentedTabItem<"planos" | "recorrentistas">[] = [
  { id: "planos", label: "Planos e serviços", icon: Scissors },
  { id: "recorrentistas", label: "Recorrentistas", icon: Users },
] as const;

interface PlanFormState {
  barberId: string;
  name: string;
  description: string;
  price: string;
  cutsPerMonth: string;
  benefits: string;
  active: boolean;
  customPrice: boolean;
  startDate: string;
  endDate: string;
  line: PlanLineId;
  paymentLink: string;
}

function emptyPlanForm(defaultBarberId = "senna"): PlanFormState {
  return {
    barberId: defaultBarberId,
    name: "",
    description: "",
    price: "",
    cutsPerMonth: "",
    benefits: "",
    active: true,
    customPrice: false,
    startDate: "",
    endDate: "",
      paymentLink: "",
    line: "club",
  };
}

function planToForm(plan: Plan): PlanFormState {
  return {
    barberId: plan.barberId ?? "senna",
    name: plan.name,
    description: plan.description,
    price: String(plan.price),
    cutsPerMonth: plan.cutsPerMonth === null ? "" : String(plan.cutsPerMonth),
    benefits: plan.benefits.join("\n"),
    active: plan.active,
    customPrice: plan.customPrice,
    startDate: plan.startDate ?? "",
    endDate: plan.endDate ?? "",
      paymentLink: plan.paymentLink || getMercadoPagoLink(plan) || "",
    line: resolvePlanLine(plan),
  };
}

function parsePlanForm(form: PlanFormState): PlanInput | string {
  const benefits = form.benefits
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const rawPrice = form.price.trim();
  const priceNum = rawPrice === "" ? 0 : Number(rawPrice.replace(",", "."));
  const parsed = planSchema.safeParse({
    barberId: form.barberId,
    name: form.name,
    description: form.description,
    price: Number.isNaN(priceNum) ? 0 : priceNum,
    cutsPerMonth: form.cutsPerMonth.trim() === "" ? null : Number(form.cutsPerMonth),
    benefits,
    active: form.active,
    customPrice: form.customPrice,
    startDate: form.startDate.trim() === "" ? null : form.startDate.trim(),
    endDate: form.endDate.trim() === "" ? null : form.endDate.trim(),
    paymentLink: form.paymentLink.trim() || null,
    line: form.line,
  });
  if (!parsed.success) return firstZodError(parsed.error);
  return parsed.data;
}

interface ServiceFormState {
  barberId: string;
  name: string;
  price: string;
  durationMin: string;
  active: boolean;
}

function emptyServiceForm(defaultBarberId = "senna"): ServiceFormState {
  return { barberId: defaultBarberId, name: "", price: "", durationMin: "30", active: true };
}

function serviceToForm(service: Service): ServiceFormState {
  return {
    barberId: service.barberId ?? "senna",
    name: service.name,
    price: String(service.price),
    durationMin: String(service.durationMin),
    active: service.active,
  };
}

function parseServiceForm(form: ServiceFormState): ServiceInput | string {
  const parsed = serviceSchema.safeParse({
    barberId: form.barberId,
    name: form.name,
    price: Number(form.price.replace(",", ".")),
    durationMin: Number(form.durationMin),
    active: form.active,
  });
  if (!parsed.success) return firstZodError(parsed.error);
  return parsed.data;
}

const DURATION_OPTIONS = [15, 30, 45, 60, 90, 120, 150, 180, 240] as const;

export default function PlansPage(): ReactNode {
  const maskBRL = useMaskedBRL();
  const barbers = useBarberStore((s) => s.barbers);
  const rawPlans = useBarberStore((s) => s.plans);
  const rawServices = useBarberStore((s) => s.services);
  const clients = useBarberStore((s) => s.clients);
  const session = useBarberStore((s) => s.session);
  const deletePlan = useBarberStore((s) => s.deletePlan);
  const deleteService = useBarberStore((s) => s.deleteService);

  const plans = useMemo(() => {
    if (session?.barberId) {
      return rawPlans.filter((p) => (p.barberId ?? "senna") === session.barberId);
    }
    return rawPlans;
  }, [rawPlans, session]);

  const services = useMemo(() => {
    if (session?.barberId) {
      return rawServices.filter((s) => (s.barberId ?? "senna") === session.barberId);
    }
    return rawServices;
  }, [rawServices, session]);

  const [planEditor, setPlanEditor] = useState<
    { mode: "create"; line: PlanLineId } | { mode: "edit"; plan: Plan } | null
  >(null);
  const [serviceEditor, setServiceEditor] = useState<
    { mode: "create" } | { mode: "edit"; service: Service } | null
  >(null);
  const [deletingPlanId, setDeletingPlanId] = useState<string | null>(null);
  const [deletingServiceId, setDeletingServiceId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletingBusy, setDeletingBusy] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<"planos" | "recorrentistas">("planos");
  const [isSellModalOpen, setIsSellModalOpen] = useState(false);

  const subscriberCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const client of clients) {
      if (client.planId !== null) {
        counts.set(client.planId, (counts.get(client.planId) ?? 0) + 1);
      }
    }
    return counts;
  }, [clients]);

  const monthlyRecurring = useMemo(
    () =>
      plans
        .filter((plan) => plan.active)
        .reduce((sum, plan) => sum + plan.price * (subscriberCount.get(plan.id) ?? 0), 0),
    [plans, subscriberCount],
  );

  const groupedLines = useMemo(
    () =>
      PLAN_LINES.map((line) => ({
        line,
        items: sortPlansStable(plans.filter((plan) => resolvePlanLine(plan) === line.id)),
      })),
    [plans],
  );

  function openCreatePlan(line: PlanLineId = "club"): void {
    setPlanEditor({ mode: "create", line });
  }

  function openEditPlan(plan: Plan): void {
    setPlanEditor({ mode: "edit", plan });
  }

  function openCreateService(): void {
    setServiceEditor({ mode: "create" });
  }

  function openEditService(service: Service): void {
    setServiceEditor({ mode: "edit", service });
  }

  async function confirmDeletePlan(): Promise<void> {
    if (deletingPlanId === null) return;
    setDeleteError(null);
    setDeletingBusy(true);
    const result = await deletePlan(deletingPlanId);
    setDeletingBusy(false);
    if (!result.ok) {
      setDeleteError(result.error);
      return;
    }
    setDeletingPlanId(null);
  }

  async function confirmDeleteService(): Promise<void> {
    if (deletingServiceId === null) return;
    setDeleteError(null);
    setDeletingBusy(true);
    const result = await deleteService(deletingServiceId);
    setDeletingBusy(false);
    if (!result.ok) {
      setDeleteError(result.error);
      return;
    }
    setDeletingServiceId(null);
  }

  const deletingPlan = deletingPlanId !== null ? plans.find((p) => p.id === deletingPlanId) : undefined;
  const deletingService =
    deletingServiceId !== null ? services.find((item) => item.id === deletingServiceId) : undefined;

  return (
    <div className="space-y-10">
      <SellPlanModal
        isOpen={isSellModalOpen}
        onClose={() => setIsSellModalOpen(false)}
        clients={clients}
        plans={plans}
      />
      <PageHeader
        title="Planos e serviços"
        description={`Edite assinaturas, preços e duração a qualquer momento. Recorrência atual: ${maskBRL(formatBRL(monthlyRecurring))}/mês.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ToggleValuesButton />
            <Button variant="secondary" onClick={openCreateService}>
              <Plus className="h-4 w-4" />
              Novo serviço
            </Button>
            <Button onClick={() => openCreatePlan()}>
              <Plus className="h-4 w-4" />
              Novo plano
            </Button>
          </div>
        }
      />

      <SegmentedTabs
        items={PLAN_TABS}
        activeId={activeTab}
        onChange={setActiveTab}
        layoutId="plan-tab-pill"
      />

      {activeTab === "planos" ? (
        <>
      <SubscriptionLinkCard />

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Tabela de serviços</h2>
          <p className="text-xs text-zinc-500">
            Preço e duração entram na agenda pública na hora. Use múltiplos de 15 minutos.
          </p>
        </div>
        {services.length === 0 ? (
          <EmptyState
            icon={Scissors}
            title="Nenhum serviço"
            description="Cadastre o corte, a barba e os combos com o tempo de cada um."
            action={
              <Button onClick={openCreateService}>
                <Plus className="h-4 w-4" />
                Novo serviço
              </Button>
            }
          />
        ) : (
          <div className="w-full overflow-x-auto rounded-2xl border border-white/10">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-white/[0.03] text-[11px] uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Serviço</th>
                  <th className="px-4 py-3 font-medium">Profissional</th>
                  <th className="px-4 py-3 font-medium">Preço</th>
                  <th className="px-4 py-3 font-medium">Duração</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {services.map((service) => {
                  const barberName = barbers.find((b) => b.id === (service.barberId ?? "senna"))?.name ?? "Caio Miranda";
                  return (
                    <tr key={service.id} className="border-t border-white/5">
                      <td className="px-4 py-3 font-medium text-white">{service.name}</td>
                      <td className="px-4 py-3 text-xs text-zinc-400">
                        <span className="inline-flex items-center rounded-md bg-white/5 px-2 py-0.5 text-xs text-zinc-300">
                          {barberName}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-army-300"><CurrencyDisplay value={formatBRL(service.price)} /></td>
                      <td className="px-4 py-3 text-zinc-300">{service.durationMin} min</td>
                      <td className="px-4 py-3">
                        {service.active ? (
                          <Badge tone="success">Ativo</Badge>
                        ) : (
                          <Badge tone="danger">Inativo</Badge>
                        )}
                      </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm" onClick={() => openEditService(service)}>
                          <Pencil className="h-4 w-4" />
                          Editar
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeletingServiceId(service.id)}
                        >
                          <Trash2 className="h-4 w-4 text-red-400" />
                          Excluir
                        </Button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-6">
        <div>
          <h2 className="text-sm font-semibold text-white">Assinaturas</h2>
          <p className="text-xs text-zinc-500">
            Clique em Editar para mudar nome, valor, cortes do mês e benefícios.
          </p>
        </div>
        {plans.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="Nenhum plano criado"
            description="Crie planos de assinatura para gerar receita recorrente."
            action={
              <Button onClick={() => openCreatePlan()}>
                <Plus className="h-4 w-4" />
                Novo plano
              </Button>
            }
          />
        ) : (
          groupedLines.map(({ line, items }) => (
            <section key={line.id} className="min-w-0 space-y-3">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">{line.title}</h3>
                  <p className="text-xs text-zinc-500">{line.hint}</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => openCreatePlan(line.id)}>
                  <Plus className="h-4 w-4" />
                  Adicionar
                </Button>
              </div>
              {items.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-zinc-500">
                  Nenhum plano neste grupo. Adicione quando quiser.
                </p>
              ) : (
                <motion.div
                  initial="hidden"
                  animate="visible"
                  variants={{ visible: { transition: { staggerChildren: 0.06 } } }}
                  className="grid auto-rows-fr grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
                >
                  {items.map((plan) => (
                    <PlanCard
                      key={plan.id}
                      plan={plan}
                      subscribers={subscriberCount.get(plan.id) ?? 0}
                      featured={plan.cutsPerMonth === 3}
                      barberName={barbers.find((b) => b.id === (plan.barberId ?? "senna"))?.name ?? "Caio Miranda"}
                      onEdit={() => openEditPlan(plan)}
                      onDelete={() => setDeletingPlanId(plan.id)}
                    />
                  ))}
                </motion.div>
              )}
            </section>
          ))
        )}
      </section>

      {planEditor !== null ? (
        <PlanFormModal
          key={planEditor.mode === "edit" ? planEditor.plan.id : `new-${planEditor.line}`}
          plan={planEditor.mode === "edit" ? planEditor.plan : null}
          line={planEditor.mode === "create" ? planEditor.line : undefined}
          onClose={() => setPlanEditor(null)}
        />
      ) : null}

      {serviceEditor !== null ? (
        <ServiceFormModal
          key={serviceEditor.mode === "edit" ? serviceEditor.service.id : "new-service"}
          service={serviceEditor.mode === "edit" ? serviceEditor.service : null}
          onClose={() => setServiceEditor(null)}
        />
      ) : null}

      <Modal
        open={deletingPlanId !== null}
        title="Excluir plano"
        onClose={() => {
          setDeletingPlanId(null);
          setDeleteError(null);
        }}
        maxWidth="max-w-sm"
      >
        <p className="text-sm text-zinc-400">
          Excluir o plano{" "}
          <span className="font-semibold text-white">{deletingPlan?.name ?? ""}</span> desvincula
          todos os assinantes. Essa ação não pode ser desfeita.
        </p>
        {deleteError ? (
          <p role="alert" className="mt-3 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
            {deleteError}
          </p>
        ) : null}
        <div className="mt-5 flex justify-end gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              setDeletingPlanId(null);
              setDeleteError(null);
            }}
          >
            Cancelar
          </Button>
          <Button variant="danger" disabled={deletingBusy} onClick={() => void confirmDeletePlan()}>
            <Trash2 className="h-4 w-4" />
            {deletingBusy ? "Excluindo..." : "Excluir plano"}
          </Button>
        </div>
      </Modal>

      <Modal
        open={deletingServiceId !== null}
        title="Excluir serviço"
        onClose={() => {
          setDeletingServiceId(null);
          setDeleteError(null);
        }}
        maxWidth="max-w-sm"
      >
        <p className="text-sm text-zinc-400">
          Excluir{" "}
          <span className="font-semibold text-white">{deletingService?.name ?? ""}</span> só funciona
          se não houver horários marcados com ele.
        </p>
        {deleteError ? (
          <p role="alert" className="mt-3 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
            {deleteError}
          </p>
        ) : null}
        <div className="mt-5 flex justify-end gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              setDeletingServiceId(null);
              setDeleteError(null);
            }}
          >
            Cancelar
          </Button>
          <Button variant="danger" disabled={deletingBusy} onClick={() => void confirmDeleteService()}>
            <Trash2 className="h-4 w-4" />
            {deletingBusy ? "Excluindo..." : "Excluir serviço"}
          </Button>
        </div>
      </Modal>
        </>
      ) : (
        <Recorrentistas />
      )}
    </div>
  );
}


interface PlanFormModalProps {
  plan: Plan | null;
  line?: PlanLineId;
  onClose: () => void;
}

const PLAN_MODAL_TABS: readonly SegmentedTabItem<"detalhes" | "checkout">[] = [
  { id: "detalhes", label: "Detalhes do plano", icon: ClipboardList },
  { id: "checkout", label: "Checkout / Links", icon: Check },
] as const;

function PlanFormModal({ plan, line, onClose }: PlanFormModalProps): ReactNode {
  const createPlan = useBarberStore((s) => s.createPlan);
  const updatePlan = useBarberStore((s) => s.updatePlan);
  const barbers = useBarberStore((s) => s.barbers);
  const session = useBarberStore((s) => s.session);
  const defaultBarberId = session?.barberId || "senna";

  const [form, setForm] = useState<PlanFormState>(() =>
    plan === null ? { ...emptyPlanForm(defaultBarberId), line: line ?? "club" } : planToForm(plan),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<"detalhes" | "checkout">("detalhes");

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    const parsed = parsePlanForm(form);
    if (typeof parsed === "string") {
      setError(parsed);
      return;
    }
    setSaving(true);
    const result = plan === null ? await createPlan(parsed) : await updatePlan(plan.id, parsed);
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onClose();
  }

  return (
    <Modal open title={plan === null ? "Novo plano" : "Editar plano"} onClose={onClose}>
      <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4" noValidate>
          <SegmentedTabs items={PLAN_MODAL_TABS} activeId={activeTab} onChange={setActiveTab} layoutId="plan-modal-tabs" size="sm" />
          
          <div className={cn("grid gap-4 sm:grid-cols-2", activeTab === "detalhes" ? "block" : "hidden")}>
        <SelectField
          label="Profissional Responsável"
          value={form.barberId}
          onChange={(e) => setForm((current) => ({ ...current, barberId: e.target.value }))}
          disabled={session?.role === "barbeiro"}
          wrapperClassName="sm:col-span-2"
        >
          {barbers.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Nome do plano"
          placeholder="Ex.: Senna Club — 3x"
          value={form.name}
          onChange={(e) => setForm((current) => ({ ...current, name: e.target.value }))}
        />
        <TextField
          label="Mensalidade (R$)"
          type="number"
          min={0}
          step="0.01"
          placeholder="150"
          value={form.price}
          onChange={(e) => setForm((current) => ({ ...current, price: e.target.value }))}
        />
        <SelectField
          label="Linha"
          value={form.line}
          onChange={(e) => setForm((current) => ({ ...current, line: parsePlanLine(e.target.value) }))}
          disabled={plan !== null}
        >
          {PLAN_LINES.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Cortes por mês (vazio = ilimitado)"
          type="number"
          min={1}
          step={1}
          placeholder="4"
          value={form.cutsPerMonth}
          onChange={(e) => setForm((current) => ({ ...current, cutsPerMonth: e.target.value }))}
        />
        <TextField
          label="Descrição"
          placeholder="Resumo de uma linha do plano"
          value={form.description}
          onChange={(e) => setForm((current) => ({ ...current, description: e.target.value }))}
          wrapperClassName="sm:col-span-2"
        />
        <TextField
          label="Data de início (opcional)"
          type="date"
          value={form.startDate}
          onChange={(e) => setForm((current) => ({ ...current, startDate: e.target.value }))}
        />
        <TextField
          label="Data de término / Validade (opcional)"
          type="date"
          value={form.endDate}
          onChange={(e) => setForm((current) => ({ ...current, endDate: e.target.value }))}
        />
        <SelectField
          label="Status"
          value={form.active ? "ativo" : "inativo"}
          onChange={(e) => setForm((current) => ({ ...current, active: e.target.value === "ativo" }))}
        >
          <option value="ativo">Ativo</option>
          <option value="inativo">Inativo</option>
        </SelectField>
        <label className="flex items-center gap-2 text-sm text-zinc-300">
          <input
            type="checkbox"
            checked={form.customPrice}
            onChange={(e) => setForm((current) => ({ ...current, customPrice: e.target.checked }))}
            className="h-4 w-4 rounded border-white/20 bg-ink-900 text-army-500 focus:ring-army-500/25"
          />
          Preço personalizado no checkout
        </label>
        <TextAreaField
          label="Benefícios (um por linha)"
          placeholder={"3 cortes por mês\nAgendamento prioritário"}
          value={form.benefits}
          onChange={(e) => setForm((current) => ({ ...current, benefits: e.target.value }))}
          wrapperClassName="sm:col-span-2"
          />
          </div>

          <div className={cn("flex flex-col gap-4", activeTab === "checkout" ? "flex" : "hidden")}>
            <div className="rounded-lg border border-army-900/40 bg-army-950/20 p-4">
              <h4 className="text-sm font-medium text-army-300 mb-1">Link de Pagamento (Mercado Pago, Stripe, etc)</h4>
              <p className="text-xs text-zinc-400 mb-4">Cole o link gerado pelo seu gateway de pagamento. Ele será exibido para o cliente ao assinar este plano.</p>
              <TextField
                label="URL do link de pagamento"
                placeholder="https://mpago.la/..."
                value={form.paymentLink}
                onChange={(e) => setForm((current) => ({ ...current, paymentLink: e.target.value }))}
              />
            </div>
          </div>
          
          {error ? (
          <p role="alert" className="sm:col-span-2 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Salvando..." : plan === null ? "Criar plano" : "Salvar alterações"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

interface ServiceFormModalProps {
  service: Service | null;
  onClose: () => void;
}

function ServiceFormModal({ service, onClose }: ServiceFormModalProps): ReactNode {
  const createService = useBarberStore((s) => s.createService);
  const updateService = useBarberStore((s) => s.updateService);
  const barbers = useBarberStore((s) => s.barbers);
  const session = useBarberStore((s) => s.session);
  const defaultBarberId = session?.barberId || "senna";

  const [form, setForm] = useState<ServiceFormState>(() =>
    service === null ? emptyServiceForm(defaultBarberId) : serviceToForm(service),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<"detalhes" | "checkout">("detalhes");

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    const parsed = parseServiceForm(form);
    if (typeof parsed === "string") {
      setError(parsed);
      return;
    }
    setSaving(true);
    const result =
      service === null ? await createService(parsed) : await updateService(service.id, parsed);
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onClose();
  }

  return (
    <Modal open title={service === null ? "Novo serviço" : "Editar serviço"} onClose={onClose}>
      <form onSubmit={(event) => void handleSubmit(event)} className="grid gap-4 sm:grid-cols-2" noValidate>
        <SelectField
          label="Profissional Responsável"
          value={form.barberId}
          onChange={(e) => setForm((current) => ({ ...current, barberId: e.target.value }))}
          disabled={session?.role === "barbeiro"}
          wrapperClassName="sm:col-span-2"
        >
          {barbers.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Nome"
          placeholder="Ex.: Corte + Barba"
          value={form.name}
          onChange={(e) => setForm((current) => ({ ...current, name: e.target.value }))}
          wrapperClassName="sm:col-span-2"
        />
        <TextField
          label="Preço (R$)"
          type="number"
          min={0}
          step="0.01"
          placeholder="100"
          value={form.price}
          onChange={(e) => setForm((current) => ({ ...current, price: e.target.value }))}
        />
        <SelectField
          label="Duração"
          value={form.durationMin}
          onChange={(e) => setForm((current) => ({ ...current, durationMin: e.target.value }))}
        >
          {DURATION_OPTIONS.map((minutes) => (
            <option key={minutes} value={String(minutes)}>
              {minutes} minutos
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Status"
          value={form.active ? "ativo" : "inativo"}
          onChange={(e) => setForm((current) => ({ ...current, active: e.target.value === "ativo" }))}
          wrapperClassName="sm:col-span-2"
        >
          <option value="ativo">Ativo na agenda</option>
          <option value="inativo">Oculto</option>
        </SelectField>
        {error ? (
          <p role="alert" className="sm:col-span-2 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Salvando..." : service === null ? "Criar serviço" : "Salvar alterações"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

interface PlanCardProps {
  plan: Plan;
  subscribers: number;
  featured: boolean;
  barberName?: string;
  onEdit: () => void;
  onDelete: () => void;
}

function PlanCard({ plan, subscribers, featured, barberName, onEdit, onDelete }: PlanCardProps): ReactNode {
  return (
    <motion.div
      layout={false}
      variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0 } }}
      transition={{ type: "spring", stiffness: 300, damping: 26 }}
      className="min-w-0 h-full"
    >
      <div className={featured ? "shiny-border h-full rounded-2xl" : "h-full"}>
        <Card
          className={`relative z-[1] flex h-full flex-col gap-3 p-4 sm:p-5 ${
            featured ? "border-transparent bg-transparent" : ""
          }`}
        >
          <div className="flex min-w-0 items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="truncate text-base font-semibold text-white">{plan.name}</h3>
                {barberName ? (
                  <span className="inline-flex shrink-0 items-center rounded-md bg-white/5 border border-white/10 px-1.5 py-0.5 text-[10px] text-zinc-300">
                    {barberName}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-zinc-500">{plan.description}</p>
            </div>
            {!plan.active ? <Badge tone="danger">Inativo</Badge> : null}
          </div>

          <div className="flex items-baseline gap-1">
            {plan.price === 0 ? (
              <span className="text-xl font-bold tracking-tight text-army-300">
                Gratuito / Isento
              </span>
            ) : (
              <>
                <span className="text-2xl font-bold tracking-tight text-army-300">
                  <CurrencyDisplay value={formatBRL(plan.price)} />
                </span>
                <span className="text-xs text-zinc-500">/mês</span>
              </>
            )}
          </div>

          {(plan.startDate || plan.endDate) && (
            <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5 text-xs text-zinc-300">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-army-400" />
              <span className="truncate">
                {plan.startDate && plan.endDate
                  ? `Vigência: ${formatISODate(plan.startDate)} a ${formatISODate(plan.endDate)}`
                  : plan.startDate
                    ? `Início: ${formatISODate(plan.startDate)}`
                    : `Válido até: ${formatISODate(plan.endDate!)}`}
              </span>
            </div>
          )}

          <ul className="min-w-0 flex-1 space-y-1.5">
            {plan.benefits.map((benefit, index) => (
              <li key={`${plan.id}-b-${index}`} className="flex min-w-0 items-start gap-2 text-xs leading-snug text-zinc-300">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-army-500" />
                <span className="min-w-0 break-words">{benefit}</span>
              </li>
            ))}
          </ul>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-3">
            <span className="flex items-center gap-1.5 text-xs text-zinc-500">
              <Users className="h-3.5 w-3.5" />
              {subscribers} assinante(s)
            </span>
            <div className="flex gap-1">
              <Button variant="secondary" size="sm" onClick={onEdit}>
                <Pencil className="h-4 w-4" />
                Editar
              </Button>
              <Button variant="ghost" size="sm" onClick={onDelete}>
                <Trash2 className="h-4 w-4 text-red-400" />
                Excluir
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </motion.div>
  );
}


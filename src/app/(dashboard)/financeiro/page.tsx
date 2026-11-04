"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  Scissors,
  Store,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedTabs, type SegmentedTabItem } from "@/components/ui/segmented-tabs";
import { useSubscriptions } from "@/components/billing/use-subscriptions";
import { useBarberStore } from "@/lib/store";
import type { Expense, ExpenseKind } from "@/lib/types";
import { expenseSchema, firstZodError, type ExpenseInput } from "@/lib/validation";
import {
  cn,
  currentMonthKey,
  formatBRL,
  formatMonthKey,
  shiftMonthKey,
  todayISO,
} from "@/lib/utils";
import { BarberFinanceTab } from "./components/barber-finance-tab";
import { ShopFinanceTab } from "./components/shop-finance-tab";
import { ConsolidatedFinanceTab } from "./components/consolidated-finance-tab";
import { ToggleValuesButton } from "@/components/ui/values-visibility";

import { isShopExpense } from "@/lib/finance";

type FinanceTab = "barbearia" | "senna-shop" | "consolidado";

const FINANCE_TABS: readonly SegmentedTabItem<FinanceTab>[] = [
  { id: "barbearia", label: "Cortes & Planos", icon: Scissors },
  { id: "senna-shop", label: "Loja", icon: Store },
  { id: "consolidado", label: "Consolidado Geral", icon: Layers },
] as const;

interface ExpenseFormState {
  description: string;
  amount: string;
  kind: ExpenseKind;
  category: string;
  date: string;
  recurring: boolean;
}

function emptyExpenseForm(): ExpenseFormState {
  return {
    description: "",
    amount: "",
    kind: "variavel",
    category: "Barbearia / Geral",
    date: todayISO(),
    recurring: false,
  };
}

export default function FinancePage(): ReactNode {
  const appointments = useBarberStore((s) => s.appointments);
  const sales = useBarberStore((s) => s.sales);
  const products = useBarberStore((s) => s.products);
  const expenses = useBarberStore((s) => s.expenses);
  const clients = useBarberStore((s) => s.clients);
  const plans = useBarberStore((s) => s.plans);
  const barbers = useBarberStore((s) => s.barbers);
  const session = useBarberStore((s) => s.session);
  const createExpense = useBarberStore((s) => s.createExpense);
  const updateExpense = useBarberStore((s) => s.updateExpense);
  const deleteExpense = useBarberStore((s) => s.deleteExpense);
  const { subscriptions } = useSubscriptions();

  const isBarber = session?.role === "barbeiro";
  const [selectedBarberId, setSelectedBarberId] = useState<string>("all");

  const [activeTab, setActiveTab] = useState<FinanceTab>("barbearia");

  // Ocultar "Consolidado Geral" para role 'barbeiro'
  const financeTabs = useMemo(() => {
    if (isBarber) {
      return FINANCE_TABS.filter((t) => t.id !== "consolidado");
    }
    return FINANCE_TABS;
  }, [isBarber]);

  const currentTab = isBarber && activeTab === "consolidado" ? "barbearia" : activeTab;
  const [monthKey, setMonthKey] = useState<string>(currentMonthKey());
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null);
  const [isDeletingExpense, setIsDeletingExpense] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [form, setForm] = useState<ExpenseFormState>(emptyExpenseForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Barbeiro ativo no escopo da aba de barbearia:
  // Se for barbeiro parceiro logado, fixa no seu ID.
  // Se for o gestor, respeita a seleção ("all", "senna", "barber-2", etc.).
  const activeBarberId = isBarber ? (session?.barberId ?? "barber-2") : selectedBarberId;

  const scopedAppointments = useMemo(() => {
    if (activeBarberId === "all") return appointments;
    return appointments.filter((a) => (a.barberId ?? "senna") === activeBarberId);
  }, [appointments, activeBarberId]);

  const scopedPlans = useMemo(() => {
    if (activeBarberId === "all") return plans;
    return plans.filter((p) => (p.barberId ?? "senna") === activeBarberId);
  }, [plans, activeBarberId]);

  const scopedSubscriptions = useMemo(() => {
    if (!subscriptions) return [];
    if (activeBarberId === "all") return subscriptions;
    const allowedPlanIds = new Set(scopedPlans.map((p) => p.id));
    return subscriptions.filter(
      (sub) =>
        allowedPlanIds.has(sub.planId) ||
        sub.barberId === activeBarberId ||
        (activeBarberId === "senna" && (sub.barberId === "barbearia-caio" || !sub.barberId)),
    );
  }, [subscriptions, activeBarberId, scopedPlans]);

  const scopedClients = useMemo(() => {
    if (activeBarberId === "all") return clients;
    const allowedPlanIds = new Set(scopedPlans.map((p) => p.id));
    return clients.filter(
      (c) =>
        (c.planId && allowedPlanIds.has(c.planId)) ||
        (c.preferredBarberId && c.preferredBarberId === activeBarberId),
    );
  }, [clients, activeBarberId, scopedPlans]);

  const scopedExpenses = useMemo(() => {
    // Isolamento financeiro por profissional:
    // Se "all" (gestor), traz todas as despesas da barbearia (exceto Senna Shop).
    // Se barbeiro específico ativo (Caio ou Will), filtra estritamente por barberId.
    if (activeBarberId === "all") {
      return expenses.filter((e) => !isShopExpense(e));
    }
    return expenses.filter(
      (e) => (e.barberId ?? "senna") === activeBarberId && !isShopExpense(e),
    );
  }, [expenses, activeBarberId]);

  function handleOpenCreate(defaultCategory?: string): void {
    const base = emptyExpenseForm();
    if (defaultCategory) {
      base.category = defaultCategory;
    } else if (activeTab === "senna-shop") {
      base.category = "Senna Shop / Estoque";
    } else if (activeTab === "barbearia") {
      base.category = "Barbearia / Geral";
    }
    setForm(base);
    setEditingExpenseId(null);
    setFormError(null);
    setModalOpen(true);
  }

  function handleOpenEdit(expense: Expense): void {
    setForm({
      description: expense.description,
      amount: String(expense.amount),
      kind: expense.kind,
      category: expense.category,
      date: expense.date,
      recurring: expense.recurring,
    });
    setEditingExpenseId(expense.id);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleConfirmDeleteExpense(): Promise<void> {
    if (!deletingExpense || isDeletingExpense) return;
    setIsDeletingExpense(true);
    setDeleteError(null);
    const result = await deleteExpense(deletingExpense.id);
    setIsDeletingExpense(false);
    if (!result.ok) {
      setDeleteError(result.error);
    } else {
      setDeletingExpense(null);
      setSuccessToast("Despesa removida com sucesso.");
      setTimeout(() => setSuccessToast(null), 3000);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);
    const rawAmount = form.amount.trim().replace(",", ".");
    const payload = {
      description: form.description.trim(),
      amount: Number(rawAmount),
      kind: form.kind,
      category: form.category.trim() || "Geral",
      date: form.date,
      recurring: form.recurring,
    };
    const parsed = expenseSchema.safeParse(payload);
    if (!parsed.success) {
      setFormError(firstZodError(parsed.error));
      return;
    }
    setSubmitting(true);
    const input: ExpenseInput = parsed.data;
    const result =
      editingExpenseId !== null
        ? await updateExpense(editingExpenseId, input)
        : await createExpense(input);
    setSubmitting(false);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    const isEdit = editingExpenseId !== null;
    setForm(emptyExpenseForm());
    setEditingExpenseId(null);
    setModalOpen(false);
    setSuccessToast(
      isEdit ? "Despesa atualizada com sucesso!" : "Despesa lançada com sucesso!",
    );
    setTimeout(() => setSuccessToast(null), 3000);
  }

  const headerDescription =
    currentTab === "barbearia"
      ? "Gestão exclusiva de receitas de cortes, planos e despesas operacionais da barbearia."
      : currentTab === "senna-shop"
        ? "Apuração contínua por ciclo de estoque da Loja. Despesa em Estoque inicia novo ciclo; reposições somam ao custo ativo."
        : "Visão executiva unificada das finanças da Barbearia e Loja de Produtos.";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financeiro"
        description={headerDescription}
        actions={
          currentTab === "senna-shop" ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-800/40 bg-emerald-950/20 px-3 py-1.5 text-xs text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="font-medium">Apuração por Ciclo Contínuo</span>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <ToggleValuesButton />
              <div className="flex items-center justify-between sm:justify-center gap-2 w-full sm:w-auto bg-white/[0.03] sm:bg-transparent border border-white/10 sm:border-0 rounded-xl p-1 sm:p-0">
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label="Mês anterior"
                  className="h-8 w-8 sm:h-9 sm:w-9 p-0 shrink-0"
                  onClick={() => setMonthKey((k) => shiftMonthKey(k, -1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="min-w-32 sm:min-w-36 text-center text-xs sm:text-sm font-semibold text-white tracking-tight">
                  {formatMonthKey(monthKey)}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label="Próximo mês"
                  className="h-8 w-8 sm:h-9 sm:w-9 p-0 shrink-0"
                  onClick={() => setMonthKey((k) => shiftMonthKey(k, 1))}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )
        }
      />

      <SegmentedTabs
        items={financeTabs}
        activeId={currentTab}
        onChange={setActiveTab}
        layoutId="finance-tab-pill"
      />

      {successToast && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-800/60 bg-emerald-950/40 p-3 text-xs text-emerald-300 shadow-[0_0_15px_-3px_rgba(52,211,153,0.15)]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{successToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessToast(null)}
            className="text-emerald-400/80 hover:text-emerald-200 ml-3"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {actionError && (
        <div className="flex items-center justify-between rounded-xl border border-rose-800/60 bg-rose-950/40 p-3 text-xs text-rose-300 shadow-[0_0_15px_-3px_rgba(244,63,94,0.15)]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-rose-400/80 hover:text-rose-200 ml-3"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Renderização Condicional da Aba Ativa */}
      {currentTab === "barbearia" && (
        <BarberFinanceTab
          monthKey={monthKey}
          appointments={scopedAppointments}
          clients={scopedClients}
          plans={scopedPlans}
          expenses={scopedExpenses}
          subscriptions={scopedSubscriptions}
          onOpenCreateExpense={handleOpenCreate}
          onOpenEditExpense={handleOpenEdit}
          onRequestDeleteExpense={(expense) => {
            setDeletingExpense(expense);
            setDeleteError(null);
          }}
        />
      )}

      {currentTab === "senna-shop" && (
        <ShopFinanceTab
          monthKey={monthKey}
          sales={sales}
          products={products}
          expenses={expenses}
          onOpenCreateExpense={handleOpenCreate}
          onOpenEditExpense={handleOpenEdit}
          onRequestDeleteExpense={(expense) => {
            setDeletingExpense(expense);
            setDeleteError(null);
          }}
        />
      )}

      {currentTab === "consolidado" && !isBarber && (
        <ConsolidatedFinanceTab
          monthKey={monthKey}
          appointments={appointments}
          sales={sales}
          expenses={expenses}
          clients={clients}
          plans={plans}
          subscriptions={subscriptions}
          onOpenCreateExpense={handleOpenCreate}
          onOpenEditExpense={handleOpenEdit}
          onRequestDeleteExpense={(expense) => {
            setDeletingExpense(expense);
            setDeleteError(null);
          }}
        />
      )}

      {/* Modal Unificado de Lançamento / Edição de Despesa */}
      <Modal
        open={modalOpen}
        title={editingExpenseId === null ? "Lançar despesa" : "Editar despesa"}
        onClose={() => {
          setModalOpen(false);
          setEditingExpenseId(null);
        }}
      >
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
          <TextField
            label="Descrição do gasto"
            placeholder="Ex.: Aluguel, Conta de Luz, Reposição Pomadas"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            wrapperClassName="sm:col-span-2"
            required
            autoFocus
          />
          <TextField
            label="Valor (R$)"
            type="number"
            min={0}
            step="0.01"
            placeholder="350.00"
            value={form.amount}
            onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
            required
          />
          <SelectField
            label="Tipo de gasto"
            value={form.kind}
            onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as ExpenseKind }))}
          >
            <option value="fixa">Gasto fixo (mensal)</option>
            <option value="variavel">Gasto variável (pontual)</option>
          </SelectField>
          <SelectField
            label="Unidade / Categoria"
            value={form.category}
            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
          >
            <optgroup label="Barbearia (Cortes & Planos)">
              <option value="Barbearia / Geral">Barbearia / Geral</option>
              <option value="Barbearia / Aluguel">Barbearia / Aluguel</option>
              <option value="Barbearia / Insumos">Barbearia / Insumos de Corte</option>
            </optgroup>
            <optgroup label="Senna Shop">
              <option value="Senna Shop / Estoque">Senna Shop / Estoque & Reposição</option>
              <option value="Senna Shop / Bebidas">Senna Shop / Bebidas (Bar)</option>
              <option value="Senna Shop / Produtos">Senna Shop / Produtos (Cosméticos)</option>
              <option value="Senna Shop / Insumos">Senna Shop / Embalagens & Sacolas</option>
            </optgroup>
            <optgroup label="Administrativo / Marketing">
              <option value="Marketing">Marketing / Tráfego Pago</option>
              <option value="Outros">Outros</option>
            </optgroup>
          </SelectField>

          {form.category === "Senna Shop / Estoque" && (
            <div className="sm:col-span-2 rounded-xl border border-emerald-800/40 bg-emerald-950/20 p-2.5 text-xs text-emerald-300">
              ⚡ <strong>Marco Zero (Novo Ciclo):</strong> Lançar nesta categoria fecha o ciclo anterior do Senna Shop e inicia um novo ciclo com contagem zerada a partir desta data.
            </div>
          )}
          {(form.category === "Senna Shop / Bebidas" || form.category === "Senna Shop / Produtos") && (
            <div className="sm:col-span-2 rounded-xl border border-sky-800/40 bg-sky-950/20 p-2.5 text-xs text-sky-300">
              ➕ <strong>Reposição Cumulativa:</strong> Esta despesa será somada ao custo do ciclo atual do Senna Shop, adicionando-se à despesa de estoque anterior.
            </div>
          )}

          <TextField
            label="Data de competência"
            type="date"
            value={form.date}
            onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
            required
          />
          <label className="flex items-center gap-2 text-sm text-zinc-300 sm:col-span-2">
            <input
              type="checkbox"
              checked={form.recurring}
              onChange={(e) => setForm((f) => ({ ...f, recurring: e.target.checked }))}
              className="h-4 w-4 rounded border-white/20 bg-ink-900 text-army-500 focus:ring-army-500/25"
            />
            Despesa recorrente (vale em todos os meses a partir desta data)
          </label>
          {formError ? (
            <p role="alert" className="sm:col-span-2 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
              {formError}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 sm:col-span-2 pt-2">
            <Button
              variant="ghost"
              onClick={() => {
                setModalOpen(false);
                setEditingExpenseId(null);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? "Salvando..."
                : editingExpenseId === null
                  ? "Lançar despesa"
                  : "Salvar alterações"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal de Confirmação de Exclusão */}
      <Modal
        open={deletingExpense !== null}
        title="Excluir despesa"
        onClose={() => {
          if (!isDeletingExpense) {
            setDeletingExpense(null);
            setDeleteError(null);
          }
        }}
        maxWidth="max-w-sm"
      >
        <p className="text-sm text-zinc-400">
          Tem certeza que deseja excluir a despesa{" "}
          <span className="font-semibold text-white">
            {deletingExpense?.description ?? ""}
          </span>{" "}
          no valor de{" "}
          <span className="font-semibold text-red-300">
            {deletingExpense ? formatBRL(deletingExpense.amount) : ""}
          </span>
          ? Essa ação recalculará as métricas financeiras.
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
              setDeletingExpense(null);
              setDeleteError(null);
            }}
            disabled={isDeletingExpense}
          >
            Cancelar
          </Button>
          <Button
            variant="danger"
            disabled={isDeletingExpense}
            onClick={() => void handleConfirmDeleteExpense()}
          >
            <Trash2 className="h-4 w-4" />
            {isDeletingExpense ? "Excluindo..." : "Excluir despesa"}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

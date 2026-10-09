const fs = require("fs");
let code = fs.readFileSync("src/app/(dashboard)/planos/page.tsx", "utf8");

code = code.replace("line: PlanLineId;\n}", "line: PlanLineId;\n  paymentLink: string;\n}");

code = code.replace("line: \"club\",\n    };", "line: \"club\",\n      paymentLink: \"\",\n    };");

code = code.replace("line: resolvePlanLine(plan),\n    };", "line: resolvePlanLine(plan),\n      paymentLink: plan.paymentLink ?? \"\",\n    };");

code = code.replace("endDate: form.endDate || null,\n  };", "endDate: form.endDate || null,\n    paymentLink: form.paymentLink || null,\n  };");

const searchModal = `function PlanFormModal({ plan, line, onClose }: PlanFormModalProps): ReactNode {
  const createPlan = useBarberStore((s) => s.createPlan);
  const updatePlan = useBarberStore((s) => s.updatePlan);
  const barbers = useBarberStore((s) => s.barbers);
  const session = useBarberStore((s) => s.session);
  const defaultBarberId = session?.barberId || "senna";

  const [form, setForm] = useState<PlanFormState>(() =>
    plan === null ? { ...emptyPlanForm(defaultBarberId), line: line ?? "club" } : planToForm(plan),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);`;

const replacementModal = `const PLAN_MODAL_TABS: readonly SegmentedTabItem<"detalhes" | "checkout">[] = [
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
  const [activeTab, setActiveTab] = useState<"detalhes" | "checkout">("detalhes");`;

code = code.replace(searchModal, replacementModal);

const searchForm = `<form onSubmit={(event) => void handleSubmit(event)} className="grid gap-4 sm:grid-cols-2" noValidate>`;
const replacementForm = `<form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4" noValidate>
        <SegmentedTabs items={PLAN_MODAL_TABS} activeId={activeTab} onChange={setActiveTab} layoutId="plan-modal-tabs" size="sm" />
        <div className={cn("grid gap-4 sm:grid-cols-2", activeTab === "detalhes" ? "block" : "hidden")}>`;

code = code.replace(searchForm, replacementForm);

const searchEnd = `wrapperClassName="sm:col-span-2"
          />`;
const replacementEnd = `wrapperClassName="sm:col-span-2"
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
        </div>`;

code = code.replace(searchEnd, replacementEnd);

fs.writeFileSync("src/app/(dashboard)/planos/page.tsx", code);

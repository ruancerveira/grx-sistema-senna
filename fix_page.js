const fs = require("fs");
let code = fs.readFileSync("src/app/(dashboard)/planos/page.tsx", "utf8");

// 1. PlanFormState
code = code.replace(/line: PlanLineId;\n}/g, "line: PlanLineId;\n  paymentLink: string;\n}");

// 2. emptyPlanForm
code = code.replace(/line: "club",\n    };/g, "line: \"club\",\n      paymentLink: \"\",\n    };");

// 3. planToForm
code = code.replace(/line: resolvePlanLine\(plan\),\n    };/g, "line: resolvePlanLine(plan),\n      paymentLink: plan.paymentLink ?? \"\",\n    };");

// 4. parsePlanForm
code = code.replace(/endDate: form\.endDate \|\| null,\n  };/g, "endDate: form.endDate || null,\n    paymentLink: form.paymentLink || null,\n  };");

// 5. PlanFormModal
const modalRegex = /function PlanFormModal\(\{ plan, line, onClose \}: PlanFormModalProps\): ReactNode \{\s+const createPlan = useBarberStore\(\(s\) => s\.createPlan\);\s+const updatePlan = useBarberStore\(\(s\) => s\.updatePlan\);\s+const barbers = useBarberStore\(\(s\) => s\.barbers\);\s+const session = useBarberStore\(\(s\) => s\.session\);\s+const defaultBarberId = session\?\.barberId \|\| "senna";\s+const \[form, setForm\] = useState<PlanFormState>\(\(\) =>\s+plan === null \? emptyPlanForm\(defaultBarberId\) : planToForm\(plan\),\s+\);\s+const \[error, setError\] = useState<string \| null>\(null\);\s+const \[saving, setSaving\] = useState<boolean>\(false\);/;

const modalReplacement = `const PLAN_MODAL_TABS: readonly SegmentedTabItem<"detalhes" | "checkout">[] = [
  { id: "detalhes", label: "Detalhes do plano" },
  { id: "checkout", label: "Checkout / Links" },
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

code = code.replace(modalRegex, modalReplacement);

// 6. Replacing the form interior
const formStartRegex = /<form onSubmit=\{\(event\) => void handleSubmit\(event\)\} className="grid gap-4 sm:grid-cols-2" noValidate>/;
const formStartReplacement = `<form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4" noValidate>
          <SegmentedTabs items={PLAN_MODAL_TABS} activeId={activeTab} onChange={setActiveTab} layoutId="plan-modal-tabs" size="sm" />
          
          <div className={cn("grid gap-4 sm:grid-cols-2", activeTab === "detalhes" ? "block" : "hidden")}>`;
code = code.replace(formStartRegex, formStartReplacement);

const formEndRegex = /<TextAreaField\s+label="Benef.cios \(um por linha\)"[\s\S]*?wrapperClassName="sm:col-span-2"\s+\/>/m;
const formEndReplacement = `<TextAreaField
            label="Benefícios (um por linha)"
            placeholder={"3 cortes por mês\\nAgendamento prioritário"}
            value={form.benefits}
            onChange={(e) => setForm((current) => ({ ...current, benefits: e.target.value }))}
            wrapperClassName="sm:col-span-2"
          />
          </div>

          <div className={cn("flex flex-col gap-4", activeTab === "checkout" ? "flex" : "hidden")}>
            <div className="rounded-lg border border-army-900/40 bg-army-950/20 p-4">
              <h4 className="text-sm font-medium text-army-300 mb-1">Link de Pagamento (Mercado Pago, Stripe, etc)</h4>
              <p className="text-xs text-zinc-400 mb-4">Cole o link gerado pelo seu gateway de pagamento. Ele será exibido para o cliente ao escolher este plano.</p>
              <TextField
                placeholder="https://mpago.la/..."
                value={form.paymentLink}
                onChange={(e) => setForm((current) => ({ ...current, paymentLink: e.target.value }))}
              />
            </div>
          </div>`;
code = code.replace(formEndRegex, formEndReplacement);

fs.writeFileSync("src/app/(dashboard)/planos/page.tsx", code);

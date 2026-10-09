const fs = require("fs");
let code = fs.readFileSync("src/app/(dashboard)/planos/page.tsx", "utf8");

// 1. PlanFormState
code = code.replace(/line: PlanLineId;\n}/, "line: PlanLineId;\n  paymentLink: string;\n}");

// 2. emptyPlanForm
code = code.replace(/line: "club",\n    };/, "line: \"club\",\n      paymentLink: \"\",\n    };");

// 3. planToForm
code = code.replace(/line: resolvePlanLine\(plan\),\n    };/, "line: resolvePlanLine(plan),\n      paymentLink: plan.paymentLink ?? \"\",\n    };");

// 4. parsePlanForm
code = code.replace(/endDate: form\.endDate \|\| null,\n  };/, "endDate: form.endDate || null,\n    paymentLink: form.paymentLink || null,\n  };");

// 5. PLAN_MODAL_TABS
const modalRegex = /function PlanFormModal\(\{ plan, line, onClose \}: PlanFormModalProps\): ReactNode \{/g;
const modalReplacement = `const PLAN_MODAL_TABS: readonly SegmentedTabItem<"detalhes" | "checkout">[] = [
  { id: "detalhes", label: "Detalhes do plano", icon: ClipboardList },
  { id: "checkout", label: "Checkout / Links", icon: Check },
] as const;

function PlanFormModal({ plan, line, onClose }: PlanFormModalProps): ReactNode {`;
code = code.replace(modalRegex, modalReplacement);

// 6. activeTab state
const stateRegex = /const \[saving, setSaving\] = useState<boolean>\(false\);/g;
code = code.replace(stateRegex, `const [saving, setSaving] = useState<boolean>(false);\n  const [activeTab, setActiveTab] = useState<"detalhes" | "checkout">("detalhes");`);

// 7. Form tags
const formStartRegex = /<form onSubmit=\{\(event\) => void handleSubmit\(event\)\} className="grid gap-4 sm:grid-cols-2" noValidate>/;
const formStartReplacement = `<form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4" noValidate>
          <SegmentedTabs items={PLAN_MODAL_TABS} activeId={activeTab} onChange={setActiveTab} layoutId="plan-modal-tabs" size="sm" />
          
          <div className={cn("grid gap-4 sm:grid-cols-2", activeTab === "detalhes" ? "block" : "hidden")}>`;
code = code.replace(formStartRegex, formStartReplacement);

// 8. Form end tags
const formEndRegex = /wrapperClassName="sm:col-span-2"\s+\/>\s+\{error \?/m;
const formEndReplacement = `wrapperClassName="sm:col-span-2"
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
          
          {error ?`;
code = code.replace(formEndRegex, formEndReplacement);

fs.writeFileSync("src/app/(dashboard)/planos/page.tsx", code);

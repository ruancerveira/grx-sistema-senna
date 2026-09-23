
const fs = require("fs");
let code = fs.readFileSync("src/app/(dashboard)/planos/page.tsx", "utf8");

// 1. imports
code = code.replace(
  "import { SubscriptionLinkCard }",
  "import { SellPlanModal } from \"@/components/plans/sell-plan-modal\";\nimport { SubscriptionLinkCard }"
);

// 2. state
code = code.replace(
  "const [activeTab, setActiveTab] = useState<\"planos\" | \"servicos\">(\"planos\");",
  "const [activeTab, setActiveTab] = useState<\"planos\" | \"servicos\">(\"planos\");\n  const [isSellModalOpen, setIsSellModalOpen] = useState(false);\n  const clients = useBarberStore((s) => s.clients);"
);

// 3. actions in PageHeader
const actionsRegex = /actions=\{[\s\S]*?<Button onClick=\{openCreatePlan\}\>[\s\S]*?<Plus className="h-4 w-4" \/\>[\s\S]*?Novo plano[\s\S]*?<\/Button>[\s\S]*?\}/;
const newActions = `actions={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setIsSellModalOpen(true)}>
              Vender Plano (Manual)
            </Button>
            <Button onClick={openCreatePlan}>
              <Plus className="h-4 w-4" />
              Novo plano
            </Button>
          </div>
        }`;
code = code.replace(actionsRegex, newActions);

// 4. insert modal
const modalJsx = `      <SellPlanModal
        isOpen={isSellModalOpen}
        onClose={() => setIsSellModalOpen(false)}
        clients={clients}
        plans={plans}
      />\n`;

code = code.replace(
  "return (\n    <div className=\"space-y-10\">\n",
  "return (\n    <div className=\"space-y-10\">\n" + modalJsx
);

fs.writeFileSync("src/app/(dashboard)/planos/page.tsx", code);


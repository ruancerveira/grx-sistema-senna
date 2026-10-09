const fs = require("fs");
let code = fs.readFileSync("src/app/(dashboard)/planos/page.tsx", "utf8");
code = code.replace(
  /paymentLink: plan\.paymentLink \?\? "",/g,
  "paymentLink: plan.paymentLink || getMercadoPagoLink(plan) || \"\","
);
// Make sure getMercadoPagoLink is imported
if (!code.includes("getMercadoPagoLink")) {
  code = code.replace(
    /import \{ parsePlanLine, resolvePlanLine, sortPlansStable/g,
    "import { getMercadoPagoLink } from \"@/lib/mercadopago/plan-links\";\nimport { parsePlanLine, resolvePlanLine, sortPlansStable"
  );
}
fs.writeFileSync("src/app/(dashboard)/planos/page.tsx", code);

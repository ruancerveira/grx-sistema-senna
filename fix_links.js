const fs = require("fs");
let code = fs.readFileSync("src/lib/mercadopago/plan-links.ts", "utf8");

code = code.replace(
  "export function getMercadoPagoLink(plan: { id: string; customPrice?: boolean; name?: string } | string): string | null {",
  "export function getMercadoPagoLink(plan: { id: string; customPrice?: boolean; name?: string; paymentLink?: string | null } | string): string | null {\n  if (typeof plan === \"object\" && plan.paymentLink) return plan.paymentLink;"
);

fs.writeFileSync("src/lib/mercadopago/plan-links.ts", code);

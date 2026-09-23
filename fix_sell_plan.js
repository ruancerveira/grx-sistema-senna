
const fs = require("fs");
let code = fs.readFileSync("src/lib/db/repo.ts", "utf8");

const newFunc = `export async function sellPlan(actor: string, clientId: string, planId: string, paymentMethod: string): Promise<StoreResult> {
  const db = admin();
  // Pega o preco do plano
  const { data: plan } = await db.from("plans").select("price").eq("id", planId).single();
  if (!plan) return { ok: false, error: "Plano não encontrado." };

  let feeAmount = 0;
  let netPrice = Number(plan.price);

  if (paymentMethod) {
    const { data: fee } = await db.from("payment_fees_config").select("fee_percentage").eq("module", "plan").eq("method", paymentMethod).maybeSingle();
    if (fee) {
      const pct = Number(fee.fee_percentage);
      feeAmount = netPrice * (pct / 100);
      netPrice = netPrice - feeAmount;
    }
  }

  const { error } = await db.from("clients").update({
    plan_id: planId,
    payment_method: paymentMethod,
    fee_amount: feeAmount,
    net_price: netPrice
  }).eq("id", clientId);

  if (error) return { ok: false, error: "Falha ao vincular plano." };

  await writeAudit(actor, "editar", "cliente", clientId, \`Plano vinculado (Venda via \${paymentMethod}).\`);
  return { ok: true };
}

export async function insertExpense`;

code = code.replace("export async function insertExpense", newFunc);
fs.writeFileSync("src/lib/db/repo.ts", code);


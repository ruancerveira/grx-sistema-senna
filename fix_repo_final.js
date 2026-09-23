const fs = require('fs');
let code = fs.readFileSync('src/lib/db/repo.ts', 'utf8');

// The messed up part starts around 'export async function insertClient' and ends around 'plan_end_date: input.planEndDate ?? null,'

const fixedBlock = \unction catalogPrice(services: Service[], serviceId: string): number | null {
  return services.find((item) => item.id === serviceId)?.price ?? null;
}

export async function insertClient(actor: string, input: ClientInput, id?: string): Promise<void> {
  const payload: any = {
      name: input.name,
      phone: input.phone,
      address: input.address,
      email: input.email,
      plan_id: input.planId,
      default_price: input.defaultPrice,
      notes: input.notes,
      custom_cuts: input.customCuts ?? 0,
      custom_beards: input.customBeards ?? 0,
      custom_eyebrows: input.customEyebrows ?? 0,
      plan_start_date: input.planStartDate ?? null,
      plan_end_date: input.planEndDate ?? null,
      payment_method: input.paymentMethod ?? null,
      fee_amount: input.feeAmount ?? null,
      net_price: input.netPrice ?? null,
  };
  if (id) payload.id = id;

  const { data, error } = await admin()
    .from("clients")
    .insert(payload)
    .select("id")
    .single();
  if (error) fail(error, "Falha ao criar cliente.");
  await writeAudit(actor, "criar", "cliente", data?.id ?? null, \\\Cliente "\\\" cadastrado.\\\);
}

export async function patchClient(actor: string, id: string, input: ClientInput): Promise<void> {
  const { error } = await admin()
    .from("clients")
    .update({
      name: input.name,
      phone: input.phone,
      address: input.address,
      email: input.email,
      plan_id: input.planId,
      default_price: input.defaultPrice,
      notes: input.notes,
      custom_cuts: input.customCuts ?? 0,
      custom_beards: input.customBeards ?? 0,
      custom_eyebrows: input.customEyebrows ?? 0,
      plan_start_date: input.planStartDate ?? null,
      plan_end_date: input.planEndDate ?? null,\;

// We'll just replace everything between 'function catalogPrice' and 'plan_end_date: input.planEndDate ?? null,'
const startMarker = 'function catalogPrice';
const endMarker = 'plan_end_date: input.planEndDate ?? null,';
const startIdx = code.indexOf(startMarker);
const endIdx = code.indexOf(endMarker, startIdx);

if (startIdx !== -1 && endIdx !== -1) {
    code = code.substring(0, startIdx) + fixedBlock + code.substring(endIdx + endMarker.length);
    fs.writeFileSync('src/lib/db/repo.ts', code);
    console.log('Fixed repo.ts');
} else {
    console.log('Could not find markers');
}

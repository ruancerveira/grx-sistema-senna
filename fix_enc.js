const fs = require('fs');
let c = fs.readFileSync('src/lib/db/repo.ts');
let text = c.toString('utf8');
const search = 'export async function clearAuditOnly(actor: string) {\\n  await admin().from(\\'audit_log\\').delete().neq(\\'id\\', \\'impossible\\');\\n  await writeAudit(actor, \\'excluir\\', \\'sessao\\', null, \\'Log de auditoria limpo.\\');\\n}';
const idx = text.indexOf('export async function clearAuditOnly');
if (idx !== -1) {
    const nextFunc = text.indexOf('}', idx) + 1;
    text = text.substring(0, nextFunc) + '\n\n';
    text += \export async function loadCustomerPortalData(phone: string, name?: string, email?: string): Promise<any> {
  const db = admin();
  const { data: client } = await db.from('clients').select('*').eq('phone', phone).maybeSingle();
  if (!client) {
    if (name) {
       const { data: newClient } = await db.from('clients').insert({ name, phone, email }).select('*').single();
       if (newClient) return { client: newClient, appointments: [] };
    }
    return null;
  }
  const { data: appointments } = await db.from('appointments').select('*').eq('client_id', client.id);
  return { client, appointments: appointments ?? [] };
}\n\;
    fs.writeFileSync('src/lib/db/repo.ts', text);
    console.log('Fixed');
} else {
    console.log('Not found');
}

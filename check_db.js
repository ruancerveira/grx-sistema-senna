const { createClient } = require('@supabase/supabase-js');
const db = createClient(
  'https://fswjogfzcubonixcgfuc.supabase.co', 
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZzd2pvZ2Z6Y3Vib25peGNnZnVjIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NzI0MDE0OSwiZXhwIjoyMTAyODE2MTQ5fQ.FO82-SAEfQuj4YQcTS_5WnrHA0M4nCEjWL8y8XdsMyU'
);

async function check() {
  const now = new Date();
  now.setHours(now.getHours() - 3);

  console.log('--- AUDIT LOG RECENTE ---');
  const { data: audit } = await db.from('audit_log').select('*').gte('created_at', now.toISOString()).order('created_at', { ascending: false }).limit(20);
  if (audit && audit.length > 0) {
    audit.forEach(a => console.log('[' + a.created_at + '] ' + a.action + ' ' + a.entity_type + ': ' + a.details));
  } else {
    console.log('Nenhum audit log.');
  }

  console.log('\n--- VENDAS RECENTES ---');
  const { data: sales } = await db.from('sales').select('*').gte('created_at', now.toISOString()).order('created_at', { ascending: false });
  console.log(sales && sales.length ? sales : 'Nenhuma venda recente.');

  console.log('\n--- PLANOS CANCELADOS RECENTES ---');
  const { data: clients } = await db.from('clients').select('id, name, plan_canceled_at').not('plan_canceled_at', 'is', null).gte('plan_canceled_at', now.toISOString());
  console.log(clients && clients.length ? clients : 'Nenhum cancelamento recente.');
  
  console.log('\n--- SERVIÇOS CRIADOS RECENTES ---');
  const { data: services } = await db.from('services').select('*').gte('created_at', now.toISOString());
  console.log(services && services.length ? services : 'Nenhum servico criado.');
}
check();

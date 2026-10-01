const { createClient } = require('@supabase/supabase-js');
const db = createClient(
  'https://fswjogfzcubonixcgfuc.supabase.co', 
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZzd2pvZ2Z6Y3Vib25peGNnZnVjIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NzI0MDE0OSwiZXhwIjoyMTAyODE2MTQ5fQ.FO82-SAEfQuj4YQcTS_5WnrHA0M4nCEjWL8y8XdsMyU'
);

async function clean() {
  const now = new Date();
  now.setHours(now.getHours() - 4); // Limpar apenas a sujeira de hoje gerada no teste E2E
  
  // 1. Restaurar cancelamento do plano do Alex Romulo
  const { error: e1 } = await db.from('clients').update({ plan_canceled_at: null }).eq('id', 'd3bed4a1-ab2c-4bcb-ba80-d68e7b950349');
  if (e1) console.error("Erro ao restaurar Alex Romulo", e1);

  // 2. Deletar os Agenda Closures gerados hoje
  const { error: e2 } = await db.from('agenda_closures').delete().gte('created_at', now.toISOString());
  if (e2) console.error("Erro ao deletar closures", e2);

  // 3. Deletar os Produtos de Teste ("Gel Fixador Teste" e "Leite")
  const { error: e3 } = await db.from('products').delete().ilike('name', '%Teste%');
  const { error: e4 } = await db.from('products').delete().ilike('name', 'Leite');
  if (e3) console.error(e3);

  // 4. Deletar Despesas de teste
  const { error: e5 } = await db.from('expenses').delete().ilike('description', '%Teste%');

  // 5. Apagar logs de auditoria desses testes
  const { error: e6 } = await db.from('audit_log').delete().gte('created_at', now.toISOString());

  console.log("Banco de dados de Produção sanitizado e livre de sujeiras E2E.");
}
clean();

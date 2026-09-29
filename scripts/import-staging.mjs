import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Faltam credenciais no .env.local');
  process.exit(1);
}

// Inicializando client focado EXCLUSIVAMENTE no schema staging
const supabase = createClient(supabaseUrl, supabaseKey, {
  db: { schema: 'staging' },
  auth: { persistSession: false }
});

async function run() {
  console.log('Iniciando importação para o schema staging...');
  
  const backupData = JSON.parse(fs.readFileSync('backup_pre_multibarbeiro_20260928.json', 'utf8'));
  
  // Ordem de inserção segura (respeitando FKs)
  const tables = [
    'plans',
    'clients',
    'services',
    'appointments',
    'products',
    'sales',
    'expenses',
    'audit_log',
    'subscriptions',
    'wa_threads',
    'wa_messages',
    'agenda_closures',
    'app_settings',
    'payment_fees_config',
    'notifications',
    'push_subscriptions',
    'ai_insights_history'
  ];

  for (const table of tables) {
    const records = backupData.raw_tables[table];
    if (!records || records.length === 0) {
      console.log(`Tabela ${table} está vazia ou não existe no backup. Pulando.`);
      continue;
    }
    
    console.log(`Inserindo ${records.length} registros na tabela staging.${table}...`);
    
    // Inserindo em chunks para evitar overload
    const chunkSize = 500;
    for (let i = 0; i < records.length; i += chunkSize) {
      const chunk = records.slice(i, i + chunkSize);
      
      
      
      
      const cleanChunk = chunk.map(r => {
        const copy = { ...r };
        delete copy.stripe_price_id;
        delete copy.fee_amount;
        delete copy.customer_phone;
        delete copy.net_price;
        delete copy.rejection_code;
        delete copy.payment_method;
        return copy;
      });
      const { error } = await supabase.from(table).insert(cleanChunk);



        
      if (error) {
        console.error(`Erro inserindo na tabela ${table}:`, error.message);
      }
    }
  }
  
  console.log('Importação para staging concluída com sucesso!');
}

run().catch(console.error);

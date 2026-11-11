import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://fswjogfzcubonixcgfuc.supabase.co";
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("ERRO: NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY ausentes");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false },
});

const TABLES = [
  "barbers",
  "plans",
  "clients",
  "services",
  "appointments",
  "products",
  "sales",
  "expenses",
  "audit_log",
  "subscriptions",
  "app_settings",
  "payment_fees_config",
  "agenda_closures",
  "notifications",
  "push_subscriptions",
  "ai_insights_history",
];

async function runBackup() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  console.log(`[BACKUP] Iniciando backup de produção... (${timestamp})`);
  console.log(`[BACKUP] Banco Supabase: ${supabaseUrl}`);

  const publicData = {};
  const stats = {};

  for (const table of TABLES) {
    const { data, error } = await supabase
      .schema("public")
      .from(table)
      .select("*");

    if (error) {
      console.warn(`[BACKUP] Aviso tabela public.${table}: ${error.message}`);
      publicData[table] = [];
      stats[table] = 0;
    } else {
      publicData[table] = data ?? [];
      stats[table] = data?.length ?? 0;
      console.log(`✓ public.${table}: ${stats[table]} registros`);
    }
  }

  const backupPayload = {
    metadata: {
      version: 1,
      type: "PRODUCTION_FULL_BACKUP",
      createdAt: new Date().toISOString(),
      timestamp,
      system: "Studio Senna",
      provider: "GRX Soluções Tech",
      database: supabaseUrl,
    },
    stats,
    tables: publicData,
  };

  const filename = `backup_prod_studiosenna_${timestamp}.json`;
  const targetDir = path.resolve("backups");
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const targetPath = path.join(targetDir, filename);
  fs.writeFileSync(targetPath, JSON.stringify(backupPayload, null, 2), "utf-8");

  const stat = fs.statSync(targetPath);
  console.log("\n========================================================");
  console.log("BACKUP DE PRODUÇÃO SALVO COM SUCESSO!");
  console.log(`Arquivo: ${targetPath}`);
  console.log(`Tamanho: ${(stat.size / 1024).toFixed(2)} KB (${stat.size} bytes)`);
  console.log("========================================================");
}

runBackup().catch((err) => {
  console.error("Erro fatal no backup:", err);
  process.exit(1);
});

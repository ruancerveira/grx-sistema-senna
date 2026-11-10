import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("ERRO: NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY ausentes no .env.local");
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
  console.log("Iniciando exportação de backup de produção...");
  console.log(`Conectando a: ${supabaseUrl}`);

  const rawTables = {};
  const stats = {};

  for (const table of TABLES) {
    const { data, error, count } = await supabase
      .from(table)
      .select("*", { count: "exact" });

    if (error) {
      console.warn(`Aviso: erro ao ler tabela ${table}:`, error.message);
      rawTables[table] = [];
      stats[table] = 0;
    } else {
      rawTables[table] = data ?? [];
      stats[table] = data?.length ?? 0;
      console.log(`✓ ${table}: ${stats[table]} registros`);
    }
  }

  // Montar payload compatível com exportFullBackup / importFullBackup do sistema
  const backupPayload = {
    metadata: {
      version: 1,
      exportedAt: new Date().toISOString(),
      system: "Studio Senna",
      actor: "Database Guard (Automated)",
      sourceProject: supabaseUrl,
    },
    stats,
    // Mapeamentos diretos das tabelas raw para importação SQL / DDL
    raw_tables: rawTables,
    // Formato normalizado esperado pelo repositório interno
    data: {
      clients: rawTables.clients.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        address: c.address,
        email: c.email,
        planId: c.plan_id,
        defaultPrice: c.default_price,
        notes: c.notes,
        customCuts: c.custom_cuts,
        customBeards: c.custom_beards,
        customEyebrows: c.custom_eyebrows,
        planStartDate: c.plan_start_date,
        planEndDate: c.plan_end_date,
        planCanceledAt: c.plan_canceled_at,
        createdAt: c.created_at,
      })),
      appointments: rawTables.appointments.map((a) => ({
        id: a.id,
        clientId: a.client_id,
        serviceId: a.service_id,
        date: a.date,
        time: (a.time || "").substring(0, 5),
        price: a.price,
        listPrice: a.list_price,
        priceKind: a.price_kind ?? "tabela",
        paymentMethod: a.payment_method,
        status: a.status,
        notes: a.notes,
        createdAt: a.created_at,
      })),
      services: rawTables.services.map((s) => ({
        id: s.id,
        name: s.name,
        price: s.price,
        durationMin: s.duration_min,
        active: s.active,
      })),
      plans: rawTables.plans.map((p) => ({
        id: p.id,
        barberId: p.barber_id,
        name: p.name,
        description: p.description,
        price: p.price,
        cutsPerMonth: p.cuts_per_month,
        benefits: p.benefits,
        active: p.active,
        customPrice: p.custom_price,
        paymentLink: p.payment_link,
        startDate: p.start_date,
        endDate: p.end_date,
        createdAt: p.created_at,
      })),
      products: rawTables.products.map((p) => ({
        id: p.id,
        name: p.name,
        costPrice: p.cost_price,
        salePrice: p.sale_price,
        stock: p.stock,
        minStock: p.min_stock,
        active: p.active,
        createdAt: p.created_at,
      })),
      sales: rawTables.sales.map((s) => ({
        id: s.id,
        productId: s.product_id,
        quantity: Number(s.quantity),
        unitCost: Number(s.unit_cost ?? 0),
        unitPrice: Number(s.unit_price ?? 0),
        paymentMethod: s.payment_method ?? "balcao",
        feeAmount: Number(s.fee_amount ?? 0),
        netPrice: Number(s.net_price ?? 0),
        soldAt: s.sold_at || s.created_at,
      })),
      expenses: rawTables.expenses.map((e) => ({
        id: e.id,
        description: e.description,
        amount: e.amount,
        kind: e.kind,
        category: e.category,
        date: e.date,
        recurring: e.recurring,
        createdAt: e.created_at,
      })),
      audit: rawTables.audit_log.map((a) => ({
        id: a.id,
        actor: a.actor,
        action: a.action,
        entity: a.entity,
        entityId: a.entity_id,
        details: a.details,
        timestamp: a.created_at,
      })),
    },
  };

  const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const filename = `backup_pre_multibarbeiro_${today}.json`;
  const targetPath = path.resolve(filename);

  fs.writeFileSync(targetPath, JSON.stringify(backupPayload, null, 2), "utf-8");

  const stat = fs.statSync(targetPath);
  console.log(`\n======================================================`);
  console.log(`BACKUP CONCLUÍDO COM SUCESSO!`);
  console.log(`Arquivo: ${filename}`);
  console.log(`Tamanho: ${(stat.size / 1024).toFixed(2)} KB (${stat.size} bytes)`);
  console.log(`Total tabelas: ${TABLES.length}`);
  console.log(`======================================================`);
}

runBackup().catch((err) => {
  console.error("Falha fatal no backup:", err);
  process.exit(1);
});

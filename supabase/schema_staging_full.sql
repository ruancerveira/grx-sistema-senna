SET search_path TO staging, public;
DROP SCHEMA IF EXISTS staging CASCADE;
CREATE SCHEMA staging;
GRANT USAGE ON SCHEMA staging TO anon, authenticated, service_role;

-- ============================================================================
-- BARBER DASH — Schema Postgres (Supabase)
-- Normalizado em 3NF, com índices para WHERE/JOIN/ORDER BY e RLS habilitado.
-- Espelha os tipos de src/lib/types.ts.
--
-- Deploy: rode este arquivo no SQL Editor do projeto Supabase.
-- Em seguida rode supabase/seed.sql (planos + tabela de serviços).
-- ============================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type appointment_status as enum ('agendado', 'confirmado', 'concluido', 'cancelado');
create type price_kind as enum ('tabela', 'desconto', 'cortesia');
create type expense_kind as enum ('fixa', 'variavel');
create type audit_action as enum ('criar', 'editar', 'excluir', 'vender', 'login', 'logout');

-- ---------------------------------------------------------------------------
-- Planos de assinatura
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staging.plans (
  id text primary key,
  name text not null,
  description text not null default '',
  price numeric(10, 2) not null check (price >= 0),
  cuts_per_month integer check (cuts_per_month is null or cuts_per_month > 0),
  benefits text[] not null default '{}',
  active boolean not null default true,
  custom_price boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Clientes
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staging.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  address text not null default '',
  email text,
  plan_id text references staging.plans (id) on delete set null,
  default_price numeric(10, 2) not null default 0 check (default_price >= 0),
  notes text,
  created_at timestamptz not null default now()
);

CREATE INDEX IF NOT EXISTS idx_clients_name on staging.clients using btree (name);
CREATE INDEX IF NOT EXISTS idx_clients_plan_id on staging.clients using btree (plan_id);
CREATE INDEX IF NOT EXISTS idx_clients_phone on staging.clients using btree (phone);

-- ---------------------------------------------------------------------------
-- Serviços (tipos de corte)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staging.services (
  id text primary key,
  name text not null,
  price numeric(10, 2) not null check (price >= 0),
  duration_min integer not null check (duration_min > 0),
  active boolean not null default true
);

-- ---------------------------------------------------------------------------
-- Agendamentos
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staging.appointments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references staging.clients (id) on delete cascade,
  service_id text not null references staging.services (id) on delete restrict,
  date date not null,
  time time not null,
  price numeric(10, 2) not null check (price >= 0),
  list_price numeric(10, 2) not null check (list_price >= 0),
  price_kind price_kind not null default 'tabela',
  status appointment_status not null default 'agendado',
  notes text,
  created_at timestamptz not null default now()
);

CREATE INDEX IF NOT EXISTS idx_appointments_date on staging.appointments using btree (date);
CREATE INDEX IF NOT EXISTS idx_appointments_client_id on staging.appointments using btree (client_id);
CREATE INDEX IF NOT EXISTS idx_appointments_status_date on staging.appointments using btree (status, date);
CREATE INDEX IF NOT EXISTS idx_appointments_date_time on staging.appointments using btree (date, time);
CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_open_slot on staging.appointments using btree (date, time)
  where status <> 'cancelado';

-- ---------------------------------------------------------------------------
-- Produtos (bebidas do estoque)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staging.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  cost_price numeric(10, 2) not null check (cost_price >= 0),
  sale_price numeric(10, 2) not null check (sale_price >= 0),
  stock numeric(10, 2) not null default 0 check (stock >= 0),
  min_stock numeric(10, 2) not null default 0 check (min_stock >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint sale_gte_cost check (sale_price >= cost_price)
);

CREATE INDEX IF NOT EXISTS idx_products_name on staging.products using btree (name);

-- ---------------------------------------------------------------------------
-- Vendas de bebidas (preço/custo congelados no momento da venda)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staging.sales (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references staging.products (id) on delete restrict,
  quantity numeric(10, 2) not null check (quantity > 0),
  unit_cost numeric(10, 2) not null check (unit_cost >= 0),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  sold_at timestamptz not null default now()
);

CREATE INDEX IF NOT EXISTS idx_sales_sold_at on staging.sales using btree (sold_at);
CREATE INDEX IF NOT EXISTS idx_sales_product_id on staging.sales using btree (product_id);

-- ---------------------------------------------------------------------------
-- Despesas (fixas e variáveis)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staging.expenses (
  id uuid primary key default gen_random_uuid(),
  description text not null,
  amount numeric(10, 2) not null check (amount > 0),
  kind expense_kind not null,
  category text not null default 'Geral',
  date date not null,
  recurring boolean not null default false,
  created_at timestamptz not null default now()
);

CREATE INDEX IF NOT EXISTS idx_expenses_date on staging.expenses using btree (date);
CREATE INDEX IF NOT EXISTS idx_expenses_kind_date on staging.expenses using btree (kind, date);

-- ---------------------------------------------------------------------------
-- Auditoria
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staging.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor text not null,
  action audit_action not null,
  entity text not null,
  entity_id text,
  details text not null default '',
  created_at timestamptz not null default now()
);

CREATE INDEX IF NOT EXISTS idx_audit_created_at on staging.audit_log using btree (created_at desc);
CREATE INDEX IF NOT EXISTS idx_audit_entity on staging.audit_log using btree (entity, entity_id);

-- ---------------------------------------------------------------------------
-- Função transacional de venda: decrementa estoque e registra a venda
-- de forma ATÔMICA (evita corrida de estoque negativo).
-- Chamar via supabase.rpc('sell_product', { p_product_id, p_quantity })
-- ---------------------------------------------------------------------------
create or replace function staging.sell_product(p_product_id uuid, p_quantity numeric)
returns staging.sales
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product staging.products%rowtype;
  v_sale staging.sales%rowtype;
begin
  if p_quantity <= 0 then
    raise exception 'Quantidade mínima é 0,01';
  end if;

  -- Lock pessimista da linha do produto para evitar concorrência
  select * into v_product
  from staging.products
  where id = p_product_id
  for update;

  if not found then
    raise exception 'Produto não encontrado';
  end if;

  if v_product.stock < p_quantity then
    raise exception 'Estoque insuficiente: restam % unidade(s)', v_product.stock;
  end if;

  update staging.products
  set stock = stock - p_quantity
  where id = p_product_id;

  insert into staging.sales (product_id, quantity, unit_cost, unit_price)
  values (p_product_id, p_quantity, v_product.cost_price, v_product.sale_price)
  returning * into v_sale;

  insert into staging.audit_log (actor, action, entity, entity_id, details)
  values (
    coalesce(auth.jwt() ->> 'email', 'sistema'),
    'vender',
    'venda',
    v_sale.id,
    format('Venda de %sx "%s"', p_quantity, v_product.name)
  );

  return v_sale;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security: bootstrap para um único gestor autenticado.
-- Troque `using (true)` por claims em app_metadata (role + barber_id)
-- antes de abrir o projeto para vários usuários / papéis.
-- ---------------------------------------------------------------------------
alter table staging.plans enable row level security;
alter table staging.clients enable row level security;
alter table staging.services enable row level security;
alter table staging.appointments enable row level security;
alter table staging.products enable row level security;
alter table staging.sales enable row level security;
alter table staging.expenses enable row level security;
alter table staging.audit_log enable row level security;

create policy "authenticated_read_plans" on staging.plans
  for select to authenticated using (true);
create policy "authenticated_write_plans" on staging.plans
  for all to authenticated using (true) with check (true);

create policy "authenticated_read_clients" on staging.clients
  for select to authenticated using (true);
create policy "authenticated_write_clients" on staging.clients
  for all to authenticated using (true) with check (true);

create policy "authenticated_read_services" on staging.services
  for select to authenticated using (true);
create policy "authenticated_write_services" on staging.services
  for all to authenticated using (true) with check (true);
create policy "anon_read_active_services" on staging.services
  for select to anon using (active = true);

create policy "authenticated_read_appointments" on staging.appointments
  for select to authenticated using (true);
create policy "authenticated_write_appointments" on staging.appointments
  for all to authenticated using (true) with check (true);

create policy "authenticated_read_products" on staging.products
  for select to authenticated using (true);
create policy "authenticated_write_products" on staging.products
  for all to authenticated using (true) with check (true);

create policy "authenticated_read_sales" on staging.sales
  for select to authenticated using (true);
create policy "authenticated_insert_sales" on staging.sales
  for insert to authenticated with check (true);

create policy "authenticated_read_expenses" on staging.expenses
  for select to authenticated using (true);
create policy "authenticated_write_expenses" on staging.expenses
  for all to authenticated using (true) with check (true);

create policy "authenticated_read_audit" on staging.audit_log
  for select to authenticated using (true);
create policy "authenticated_insert_audit" on staging.audit_log
  for insert to authenticated with check (true);

-- ============================================================================
-- ASSINATURAS (Mercado Pago Preapproval) — populadas pelo webhook
-- /api/webhooks/mercadopago. barber_id e plan_id são text para casar com
-- os IDs internos do app (ex.: "barbearia-caio", "plan-corte-2x").
-- ============================================================================
create type subscription_status as enum (
  'active',
  'trialing',
  'past_due',
  'canceled',
  'incomplete',
  'unpaid'
);

CREATE TABLE IF NOT EXISTS staging.subscriptions (
  id uuid primary key default gen_random_uuid(),
  barber_id text not null,
  plan_id text not null,
  customer_email text,
  mp_payer_id text,
  mp_preapproval_id text not null unique,
  status subscription_status not null default 'incomplete',
  amount numeric(10, 2) not null default 0 check (amount >= 0),
  next_payment_date text,
  charged_amount numeric(10, 2) not null default 0,
  charged_quantity integer not null default 0,
  last_charged_date text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_barber on staging.subscriptions using btree (barber_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_barber_status on staging.subscriptions using btree (barber_id, status);

-- Mantém updated_at coerente em qualquer UPDATE
create or replace function staging.touch_subscription_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger trg_subscriptions_touch
  before update on staging.subscriptions
  for each row
  execute function staging.touch_subscription_updated_at();

-- RLS: leitura autenticada filtrada pelo tenant no app_metadata do JWT
-- (nunca use user_metadata — o usuário consegue editar).
-- A escrita continua no webhook via service_role (bypass de RLS).
alter table staging.subscriptions enable row level security;

drop policy if exists "authenticated_read_subscriptions" on staging.subscriptions;
create policy "tenant_read_subscriptions" on staging.subscriptions
  for select to authenticated
  using (
    barber_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'barber_id', '')
  );

-- Habilita Supabase Realtime (postgres_changes) para a tabela de assinaturas.
alter publication supabase_realtime add table staging.subscriptions;

revoke all on function staging.sell_product(uuid, numeric) from public, anon;
grant execute on function staging.sell_product(uuid, numeric) to authenticated;

-- ============================================================================
-- WHATSAPP CLOUD API — caixa de entrada (PII: wa_id + corpo da mensagem)
-- Escrita só via service_role (webhook + APIs staff). Sem policies para
-- anon/authenticated: a Data API pública não lê estas tabelas.
-- ============================================================================
CREATE TABLE IF NOT EXISTS staging.wa_threads (
  id uuid primary key default gen_random_uuid(),
  wa_id text not null unique,
  profile_name text,
  last_message_at timestamptz not null default now(),
  last_inbound_at timestamptz,
  last_preview text not null default '',
  unread_count integer not null default 0 check (unread_count >= 0),
  created_at timestamptz not null default now()
);

CREATE INDEX IF NOT EXISTS idx_wa_threads_last_message_at
  on staging.wa_threads using btree (last_message_at desc);

CREATE TABLE IF NOT EXISTS staging.wa_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references staging.wa_threads (id) on delete cascade,
  wa_message_id text unique,
  direction text not null check (direction in ('in', 'out')),
  type text not null default 'text',
  body text not null default '',
  status text,
  created_at timestamptz not null default now()
);

CREATE INDEX IF NOT EXISTS idx_wa_messages_thread_created
  on staging.wa_messages using btree (thread_id, created_at);
CREATE INDEX IF NOT EXISTS idx_wa_messages_wa_message_id
  on staging.wa_messages using btree (wa_message_id);

alter table staging.wa_threads enable row level security;
alter table staging.wa_messages enable row level security;

revoke all on table staging.wa_threads from anon, authenticated, public;
revoke all on table staging.wa_messages from anon, authenticated, public;
grant all on table staging.wa_threads to service_role;
grant all on table staging.wa_messages to service_role;

-- ---------------------------------------------------------------------------
-- Fechamentos de Agenda (Blockouts)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staging.agenda_closures (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  start_time time not null,
  end_time time not null,
  reason text,
  created_at timestamptz not null default now()
);

CREATE INDEX IF NOT EXISTS idx_agenda_closures_date on staging.agenda_closures using btree (date);

alter table staging.agenda_closures enable row level security;
create policy "authenticated_read_closures" on staging.agenda_closures for select to authenticated using (true);
create policy "authenticated_write_closures" on staging.agenda_closures for all to authenticated using (true) with check (true);
create policy "anon_read_closures" on staging.agenda_closures for select to anon using (true);


-- MIGRATION: 00_mercadopago_subscriptions.sql
-- ============================================================================
-- Migração consolidada: Mercado Pago (assinaturas + recorrentistas)
-- Rode ESTE arquivo no SQL Editor do Supabase (idempotente).
-- Ele faz na ordem:
--   1. Renomeia colunas legadas do Stripe para os nomes do Mercado Pago.
--   2. Adiciona as colunas financeiras (recorrentistas).
--   3. Ajusta RLS / grant / realtime.
-- ============================================================================

-- 1) Rename Stripe -> Mercado Pago (só se a coluna antiga existir)
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'staging'
      and table_name = 'subscriptions'
      and column_name = 'stripe_subscription_id'
  ) then
    alter table staging.subscriptions rename column stripe_subscription_id to mp_preapproval_id;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'staging'
      and table_name = 'subscriptions'
      and column_name = 'stripe_customer_id'
  ) then
    alter table staging.subscriptions rename column stripe_customer_id to mp_payer_id;
  end if;
end $$;

alter table staging.subscriptions alter column mp_payer_id drop not null;
alter table staging.subscriptions alter column status set default 'incomplete';

-- Garante a unicidade do id externo do Mercado Pago
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'subscriptions_mp_preapproval_id_key'
  ) then
    alter table staging.subscriptions
      add constraint subscriptions_mp_preapproval_id_key unique (mp_preapproval_id);
  end if;
end $$;

-- 2) Colunas financeiras (recorrentistas)
alter table staging.subscriptions ADD COLUMN IF NOT EXISTS next_payment_date text;
alter table staging.subscriptions ADD COLUMN IF NOT EXISTS charged_amount numeric(10, 2) not null default 0;
alter table staging.subscriptions ADD COLUMN IF NOT EXISTS charged_quantity integer not null default 0;
alter table staging.subscriptions ADD COLUMN IF NOT EXISTS last_charged_date text;

-- 3) Índices
CREATE INDEX IF NOT EXISTS idx_subscriptions_barber
  on staging.subscriptions using btree (barber_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_barber_status
  on staging.subscriptions using btree (barber_id, status);

-- 4) RLS (leitura autenticada por tenant; escrita via service_role pelo webhook)
alter table staging.subscriptions enable row level security;

drop policy if exists "authenticated_read_subscriptions" on staging.subscriptions;
drop policy if exists "tenant_read_subscriptions" on staging.subscriptions;
create policy "tenant_read_subscriptions" on staging.subscriptions
  for select to authenticated
  using (
    barber_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'barber_id', '')
  );

grant all on table staging.subscriptions to service_role;

-- 5) Realtime
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'staging'
      and tablename = 'subscriptions'
  ) then
    alter publication supabase_realtime add table staging.subscriptions;
  end if;
end $$;

-- MIGRATION: 01_estoque_decimal.sql
-- ============================================================================
-- Migração: Estoque com números quebrados (decimais)
-- Converte estoque, estoque mínimo e quantidade de venda para numeric.
-- ============================================================================

alter table staging.products alter column stock type numeric(10, 2);
alter table staging.products alter column min_stock type numeric(10, 2);
alter table staging.sales alter column quantity type numeric(10, 2);

-- Recria a função transacional de venda aceitando quantidade decimal.
create or replace function staging.sell_product(p_product_id uuid, p_quantity numeric)
returns staging.sales
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product staging.products%rowtype;
  v_sale staging.sales%rowtype;
begin
  if p_quantity <= 0 then
    raise exception 'Quantidade mínima é 0,01';
  end if;

  select * into v_product
  from staging.products
  where id = p_product_id
  for update;

  if not found then
    raise exception 'Produto não encontrado';
  end if;

  if v_product.stock < p_quantity then
    raise exception 'Estoque insuficiente: restam % unidade(s)', v_product.stock;
  end if;

  update staging.products
  set stock = stock - p_quantity
  where id = p_product_id;

  insert into staging.sales (product_id, quantity, unit_cost, unit_price)
  values (p_product_id, p_quantity, v_product.cost_price, v_product.sale_price)
  returning * into v_sale;

  insert into staging.audit_log (actor, action, entity, entity_id, details)
  values (
    coalesce(auth.jwt() ->> 'email', 'sistema'),
    'vender',
    'venda',
    v_sale.id,
    format('Venda de %sx "%s"', p_quantity, v_product.name)
  );

  return v_sale;
end;
$$;

revoke all on function staging.sell_product(uuid, numeric) from public, anon;
grant execute on function staging.sell_product(uuid, numeric) to authenticated;

-- MIGRATION: 02_expenses_recurring.sql
-- Despesas "para sempre": recorrência mensal sem recadastro.
alter table staging.expenses
  ADD COLUMN IF NOT EXISTS recurring boolean not null default false;

CREATE INDEX IF NOT EXISTS idx_expenses_recurring
  on staging.expenses using btree (recurring, date);

-- MIGRATION: 03_plan_custom_price.sql
-- Preço personalizado no checkout: plano com valor aberto/editável na compra.
alter table staging.plans
  ADD COLUMN IF NOT EXISTS custom_price boolean not null default false;

-- MIGRATION: 04_custom_plan_frequencies.sql
-- Adiciona colunas para armazenar a frequência personalizada do plano do cliente
ALTER TABLE staging.subscriptions 
ADD COLUMN IF NOT EXISTS custom_cuts integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS custom_beards integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS custom_eyebrows integer DEFAULT 0;

ALTER TABLE staging.clients 
ADD COLUMN IF NOT EXISTS custom_cuts integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS custom_beards integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS custom_eyebrows integer DEFAULT 0;


-- MIGRATION: 05_plan_dates_and_cancellation.sql
-- Migração 05: Datas de vigência nos planos e assinaturas
ALTER TABLE staging.plans
ADD COLUMN IF NOT EXISTS start_date date,
ADD COLUMN IF NOT EXISTS end_date date;

ALTER TABLE staging.clients
ADD COLUMN IF NOT EXISTS plan_start_date date,
ADD COLUMN IF NOT EXISTS plan_end_date date;

ALTER TABLE staging.subscriptions
ADD COLUMN IF NOT EXISTS start_date date,
ADD COLUMN IF NOT EXISTS end_date date;


-- MIGRATION: 20260904_axon_ia_core.sql
-- ============================================================================
-- AXON IA — Tabela Canônica de Insights e Histórico de Decisões HITL
-- Projeto: GRX Sistema Senna (Barbearia)
-- ============================================================================

CREATE TABLE IF NOT EXISTS staging.ai_insights_history (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  source TEXT NOT NULL CHECK(source IN ('proactive', 'reactive')),
  type TEXT NOT NULL CHECK(type IN ('insight', 'action_approval', 'chat_response')),
  urgency TEXT NOT NULL CHECK(urgency IN ('low', 'medium', 'high')),
  message TEXT NOT NULL,
  action_card_json JSONB,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK(status IN ('pending', 'approved', 'rejected', 'informational', 'expired', 'executed')),
  saas_tier TEXT NOT NULL CHECK(saas_tier IN ('inicial', 'pro', 'plus')),
  user_id TEXT,
  user_prompt TEXT,
  intent TEXT CHECK(intent IS NULL OR intent IN ('read', 'write', 'clarify')),
  model TEXT,
  raw_response_json JSONB,
  decision_by TEXT,
  decision_at BIGINT,
  executed_at BIGINT,
  execution_result_json JSONB,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,

  -- Decisões Executivas do Agente (HITL)
  action_type TEXT,
  target_entity_id TEXT,
  suggested_params_json JSONB,

  -- Governança e Auditoria de ROI
  metrics_at_approval_json JSONB,
  metrics_after_json JSONB,
  roi_realized DOUBLE PRECISION
);

-- Índices essenciais para consultas de alta performance e multi-tenant
CREATE INDEX IF NOT EXISTS idx_ai_insights_tenant_status ON staging.ai_insights_history(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_ai_insights_created_at ON staging.ai_insights_history(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_insights_action_type ON staging.ai_insights_history(action_type);

-- Habilitar RLS
ALTER TABLE staging.ai_insights_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_read_insights" ON staging.ai_insights_history;
CREATE POLICY "authenticated_read_insights" ON staging.ai_insights_history
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "authenticated_write_insights" ON staging.ai_insights_history;
CREATE POLICY "authenticated_write_insights" ON staging.ai_insights_history
  FOR ALL TO authenticated USING (true) WITH CHECK (true);


-- MIGRATION: 20260908_notifications_and_push.sql
-- ============================================================================
-- NOTIFICAÇÕES & WEB PUSH (IN-APP + CELULAR)
-- Projeto: GRX Sistema Senna (Barbearia)
-- ============================================================================

-- 1. Tabela de Notificações In-App
CREATE TABLE IF NOT EXISTS staging.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_type TEXT NOT NULL CHECK (recipient_type IN ('manager', 'client', 'all')),
  recipient_id TEXT NOT NULL, -- email/id do gerente ou telefone do cliente
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('appointment_created', 'appointment_canceled', 'appointment_reminder', 'ai_insight', 'system')),
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON staging.notifications(recipient_type, recipient_id, read);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON staging.notifications(created_at DESC);

-- 2. Tabela de Subscrições Web Push (Navegadores Mobile e Desktop)
CREATE TABLE IF NOT EXISTS staging.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_type TEXT NOT NULL CHECK (recipient_type IN ('manager', 'client')),
  recipient_id TEXT NOT NULL, -- email/id do gerente ou telefone do cliente
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_subs_recipient ON staging.push_subscriptions(recipient_type, recipient_id);

-- 3. Habilitar RLS
ALTER TABLE staging.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE staging.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "allow_read_notifications" ON staging.notifications;
CREATE POLICY "allow_read_notifications" ON staging.notifications
  FOR SELECT TO authenticated, anon USING (true);

DROP POLICY IF EXISTS "allow_write_notifications" ON staging.notifications;
CREATE POLICY "allow_write_notifications" ON staging.notifications
  FOR ALL TO authenticated, anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "allow_all_push_subs" ON staging.push_subscriptions;
CREATE POLICY "allow_all_push_subs" ON staging.push_subscriptions
  FOR ALL TO authenticated, anon USING (true) WITH CHECK (true);

-- 4. Habilitar Supabase Realtime para a tabela notifications
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
      AND schemaname = 'staging' 
      AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE staging.notifications;
  END IF;
END $$;


-- MIGRATION: 20260911_plan_notifications_and_cancellation.sql
-- ============================================================================
-- NOTIFICAÇÕES DE PLANOS & FLUXO DE CANCELAMENTO
-- Projeto: GRX Sistema Senna
-- ============================================================================

-- 1. Atualizar constraint de categorias na tabela notifications
ALTER TABLE staging.notifications DROP CONSTRAINT IF EXISTS notifications_category_check;
ALTER TABLE staging.notifications ADD CONSTRAINT notifications_category_check 
  CHECK (category IN (
    'appointment_created', 
    'appointment_canceled', 
    'appointment_reminder', 
    'ai_insight', 
    'system',
    'plan_created',
    'plan_payment_approved',
    'plan_payment_due',
    'plan_cancellation_requested'
  ));

-- 2. Adicionar coluna cancel_requested_at nas tabelas clients e subscriptions
ALTER TABLE staging.clients ADD COLUMN IF NOT EXISTS cancel_requested_at TIMESTAMPTZ;
ALTER TABLE staging.subscriptions ADD COLUMN IF NOT EXISTS cancel_requested_at TIMESTAMPTZ;

-- 3. Índices para consultas rápidas
CREATE INDEX IF NOT EXISTS idx_clients_cancel_requested ON staging.clients(cancel_requested_at) WHERE cancel_requested_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_subscriptions_cancel_requested ON staging.subscriptions(cancel_requested_at) WHERE cancel_requested_at IS NOT NULL;


-- MIGRATION: 20260912_plan_grace_period_cancellation.sql
-- ============================================================================
-- MIGRAÇÃO: RETENÇÃO DE SERVIÇOS E FRUIÇÃO DE PLANOS CANCELADOS
-- Projeto: GRX Sistema Senna
-- ============================================================================

-- 1. Coluna de data/hora do cancelamento no cliente
ALTER TABLE staging.clients
ADD COLUMN IF NOT EXISTS plan_canceled_at TIMESTAMPTZ;

-- 2. Coluna de data/hora do cancelamento na assinatura
ALTER TABLE staging.subscriptions
ADD COLUMN IF NOT EXISTS canceled_at TIMESTAMPTZ;

-- 3. Índices para performance em buscas de planos em período de fruição
CREATE INDEX IF NOT EXISTS idx_clients_plan_canceled_at ON staging.clients(plan_canceled_at) WHERE plan_canceled_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_subscriptions_canceled_at ON staging.subscriptions(canceled_at) WHERE canceled_at IS NOT NULL;


-- MIGRATION: 20260914_agenda_closures.sql
CREATE TABLE IF NOT EXISTS staging.agenda_closures (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  start_time time not null,
  end_time time not null,
  reason text,
  created_at timestamptz not null default now()
);

CREATE INDEX IF NOT EXISTS idx_agenda_closures_date on staging.agenda_closures using btree (date);

alter table staging.agenda_closures enable row level security;
create policy "authenticated_read_closures" on staging.agenda_closures for select to authenticated using (true);
create policy "authenticated_write_closures" on staging.agenda_closures for all to authenticated using (true) with check (true);
create policy "anon_read_closures" on staging.agenda_closures for select to anon using (true);


-- MIGRATION: 20260914_payment_fees.sql

create table if not exists staging.payment_fees_config (
  module text not null,
  method text not null,
  fee_percentage numeric not null default 0,
  primary key (module, method)
);
alter table staging.payment_fees_config enable row level security;
create policy "authenticated_read_fees" on staging.payment_fees_config for select to authenticated using (true);
create policy "authenticated_write_fees" on staging.payment_fees_config for all to authenticated using (true) with check (true);

alter table staging.appointments
ADD COLUMN IF NOT EXISTS payment_method text,
ADD COLUMN IF NOT EXISTS fee_amount numeric not null default 0,
ADD COLUMN IF NOT EXISTS net_price numeric;

update staging.appointments set net_price = price where net_price is null;

alter table staging.sales
ADD COLUMN IF NOT EXISTS payment_method text,
ADD COLUMN IF NOT EXISTS fee_amount numeric not null default 0,
ADD COLUMN IF NOT EXISTS net_price numeric;

update staging.sales set net_price = (quantity * unit_price) where net_price is null;



-- MIGRATION: 20260917_security_hardening_p0.sql
-- =============================================================================
-- SENTINEL-GRX P0: Security Hardening — Fechar RLS em tabelas críticas
-- Data: 2026-09-17
-- Objetivo: Revogar acesso anon/authenticated a tabelas sensíveis.
--           O backend opera exclusivamente via service_role, então
--           bloquear os roles públicos não afeta a aplicação.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. NOTIFICATIONS — Fechar acesso anon/authenticated (Nível VERMELHO)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "allow_read_notifications" ON staging.notifications;
DROP POLICY IF EXISTS "allow_write_notifications" ON staging.notifications;

REVOKE ALL ON TABLE staging.notifications FROM anon, authenticated, public;
GRANT ALL ON TABLE staging.notifications TO service_role;

-- Manter policy de leitura apenas para service_role (Realtime filtrado server-side)
CREATE POLICY "service_role_full_access_notifications"
  ON staging.notifications
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 2. PUSH_SUBSCRIPTIONS — Fechar acesso anon/authenticated (Nível VERMELHO)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "allow_all_push_subs" ON staging.push_subscriptions;

REVOKE ALL ON TABLE staging.push_subscriptions FROM anon, authenticated, public;
GRANT ALL ON TABLE staging.push_subscriptions TO service_role;

CREATE POLICY "service_role_full_access_push_subs"
  ON staging.push_subscriptions
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 3. CLIENTS — Revogar escrita de authenticated (Nível ALTO)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "authenticated_read_clients" ON staging.clients;
DROP POLICY IF EXISTS "authenticated_write_clients" ON staging.clients;
-- Remover qualquer policy residual com USING (true) para authenticated
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'staging' AND tablename = 'clients'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON staging.clients', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON TABLE staging.clients FROM anon, authenticated, public;
GRANT ALL ON TABLE staging.clients TO service_role;

CREATE POLICY "service_role_full_access_clients"
  ON staging.clients FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 4. APPOINTMENTS — Revogar acesso de authenticated e corrigir CASCADE
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'staging' AND tablename = 'appointments'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON staging.appointments', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON TABLE staging.appointments FROM anon, authenticated, public;
GRANT ALL ON TABLE staging.appointments TO service_role;

CREATE POLICY "service_role_full_access_appointments"
  ON staging.appointments FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- Corrigir FK CASCADE destrutiva → RESTRICT (preserva histórico contábil)
ALTER TABLE staging.appointments
  DROP CONSTRAINT IF EXISTS appointments_client_id_fkey;
ALTER TABLE staging.appointments
  ADD CONSTRAINT appointments_client_id_fkey
    FOREIGN KEY (client_id) REFERENCES staging.clients(id) ON DELETE RESTRICT;

-- ---------------------------------------------------------------------------
-- 5. EXPENSES — Revogar acesso de authenticated (Nível ALTO)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'staging' AND tablename = 'expenses'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON staging.expenses', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON TABLE staging.expenses FROM anon, authenticated, public;
GRANT ALL ON TABLE staging.expenses TO service_role;

CREATE POLICY "service_role_full_access_expenses"
  ON staging.expenses FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 6. AI_INSIGHTS_HISTORY — Revogar acesso de authenticated (Nível ALTO)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'staging' AND tablename = 'ai_insights_history'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON staging.ai_insights_history', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON TABLE staging.ai_insights_history FROM anon, authenticated, public;
GRANT ALL ON TABLE staging.ai_insights_history TO service_role;

CREATE POLICY "service_role_full_access_ai_insights"
  ON staging.ai_insights_history FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 7. PRODUCTS — Revogar escrita de authenticated (Nível MÉDIO)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'staging' AND tablename = 'products'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON staging.products', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON TABLE staging.products FROM anon, authenticated, public;
GRANT ALL ON TABLE staging.products TO service_role;

CREATE POLICY "service_role_full_access_products"
  ON staging.products FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 8. AUDIT_LOG — Revogar INSERT de authenticated (forja de auditoria)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "authenticated_insert_audit" ON staging.audit_log;

DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'staging' AND tablename = 'audit_log'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON staging.audit_log', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON TABLE staging.audit_log FROM anon, authenticated, public;
GRANT ALL ON TABLE staging.audit_log TO service_role;

CREATE POLICY "service_role_full_access_audit"
  ON staging.audit_log FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 9. SELL_PRODUCT RPC — Restringir a service_role
-- ---------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION staging.sell_product(uuid, numeric) FROM authenticated, anon, public;
GRANT EXECUTE ON FUNCTION staging.sell_product(uuid, numeric) TO service_role;

-- ---------------------------------------------------------------------------
-- 10. SALES — Revogar INSERT irrestrito de authenticated
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'staging' AND tablename = 'sales'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON staging.sales', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON TABLE staging.sales FROM anon, authenticated, public;
GRANT ALL ON TABLE staging.sales TO service_role;

CREATE POLICY "service_role_full_access_sales"
  ON staging.sales FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 11. PLANS — Revogar escrita de authenticated
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'staging' AND tablename = 'plans'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON staging.plans', pol.policyname);
  END LOOP;
END $$;

-- Manter leitura anon para catálogo público de planos
REVOKE ALL ON TABLE staging.plans FROM authenticated, public;
GRANT SELECT ON TABLE staging.plans TO anon;
GRANT ALL ON TABLE staging.plans TO service_role;

CREATE POLICY "anon_read_plans"
  ON staging.plans FOR SELECT TO anon
  USING (true);

CREATE POLICY "service_role_full_access_plans"
  ON staging.plans FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 12. PAYMENT_FEES_CONFIG — Revogar acesso de authenticated
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'staging' AND tablename = 'payment_fees_config'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON staging.payment_fees_config', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON TABLE staging.payment_fees_config FROM anon, authenticated, public;
GRANT ALL ON TABLE staging.payment_fees_config TO service_role;

CREATE POLICY "service_role_full_access_fees"
  ON staging.payment_fees_config FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- =============================================================================
-- FIM DA MIGRATION DE SEGURANÇA P0
-- Verificação: após aplicar, testar que o painel administrativo continua
-- funcional (todas as operações passam pelo service_role via Next.js API).
-- =============================================================================


-- MIGRATION: 20260918_mp_subscriptions.sql
-- ============================================================================
-- Migração: Stripe -> Mercado Pago (assinaturas)
-- Rode no SQL Editor do Supabase se o schema antigo (stripe_*) já estiver aplicado.
-- ============================================================================

alter table staging.plans drop column if exists stripe_price_id;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'staging'
      and table_name = 'subscriptions'
      and column_name = 'stripe_subscription_id'
  ) then
    alter table staging.subscriptions rename column stripe_subscription_id to mp_preapproval_id;
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'staging'
      and table_name = 'subscriptions'
      and column_name = 'stripe_customer_id'
  ) then
    alter table staging.subscriptions rename column stripe_customer_id to mp_payer_id;
  end if;
end $$;

alter table staging.subscriptions alter column mp_payer_id drop not null;
alter table staging.subscriptions alter column status set default 'incomplete';


-- MIGRATION: 20260919_recorrentistas.sql
-- ============================================================================
-- Migração: Recorrentistas (dados financeiros do Mercado Pago)
-- Adiciona colunas de arrecadação e datas de cobrança à tabela subscriptions.
-- Rode no SQL Editor do Supabase.
-- ============================================================================

alter table staging.subscriptions ADD COLUMN IF NOT EXISTS next_payment_date text;
alter table staging.subscriptions ADD COLUMN IF NOT EXISTS charged_amount numeric(10, 2) not null default 0;
alter table staging.subscriptions ADD COLUMN IF NOT EXISTS charged_quantity integer not null default 0;
alter table staging.subscriptions ADD COLUMN IF NOT EXISTS last_charged_date text;

-- MIGRATION: 20260920_wa_inbox.sql
-- Caixa de entrada WhatsApp Cloud API (PII: telefone + texto).
-- Incremental: rode no SQL Editor se o schema.sql completo já foi aplicado.
-- Sem policies para anon/authenticated: só service_role (bypass RLS).

create table if not exists staging.wa_threads (
  id uuid primary key default gen_random_uuid(),
  wa_id text not null unique,
  profile_name text,
  last_message_at timestamptz not null default now(),
  last_inbound_at timestamptz,
  last_preview text not null default '',
  unread_count integer not null default 0 check (unread_count >= 0),
  created_at timestamptz not null default now()
);

CREATE INDEX IF NOT EXISTS idx_wa_threads_last_message_at
  on staging.wa_threads using btree (last_message_at desc);

create table if not exists staging.wa_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references staging.wa_threads (id) on delete cascade,
  wa_message_id text unique,
  direction text not null check (direction in ('in', 'out')),
  type text not null default 'text',
  body text not null default '',
  status text,
  created_at timestamptz not null default now()
);

CREATE INDEX IF NOT EXISTS idx_wa_messages_thread_created
  on staging.wa_messages using btree (thread_id, created_at);
CREATE INDEX IF NOT EXISTS idx_wa_messages_wa_message_id
  on staging.wa_messages using btree (wa_message_id);

alter table staging.wa_threads enable row level security;
alter table staging.wa_messages enable row level security;

revoke all on table staging.wa_threads from anon, authenticated, public;
revoke all on table staging.wa_messages from anon, authenticated, public;
grant all on table staging.wa_threads to service_role;
grant all on table staging.wa_messages to service_role;


-- MIGRATION: 20260926_rpc_restore_backup.sql
-- Function to atomically replace the database with backup data
CREATE OR REPLACE FUNCTION restore_backup_replace(
  backup_data JSONB
) RETURNS void AS $$
BEGIN
  -- 1. Wipe all operational tables (excluding system reservations 'impossible')
  DELETE FROM appointments WHERE id != 'impossible';
  DELETE FROM sales WHERE id != 'impossible';
  DELETE FROM expenses WHERE id != 'impossible';
  DELETE FROM products WHERE id != 'impossible';
  DELETE FROM services WHERE id != 'impossible';
  DELETE FROM plans WHERE id != 'impossible';
  DELETE FROM clients WHERE id != 'impossible';
  
  -- Reset clients operational state gracefully for edge cases
  UPDATE clients SET plan_id = NULL, plan_start_date = NULL, plan_end_date = NULL WHERE id != 'impossible';

  -- 2. Restore Plans
  IF backup_data ? 'plans' THEN
    INSERT INTO plans (id, name, description, price, cuts_per_month, benefits, active, custom_price, start_date, end_date, created_at)
    SELECT
      (p->>'id')::uuid,
      p->>'name',
      p->>'description',
      (p->>'price')::numeric,
      (p->>'cuts_per_month')::integer,
      ARRAY(SELECT jsonb_array_elements_text(p->'benefits')),
      (p->>'active')::boolean,
      (p->>'custom_price')::boolean,
      (p->>'start_date')::date,
      (p->>'end_date')::date,
      COALESCE((p->>'created_at')::timestamp with time zone, now())
    FROM jsonb_array_elements(backup_data->'plans') AS p;
  END IF;

  -- 3. Restore Services
  IF backup_data ? 'services' THEN
    INSERT INTO services (id, name, price, duration_min, active)
    SELECT
      (s->>'id')::uuid,
      s->>'name',
      (s->>'price')::numeric,
      (s->>'duration_min')::integer,
      COALESCE((s->>'active')::boolean, true)
    FROM jsonb_array_elements(backup_data->'services') AS s;
  END IF;

  -- 4. Restore Clients
  IF backup_data ? 'clients' THEN
    INSERT INTO clients (id, name, phone, address, email, plan_id, default_price, notes, custom_cuts, custom_beards, custom_eyebrows, plan_start_date, plan_end_date, created_at)
    SELECT
      (c->>'id')::uuid,
      c->>'name',
      c->>'phone',
      COALESCE(c->>'address', ''),
      c->>'email',
      (c->>'plan_id')::uuid,
      COALESCE((c->>'default_price')::numeric, 0),
      c->>'notes',
      (c->>'custom_cuts')::integer,
      (c->>'custom_beards')::integer,
      (c->>'custom_eyebrows')::integer,
      (c->>'plan_start_date')::date,
      (c->>'plan_end_date')::date,
      COALESCE((c->>'created_at')::timestamp with time zone, now())
    FROM jsonb_array_elements(backup_data->'clients') AS c;
  END IF;

  -- 5. Restore Products
  IF backup_data ? 'products' THEN
    INSERT INTO products (id, name, cost_price, sale_price, stock, min_stock, active, created_at)
    SELECT
      (pr->>'id')::uuid,
      pr->>'name',
      (pr->>'cost_price')::numeric,
      (pr->>'sale_price')::numeric,
      (pr->>'stock')::integer,
      COALESCE((pr->>'min_stock')::integer, 0),
      COALESCE((pr->>'active')::boolean, true),
      COALESCE((pr->>'created_at')::timestamp with time zone, now())
    FROM jsonb_array_elements(backup_data->'products') AS pr;
  END IF;

  -- 6. Restore Appointments
  IF backup_data ? 'appointments' THEN
    INSERT INTO appointments (id, client_id, service_id, date, time, price, list_price, price_kind, status, notes, created_at)
    SELECT
      (a->>'id')::uuid,
      (a->>'client_id')::uuid,
      (a->>'service_id')::uuid,
      (a->>'date')::date,
      (a->>'time')::time,
      (a->>'price')::numeric,
      COALESCE((a->>'list_price')::numeric, (a->>'price')::numeric),
      COALESCE(a->>'price_kind', 'avulso'),
      COALESCE(a->>'status', 'agendado'),
      a->>'notes',
      COALESCE((a->>'created_at')::timestamp with time zone, now())
    FROM jsonb_array_elements(backup_data->'appointments') AS a;
  END IF;

  -- 7. Restore Sales
  IF backup_data ? 'sales' THEN
    INSERT INTO sales (id, product_id, quantity, unit_cost, unit_price, payment_method, sold_at)
    SELECT
      (sl->>'id')::uuid,
      (sl->>'product_id')::uuid,
      (sl->>'quantity')::integer,
      COALESCE((sl->>'unit_cost')::numeric, 0),
      (sl->>'unit_price')::numeric,
      'balcao',
      COALESCE((sl->>'sold_at')::timestamp with time zone, now())
    FROM jsonb_array_elements(backup_data->'sales') AS sl;
  END IF;

  -- 8. Restore Expenses
  IF backup_data ? 'expenses' THEN
    INSERT INTO expenses (id, description, amount, kind, category, date, recurring, created_at)
    SELECT
      (e->>'id')::uuid,
      e->>'description',
      (e->>'amount')::numeric,
      e->>'kind',
      e->>'category',
      (e->>'date')::date,
      COALESCE((e->>'recurring')::boolean, false),
      COALESCE((e->>'created_at')::timestamp with time zone, now())
    FROM jsonb_array_elements(backup_data->'expenses') AS e;
  END IF;

END;
$$ LANGUAGE plpgsql SECURITY DEFINER;




GRANT ALL ON ALL TABLES IN SCHEMA staging TO anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA staging TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA staging TO anon, authenticated, service_role;

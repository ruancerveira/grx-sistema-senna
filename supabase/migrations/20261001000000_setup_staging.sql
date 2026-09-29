SET search_path TO staging, public;\nCREATE SCHEMA IF NOT EXISTS staging;\n\n-- ============================================================================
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
create table staging.plans (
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
create table staging.clients (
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

create index idx_clients_name on staging.clients using btree (name);
create index idx_clients_plan_id on staging.clients using btree (plan_id);
create index idx_clients_phone on staging.clients using btree (phone);

-- ---------------------------------------------------------------------------
-- Serviços (tipos de corte)
-- ---------------------------------------------------------------------------
create table staging.services (
  id text primary key,
  name text not null,
  price numeric(10, 2) not null check (price >= 0),
  duration_min integer not null check (duration_min > 0),
  active boolean not null default true
);

-- ---------------------------------------------------------------------------
-- Agendamentos
-- ---------------------------------------------------------------------------
create table staging.appointments (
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

create index idx_appointments_date on staging.appointments using btree (date);
create index idx_appointments_client_id on staging.appointments using btree (client_id);
create index idx_appointments_status_date on staging.appointments using btree (status, date);
create index idx_appointments_date_time on staging.appointments using btree (date, time);
create unique index idx_appointments_open_slot on staging.appointments using btree (date, time)
  where status <> 'cancelado';

-- ---------------------------------------------------------------------------
-- Produtos (bebidas do estoque)
-- ---------------------------------------------------------------------------
create table staging.products (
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

create index idx_products_name on staging.products using btree (name);

-- ---------------------------------------------------------------------------
-- Vendas de bebidas (preço/custo congelados no momento da venda)
-- ---------------------------------------------------------------------------
create table staging.sales (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references staging.products (id) on delete restrict,
  quantity numeric(10, 2) not null check (quantity > 0),
  unit_cost numeric(10, 2) not null check (unit_cost >= 0),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  sold_at timestamptz not null default now()
);

create index idx_sales_sold_at on staging.sales using btree (sold_at);
create index idx_sales_product_id on staging.sales using btree (product_id);

-- ---------------------------------------------------------------------------
-- Despesas (fixas e variáveis)
-- ---------------------------------------------------------------------------
create table staging.expenses (
  id uuid primary key default gen_random_uuid(),
  description text not null,
  amount numeric(10, 2) not null check (amount > 0),
  kind expense_kind not null,
  category text not null default 'Geral',
  date date not null,
  recurring boolean not null default false,
  created_at timestamptz not null default now()
);

create index idx_expenses_date on staging.expenses using btree (date);
create index idx_expenses_kind_date on staging.expenses using btree (kind, date);

-- ---------------------------------------------------------------------------
-- Auditoria
-- ---------------------------------------------------------------------------
create table staging.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor text not null,
  action audit_action not null,
  entity text not null,
  entity_id text,
  details text not null default '',
  created_at timestamptz not null default now()
);

create index idx_audit_created_at on staging.audit_log using btree (created_at desc);
create index idx_audit_entity on staging.audit_log using btree (entity, entity_id);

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

create table staging.subscriptions (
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

create index idx_subscriptions_barber on staging.subscriptions using btree (barber_id);
create index idx_subscriptions_barber_status on staging.subscriptions using btree (barber_id, status);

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
create table staging.wa_threads (
  id uuid primary key default gen_random_uuid(),
  wa_id text not null unique,
  profile_name text,
  last_message_at timestamptz not null default now(),
  last_inbound_at timestamptz,
  last_preview text not null default '',
  unread_count integer not null default 0 check (unread_count >= 0),
  created_at timestamptz not null default now()
);

create index idx_wa_threads_last_message_at
  on staging.wa_threads using btree (last_message_at desc);

create table staging.wa_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references staging.wa_threads (id) on delete cascade,
  wa_message_id text unique,
  direction text not null check (direction in ('in', 'out')),
  type text not null default 'text',
  body text not null default '',
  status text,
  created_at timestamptz not null default now()
);

create index idx_wa_messages_thread_created
  on staging.wa_messages using btree (thread_id, created_at);
create index idx_wa_messages_wa_message_id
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
create table staging.agenda_closures (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  start_time time not null,
  end_time time not null,
  reason text,
  created_at timestamptz not null default now()
);

create index idx_agenda_closures_date on staging.agenda_closures using btree (date);

alter table staging.agenda_closures enable row level security;
create policy "authenticated_read_closures" on staging.agenda_closures for select to authenticated using (true);
create policy "authenticated_write_closures" on staging.agenda_closures for all to authenticated using (true) with check (true);
create policy "anon_read_closures" on staging.agenda_closures for select to anon using (true);

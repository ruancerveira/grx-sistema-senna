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
    where table_schema = 'public'
      and table_name = 'subscriptions'
      and column_name = 'stripe_subscription_id'
  ) then
    alter table public.subscriptions rename column stripe_subscription_id to mp_preapproval_id;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'subscriptions'
      and column_name = 'stripe_customer_id'
  ) then
    alter table public.subscriptions rename column stripe_customer_id to mp_payer_id;
  end if;
end $$;

alter table public.subscriptions alter column mp_payer_id drop not null;
alter table public.subscriptions alter column status set default 'incomplete';

-- Garante a unicidade do id externo do Mercado Pago
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'subscriptions_mp_preapproval_id_key'
  ) then
    alter table public.subscriptions
      add constraint subscriptions_mp_preapproval_id_key unique (mp_preapproval_id);
  end if;
end $$;

-- 2) Colunas financeiras (recorrentistas)
alter table public.subscriptions add column if not exists next_payment_date text;
alter table public.subscriptions add column if not exists charged_amount numeric(10, 2) not null default 0;
alter table public.subscriptions add column if not exists charged_quantity integer not null default 0;
alter table public.subscriptions add column if not exists last_charged_date text;

-- 3) Índices
create index if not exists idx_subscriptions_barber
  on public.subscriptions using btree (barber_id);
create index if not exists idx_subscriptions_barber_status
  on public.subscriptions using btree (barber_id, status);

-- 4) RLS (leitura autenticada por tenant; escrita via service_role pelo webhook)
alter table public.subscriptions enable row level security;

drop policy if exists "authenticated_read_subscriptions" on public.subscriptions;
drop policy if exists "tenant_read_subscriptions" on public.subscriptions;
create policy "tenant_read_subscriptions" on public.subscriptions
  for select to authenticated
  using (
    barber_id = coalesce(auth.jwt() -> 'app_metadata' ->> 'barber_id', '')
  );

grant all on table public.subscriptions to service_role;

-- 5) Realtime
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'subscriptions'
  ) then
    alter publication supabase_realtime add table public.subscriptions;
  end if;
end $$;
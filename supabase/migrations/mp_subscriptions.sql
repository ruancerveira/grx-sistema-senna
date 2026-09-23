-- ============================================================================
-- Migração: Stripe -> Mercado Pago (assinaturas)
-- Rode no SQL Editor do Supabase se o schema antigo (stripe_*) já estiver aplicado.
-- ============================================================================

alter table public.plans drop column if exists stripe_price_id;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'subscriptions'
      and column_name = 'stripe_subscription_id'
  ) then
    alter table public.subscriptions rename column stripe_subscription_id to mp_preapproval_id;
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'subscriptions'
      and column_name = 'stripe_customer_id'
  ) then
    alter table public.subscriptions rename column stripe_customer_id to mp_payer_id;
  end if;
end $$;

alter table public.subscriptions alter column mp_payer_id drop not null;
alter table public.subscriptions alter column status set default 'incomplete';

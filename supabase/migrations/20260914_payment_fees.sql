
create table if not exists public.payment_fees_config (
  module text not null,
  method text not null,
  fee_percentage numeric not null default 0,
  primary key (module, method)
);
alter table public.payment_fees_config enable row level security;
create policy "authenticated_read_fees" on public.payment_fees_config for select to authenticated using (true);
create policy "authenticated_write_fees" on public.payment_fees_config for all to authenticated using (true) with check (true);

alter table public.appointments
add column if not exists payment_method text,
add column if not exists fee_amount numeric not null default 0,
add column if not exists net_price numeric;

update public.appointments set net_price = price where net_price is null;

alter table public.sales
add column if not exists payment_method text,
add column if not exists fee_amount numeric not null default 0,
add column if not exists net_price numeric;

update public.sales set net_price = (quantity * unit_price) where net_price is null;


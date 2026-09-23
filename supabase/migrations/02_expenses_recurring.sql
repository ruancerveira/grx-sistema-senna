-- Despesas "para sempre": recorrência mensal sem recadastro.
alter table public.expenses
  add column if not exists recurring boolean not null default false;

create index if not exists idx_expenses_recurring
  on public.expenses using btree (recurring, date);
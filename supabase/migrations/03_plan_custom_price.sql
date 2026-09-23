-- Preço personalizado no checkout: plano com valor aberto/editável na compra.
alter table public.plans
  add column if not exists custom_price boolean not null default false;
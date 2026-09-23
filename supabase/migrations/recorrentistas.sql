-- ============================================================================
-- Migração: Recorrentistas (dados financeiros do Mercado Pago)
-- Adiciona colunas de arrecadação e datas de cobrança à tabela subscriptions.
-- Rode no SQL Editor do Supabase.
-- ============================================================================

alter table public.subscriptions add column if not exists next_payment_date text;
alter table public.subscriptions add column if not exists charged_amount numeric(10, 2) not null default 0;
alter table public.subscriptions add column if not exists charged_quantity integer not null default 0;
alter table public.subscriptions add column if not exists last_charged_date text;
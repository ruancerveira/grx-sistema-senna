-- Migração 05: Datas de vigência nos planos e assinaturas
ALTER TABLE public.plans
ADD COLUMN IF NOT EXISTS start_date date,
ADD COLUMN IF NOT EXISTS end_date date;

ALTER TABLE public.clients
ADD COLUMN IF NOT EXISTS plan_start_date date,
ADD COLUMN IF NOT EXISTS plan_end_date date;

ALTER TABLE public.subscriptions
ADD COLUMN IF NOT EXISTS start_date date,
ADD COLUMN IF NOT EXISTS end_date date;

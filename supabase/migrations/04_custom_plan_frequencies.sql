-- Adiciona colunas para armazenar a frequência personalizada do plano do cliente
ALTER TABLE public.subscriptions 
ADD COLUMN IF NOT EXISTS custom_cuts integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS custom_beards integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS custom_eyebrows integer DEFAULT 0;

ALTER TABLE public.clients 
ADD COLUMN IF NOT EXISTS custom_cuts integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS custom_beards integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS custom_eyebrows integer DEFAULT 0;

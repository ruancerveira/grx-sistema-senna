-- ============================================================================
-- MIGRAÇÃO: RETENÇÃO DE SERVIÇOS E FRUIÇÃO DE PLANOS CANCELADOS
-- Projeto: GRX Sistema Senna
-- ============================================================================

-- 1. Coluna de data/hora do cancelamento no cliente
ALTER TABLE public.clients
ADD COLUMN IF NOT EXISTS plan_canceled_at TIMESTAMPTZ;

-- 2. Coluna de data/hora do cancelamento na assinatura
ALTER TABLE public.subscriptions
ADD COLUMN IF NOT EXISTS canceled_at TIMESTAMPTZ;

-- 3. Índices para performance em buscas de planos em período de fruição
CREATE INDEX IF NOT EXISTS idx_clients_plan_canceled_at ON public.clients(plan_canceled_at) WHERE plan_canceled_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_subscriptions_canceled_at ON public.subscriptions(canceled_at) WHERE canceled_at IS NOT NULL;

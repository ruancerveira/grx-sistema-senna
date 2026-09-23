-- ============================================================================
-- NOTIFICAÇÕES DE PLANOS & FLUXO DE CANCELAMENTO
-- Projeto: GRX Sistema Senna
-- ============================================================================

-- 1. Atualizar constraint de categorias na tabela notifications
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_category_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_category_check 
  CHECK (category IN (
    'appointment_created', 
    'appointment_canceled', 
    'appointment_reminder', 
    'ai_insight', 
    'system',
    'plan_created',
    'plan_payment_approved',
    'plan_payment_due',
    'plan_cancellation_requested'
  ));

-- 2. Adicionar coluna cancel_requested_at nas tabelas clients e subscriptions
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS cancel_requested_at TIMESTAMPTZ;
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS cancel_requested_at TIMESTAMPTZ;

-- 3. Índices para consultas rápidas
CREATE INDEX IF NOT EXISTS idx_clients_cancel_requested ON public.clients(cancel_requested_at) WHERE cancel_requested_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_subscriptions_cancel_requested ON public.subscriptions(cancel_requested_at) WHERE cancel_requested_at IS NOT NULL;

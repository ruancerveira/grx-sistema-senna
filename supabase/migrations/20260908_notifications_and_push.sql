-- ============================================================================
-- NOTIFICAÇÕES & WEB PUSH (IN-APP + CELULAR)
-- Projeto: GRX Sistema Senna (Barbearia)
-- ============================================================================

-- 1. Tabela de Notificações In-App
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_type TEXT NOT NULL CHECK (recipient_type IN ('manager', 'client', 'all')),
  recipient_id TEXT NOT NULL, -- email/id do gerente ou telefone do cliente
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('appointment_created', 'appointment_canceled', 'appointment_reminder', 'ai_insight', 'system')),
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON public.notifications(recipient_type, recipient_id, read);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON public.notifications(created_at DESC);

-- 2. Tabela de Subscrições Web Push (Navegadores Mobile e Desktop)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_type TEXT NOT NULL CHECK (recipient_type IN ('manager', 'client')),
  recipient_id TEXT NOT NULL, -- email/id do gerente ou telefone do cliente
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_subs_recipient ON public.push_subscriptions(recipient_type, recipient_id);

-- 3. Habilitar RLS
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "allow_read_notifications" ON public.notifications;
CREATE POLICY "allow_read_notifications" ON public.notifications
  FOR SELECT TO authenticated, anon USING (true);

DROP POLICY IF EXISTS "allow_write_notifications" ON public.notifications;
CREATE POLICY "allow_write_notifications" ON public.notifications
  FOR ALL TO authenticated, anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "allow_all_push_subs" ON public.push_subscriptions;
CREATE POLICY "allow_all_push_subs" ON public.push_subscriptions
  FOR ALL TO authenticated, anon USING (true) WITH CHECK (true);

-- 4. Habilitar Supabase Realtime para a tabela notifications
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
      AND schemaname = 'public' 
      AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END $$;

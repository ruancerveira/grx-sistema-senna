-- =============================================================================
-- SENTINEL-GRX P0: Security Hardening — Fechar RLS em tabelas críticas
-- Data: 2026-09-17
-- Objetivo: Revogar acesso anon/authenticated a tabelas sensíveis.
--           O backend opera exclusivamente via service_role, então
--           bloquear os roles públicos não afeta a aplicação.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. NOTIFICATIONS — Fechar acesso anon/authenticated (Nível VERMELHO)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "allow_read_notifications" ON public.notifications;
DROP POLICY IF EXISTS "allow_write_notifications" ON public.notifications;

REVOKE ALL ON TABLE public.notifications FROM anon, authenticated, public;
GRANT ALL ON TABLE public.notifications TO service_role;

-- Manter policy de leitura apenas para service_role (Realtime filtrado server-side)
CREATE POLICY "service_role_full_access_notifications"
  ON public.notifications
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 2. PUSH_SUBSCRIPTIONS — Fechar acesso anon/authenticated (Nível VERMELHO)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "allow_all_push_subs" ON public.push_subscriptions;

REVOKE ALL ON TABLE public.push_subscriptions FROM anon, authenticated, public;
GRANT ALL ON TABLE public.push_subscriptions TO service_role;

CREATE POLICY "service_role_full_access_push_subs"
  ON public.push_subscriptions
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 3. CLIENTS — Revogar escrita de authenticated (Nível ALTO)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "authenticated_read_clients" ON public.clients;
DROP POLICY IF EXISTS "authenticated_write_clients" ON public.clients;
-- Remover qualquer policy residual com USING (true) para authenticated
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'clients'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.clients', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON TABLE public.clients FROM anon, authenticated, public;
GRANT ALL ON TABLE public.clients TO service_role;

CREATE POLICY "service_role_full_access_clients"
  ON public.clients FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 4. APPOINTMENTS — Revogar acesso de authenticated e corrigir CASCADE
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'appointments'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.appointments', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON TABLE public.appointments FROM anon, authenticated, public;
GRANT ALL ON TABLE public.appointments TO service_role;

CREATE POLICY "service_role_full_access_appointments"
  ON public.appointments FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- Corrigir FK CASCADE destrutiva → RESTRICT (preserva histórico contábil)
ALTER TABLE public.appointments
  DROP CONSTRAINT IF EXISTS appointments_client_id_fkey;
ALTER TABLE public.appointments
  ADD CONSTRAINT appointments_client_id_fkey
    FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE RESTRICT;

-- ---------------------------------------------------------------------------
-- 5. EXPENSES — Revogar acesso de authenticated (Nível ALTO)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'expenses'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.expenses', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON TABLE public.expenses FROM anon, authenticated, public;
GRANT ALL ON TABLE public.expenses TO service_role;

CREATE POLICY "service_role_full_access_expenses"
  ON public.expenses FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 6. AI_INSIGHTS_HISTORY — Revogar acesso de authenticated (Nível ALTO)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'ai_insights_history'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.ai_insights_history', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON TABLE public.ai_insights_history FROM anon, authenticated, public;
GRANT ALL ON TABLE public.ai_insights_history TO service_role;

CREATE POLICY "service_role_full_access_ai_insights"
  ON public.ai_insights_history FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 7. PRODUCTS — Revogar escrita de authenticated (Nível MÉDIO)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'products'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.products', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON TABLE public.products FROM anon, authenticated, public;
GRANT ALL ON TABLE public.products TO service_role;

CREATE POLICY "service_role_full_access_products"
  ON public.products FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 8. AUDIT_LOG — Revogar INSERT de authenticated (forja de auditoria)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "authenticated_insert_audit" ON public.audit_log;

DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'audit_log'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.audit_log', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON TABLE public.audit_log FROM anon, authenticated, public;
GRANT ALL ON TABLE public.audit_log TO service_role;

CREATE POLICY "service_role_full_access_audit"
  ON public.audit_log FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 9. SELL_PRODUCT RPC — Restringir a service_role
-- ---------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.sell_product(uuid, numeric) FROM authenticated, anon, public;
GRANT EXECUTE ON FUNCTION public.sell_product(uuid, numeric) TO service_role;

-- ---------------------------------------------------------------------------
-- 10. SALES — Revogar INSERT irrestrito de authenticated
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sales'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.sales', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON TABLE public.sales FROM anon, authenticated, public;
GRANT ALL ON TABLE public.sales TO service_role;

CREATE POLICY "service_role_full_access_sales"
  ON public.sales FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 11. PLANS — Revogar escrita de authenticated
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'plans'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.plans', pol.policyname);
  END LOOP;
END $$;

-- Manter leitura anon para catálogo público de planos
REVOKE ALL ON TABLE public.plans FROM authenticated, public;
GRANT SELECT ON TABLE public.plans TO anon;
GRANT ALL ON TABLE public.plans TO service_role;

CREATE POLICY "anon_read_plans"
  ON public.plans FOR SELECT TO anon
  USING (true);

CREATE POLICY "service_role_full_access_plans"
  ON public.plans FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 12. PAYMENT_FEES_CONFIG — Revogar acesso de authenticated
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'payment_fees_config'
      AND roles @> ARRAY['authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.payment_fees_config', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON TABLE public.payment_fees_config FROM anon, authenticated, public;
GRANT ALL ON TABLE public.payment_fees_config TO service_role;

CREATE POLICY "service_role_full_access_fees"
  ON public.payment_fees_config FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- =============================================================================
-- FIM DA MIGRATION DE SEGURANÇA P0
-- Verificação: após aplicar, testar que o painel administrativo continua
-- funcional (todas as operações passam pelo service_role via Next.js API).
-- =============================================================================

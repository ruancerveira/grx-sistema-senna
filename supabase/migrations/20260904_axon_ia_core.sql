-- ============================================================================
-- AXON IA — Tabela Canônica de Insights e Histórico de Decisões HITL
-- Projeto: GRX Sistema Senna (Barbearia)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ai_insights_history (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  source TEXT NOT NULL CHECK(source IN ('proactive', 'reactive')),
  type TEXT NOT NULL CHECK(type IN ('insight', 'action_approval', 'chat_response')),
  urgency TEXT NOT NULL CHECK(urgency IN ('low', 'medium', 'high')),
  message TEXT NOT NULL,
  action_card_json JSONB,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK(status IN ('pending', 'approved', 'rejected', 'informational', 'expired', 'executed')),
  saas_tier TEXT NOT NULL CHECK(saas_tier IN ('inicial', 'pro', 'plus')),
  user_id TEXT,
  user_prompt TEXT,
  intent TEXT CHECK(intent IS NULL OR intent IN ('read', 'write', 'clarify')),
  model TEXT,
  raw_response_json JSONB,
  decision_by TEXT,
  decision_at BIGINT,
  executed_at BIGINT,
  execution_result_json JSONB,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,

  -- Decisões Executivas do Agente (HITL)
  action_type TEXT,
  target_entity_id TEXT,
  suggested_params_json JSONB,

  -- Governança e Auditoria de ROI
  metrics_at_approval_json JSONB,
  metrics_after_json JSONB,
  roi_realized DOUBLE PRECISION
);

-- Índices essenciais para consultas de alta performance e multi-tenant
CREATE INDEX IF NOT EXISTS idx_ai_insights_tenant_status ON public.ai_insights_history(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_ai_insights_created_at ON public.ai_insights_history(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_insights_action_type ON public.ai_insights_history(action_type);

-- Habilitar RLS
ALTER TABLE public.ai_insights_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_read_insights" ON public.ai_insights_history;
CREATE POLICY "authenticated_read_insights" ON public.ai_insights_history
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "authenticated_write_insights" ON public.ai_insights_history;
CREATE POLICY "authenticated_write_insights" ON public.ai_insights_history
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

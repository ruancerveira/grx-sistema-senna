-- 20261002000001_multi_barber_production_sync.sql
-- Alinhamento de produção para arquitetura multi-barbeiro completa

-- 1. Criar tabela barbers em public se não existir
CREATE TABLE IF NOT EXISTS public.barbers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  email TEXT,
  phone TEXT,
  avatar_url TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Upsert dos barbeiros reais com credenciais oficiais
INSERT INTO public.barbers (id, name, slug, email, active)
VALUES
  ('senna',    'Caio Miranda', 'senna',    'caiomiranda979@gmail.com', true),
  ('barber-2', 'Will Senna',   'barber-2', 'Willsenna7@gmail.com',     true)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  slug = EXCLUDED.slug,
  email = EXCLUDED.email,
  active = EXCLUDED.active;

-- 3. Coluna barber_id em plans referenciando public.barbers
ALTER TABLE public.plans
  ADD COLUMN IF NOT EXISTS barber_id TEXT DEFAULT 'senna'
  REFERENCES public.barbers(id);

-- 4. Coluna preferred_barber_id em clients referenciando public.barbers
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS preferred_barber_id TEXT
  REFERENCES public.barbers(id);

-- 5. Migrar planos legados sem barber_id para Caio Miranda ('senna')
UPDATE public.plans SET barber_id = 'senna' WHERE barber_id IS NULL;

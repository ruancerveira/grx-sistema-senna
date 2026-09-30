-- 20261002000002_rodada_b_clients_services.sql
-- Adiciona active em clients e isolamento de barber_id em services

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS barber_id TEXT DEFAULT 'senna' REFERENCES public.barbers(id);

UPDATE public.services SET barber_id = 'senna' WHERE barber_id IS NULL;
ALTER TABLE public.services ALTER COLUMN barber_id SET NOT NULL;

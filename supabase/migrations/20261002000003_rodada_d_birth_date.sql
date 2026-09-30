-- 20261002000003_rodada_d_birth_date.sql
-- Adiciona data de nascimento no cadastro de cliente

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS birth_date DATE NULL;

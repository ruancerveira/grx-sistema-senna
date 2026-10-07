-- 20261006000000_expenses_barber_id.sql
-- Dono da despesa por barbeiro. Coluna NULLABLE e sem backfill:
--   barber_id NULL + categoria de Senna Shop  => despesa compartilhada da loja
--   barber_id NULL + demais categorias        => legado, tratado pela aplicação como do barbeiro fundador ("senna")
-- Aditiva e reversível (DROP COLUMN), sem reescrita de dados existentes.

ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS barber_id TEXT REFERENCES public.barbers(id);

CREATE INDEX IF NOT EXISTS idx_expenses_barber_id ON public.expenses (barber_id);

-- 20261002000004_rodada_d_rpc_birthdays.sql
-- RPC para extrair aniversariantes do dia

CREATE OR REPLACE FUNCTION public.get_active_birthdays(p_month INT, p_day INT)
RETURNS SETOF public.clients
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM public.clients
  WHERE active = true
    AND birth_date IS NOT NULL
    AND EXTRACT(MONTH FROM birth_date) = p_month
    AND EXTRACT(DAY   FROM birth_date) = p_day;
$$;

-- Restringir execução ao service_role
REVOKE EXECUTE ON FUNCTION public.get_active_birthdays(INT, INT) FROM public, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.get_active_birthdays(INT, INT) TO service_role;

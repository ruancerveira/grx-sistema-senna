-- ============================================================================
-- Seed de catálogo: tabela de serviços + planos Senna.
-- Rode DEPOIS de supabase/schema.sql. Não insere clientes nem agenda.
-- IDs estáveis (text) batem com src/lib/seed.ts e com o external_reference do Mercado Pago.
-- ============================================================================

insert into public.services (id, name, price, duration_min, active) values
  ('srv-corte', 'Corte', 60, 30, true),
  ('srv-corte-barba', 'Corte + Barba', 100, 60, true),
  ('srv-corte-sobrancelha', 'Corte + Sobrancelha', 80, 30, true),
  ('srv-combo-full', 'Corte + Sobrancelha + Barba', 120, 60, true),
  ('srv-barba', 'Barba', 50, 30, true),
  ('srv-sobrancelha', 'Sobrancelha', 20, 30, true),
  ('srv-luzes', 'Corte + Luzes/Platinado', 200, 120, true)
on conflict (id) do update set
  name = excluded.name,
  price = excluded.price,
  duration_min = excluded.duration_min,
  active = excluded.active;

insert into public.plans (
  id, name, description, price, cuts_per_month, benefits, active
) values
  (
    'plan-corte-2x',
    'Senna Club — 2x',
    '2 cortes no mês. Economia vs. avulso (R$ 60 cada).',
    80,
    2,
    array['2 cortes por mês', 'Economia de R$ 40 vs. avulso', 'Agendamento prioritário', '10% de desconto no Senna shop'],
    true
  ),
  (
    'plan-corte-3x',
    'Senna Club — 3x',
    '3 cortes no mês. Ideal para quem mantém sempre alinhado.',
    150,
    3,
    array['3 cortes por mês', 'Economia de R$ 30 vs. avulso', 'Agendamento prioritário', '10% de desconto no Senna shop'],
    true
  ),
  (
    'plan-corte-4x',
    'Senna Club — 4x',
    '4 cortes no mês. Melhor custo por corte.',
    170,
    4,
    array['4 cortes por mês', 'Economia de R$ 70 vs. avulso', 'Agendamento prioritário', '10% de desconto no Senna shop'],
    true
  ),
  (
    'plan-corte-barba-2x',
    'Senna Premium — 2x',
    '2 combos de corte + barba no mês (avulso: R$ 100 cada).',
    160,
    2,
    array['2 cortes + barba por mês', 'Economia de R$ 40 vs. avulso', 'Agendamento prioritário', '10% de desconto no Senna shop'],
    true
  ),
  (
    'plan-corte-barba-3x',
    'Senna Premium — 3x',
    '3 combos de corte + barba no mês.',
    230,
    3,
    array['3 cortes + barba por mês', 'Economia de R$ 70 vs. avulso', 'Agendamento prioritário', '10% de desconto no Senna shop'],
    true
  ),
  (
    'plan-corte-barba-4x',
    'Senna Premium — 4x',
    '4 combos de corte + barba no mês. Barba sempre no ponto.',
    340,
    4,
    array['4 cortes + barba por mês', 'Economia de R$ 60 vs. avulso', 'Agendamento prioritário', '10% de desconto no Senna shop'],
    true
  ),
  (
    'plan-full-2x',
    'Senna Deluxe — 2x',
    'Corte + barba + sobrancelha, 2x no mês (avulso: R$ 120 cada).',
    180,
    2,
    array['2 cortes + barba + sobrancelha por mês', 'Economia de R$ 60 vs. avulso', 'Agendamento prioritário', '10% de desconto no Senna shop'],
    true
  ),
  (
    'plan-full-3x',
    'Senna Deluxe — 3x',
    'Corte + barba + sobrancelha, 3x no mês.',
    250,
    3,
    array['3 cortes + barba + sobrancelha por mês', 'Economia de R$ 110 vs. avulso', 'Agendamento prioritário', '10% de desconto no Senna shop'],
    true
  ),
  (
    'plan-full-4x',
    'Senna Deluxe — 4x',
    'Corte + barba + sobrancelha, 4x no mês. Tratamento VIP completo.',
    380,
    4,
    array['4 cortes + barba + sobrancelha por mês', 'Economia de R$ 100 vs. avulso', 'Agendamento prioritário', '10% de desconto no Senna shop'],
    true
  )
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  price = excluded.price,
  cuts_per_month = excluded.cuts_per_month,
  benefits = excluded.benefits,
  active = excluded.active;

-- ============================================================================
-- Migração: Estoque com números quebrados (decimais)
-- Converte estoque, estoque mínimo e quantidade de venda para numeric.
-- ============================================================================

alter table public.products alter column stock type numeric(10, 2);
alter table public.products alter column min_stock type numeric(10, 2);
alter table public.sales alter column quantity type numeric(10, 2);

-- Recria a função transacional de venda aceitando quantidade decimal.
create or replace function public.sell_product(p_product_id uuid, p_quantity numeric)
returns public.sales
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product public.products%rowtype;
  v_sale public.sales%rowtype;
begin
  if p_quantity <= 0 then
    raise exception 'Quantidade mínima é 0,01';
  end if;

  select * into v_product
  from public.products
  where id = p_product_id
  for update;

  if not found then
    raise exception 'Produto não encontrado';
  end if;

  if v_product.stock < p_quantity then
    raise exception 'Estoque insuficiente: restam % unidade(s)', v_product.stock;
  end if;

  update public.products
  set stock = stock - p_quantity
  where id = p_product_id;

  insert into public.sales (product_id, quantity, unit_cost, unit_price)
  values (p_product_id, p_quantity, v_product.cost_price, v_product.sale_price)
  returning * into v_sale;

  insert into public.audit_log (actor, action, entity, entity_id, details)
  values (
    coalesce(auth.jwt() ->> 'email', 'sistema'),
    'vender',
    'venda',
    v_sale.id,
    format('Venda de %sx "%s"', p_quantity, v_product.name)
  );

  return v_sale;
end;
$$;

revoke all on function public.sell_product(uuid, numeric) from public, anon;
grant execute on function public.sell_product(uuid, numeric) to authenticated;
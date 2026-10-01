-- Function to atomically replace the database with backup data
CREATE OR REPLACE FUNCTION restore_backup_replace(
  backup_data JSONB
) RETURNS void AS $\$
BEGIN
  -- 1. Wipe all operational tables (excluding system reservations 'impossible')
  DELETE FROM appointments WHERE id != 'impossible';
  DELETE FROM sales WHERE id != 'impossible';
  DELETE FROM expenses WHERE id != 'impossible';
  DELETE FROM products WHERE id != 'impossible';
  DELETE FROM services WHERE id != 'impossible';
  DELETE FROM plans WHERE id != 'impossible';
  DELETE FROM clients WHERE id != 'impossible';
  
  -- Reset clients operational state gracefully for edge cases
  UPDATE clients SET plan_id = NULL, plan_start_date = NULL, plan_end_date = NULL WHERE id != 'impossible';

  -- 2. Restore Plans
  IF backup_data ? 'plans' THEN
    INSERT INTO plans (id, name, description, price, cuts_per_month, benefits, active, custom_price, start_date, end_date, created_at)
    SELECT
      (p->>'id')::uuid,
      p->>'name',
      p->>'description',
      (p->>'price')::numeric,
      (p->>'cuts_per_month')::integer,
      ARRAY(SELECT jsonb_array_elements_text(p->'benefits')),
      (p->>'active')::boolean,
      (p->>'custom_price')::boolean,
      (p->>'start_date')::date,
      (p->>'end_date')::date,
      COALESCE((p->>'created_at')::timestamp with time zone, now())
    FROM jsonb_array_elements(backup_data->'plans') AS p;
  END IF;

  -- 3. Restore Services
  IF backup_data ? 'services' THEN
    INSERT INTO services (id, name, price, duration_min, active)
    SELECT
      (s->>'id')::uuid,
      s->>'name',
      (s->>'price')::numeric,
      (s->>'duration_min')::integer,
      COALESCE((s->>'active')::boolean, true)
    FROM jsonb_array_elements(backup_data->'services') AS s;
  END IF;

  -- 4. Restore Clients
  IF backup_data ? 'clients' THEN
    INSERT INTO clients (id, name, phone, address, email, plan_id, default_price, notes, custom_cuts, custom_beards, custom_eyebrows, plan_start_date, plan_end_date, created_at)
    SELECT
      (c->>'id')::uuid,
      c->>'name',
      c->>'phone',
      COALESCE(c->>'address', ''),
      c->>'email',
      (c->>'plan_id')::uuid,
      COALESCE((c->>'default_price')::numeric, 0),
      c->>'notes',
      (c->>'custom_cuts')::integer,
      (c->>'custom_beards')::integer,
      (c->>'custom_eyebrows')::integer,
      (c->>'plan_start_date')::date,
      (c->>'plan_end_date')::date,
      COALESCE((c->>'created_at')::timestamp with time zone, now())
    FROM jsonb_array_elements(backup_data->'clients') AS c;
  END IF;

  -- 5. Restore Products
  IF backup_data ? 'products' THEN
    INSERT INTO products (id, name, cost_price, sale_price, stock, min_stock, active, created_at)
    SELECT
      (pr->>'id')::uuid,
      pr->>'name',
      (pr->>'cost_price')::numeric,
      (pr->>'sale_price')::numeric,
      (pr->>'stock')::integer,
      COALESCE((pr->>'min_stock')::integer, 0),
      COALESCE((pr->>'active')::boolean, true),
      COALESCE((pr->>'created_at')::timestamp with time zone, now())
    FROM jsonb_array_elements(backup_data->'products') AS pr;
  END IF;

  -- 6. Restore Appointments
  IF backup_data ? 'appointments' THEN
    INSERT INTO appointments (id, client_id, service_id, date, time, price, list_price, price_kind, status, notes, created_at)
    SELECT
      (a->>'id')::uuid,
      (a->>'client_id')::uuid,
      (a->>'service_id')::uuid,
      (a->>'date')::date,
      a->>'time',
      (a->>'price')::numeric,
      COALESCE((a->>'list_price')::numeric, (a->>'price')::numeric),
      COALESCE(a->>'price_kind', 'avulso'),
      COALESCE(a->>'status', 'agendado'),
      a->>'notes',
      COALESCE((a->>'created_at')::timestamp with time zone, now())
    FROM jsonb_array_elements(backup_data->'appointments') AS a;
  END IF;

  -- 7. Restore Sales
  IF backup_data ? 'sales' THEN
    INSERT INTO sales (id, product_id, quantity, unit_cost, unit_price, payment_method, sold_at)
    SELECT
      (sl->>'id')::uuid,
      (sl->>'product_id')::uuid,
      (sl->>'quantity')::integer,
      COALESCE((sl->>'unit_cost')::numeric, 0),
      (sl->>'unit_price')::numeric,
      'balcao',
      COALESCE((sl->>'sold_at')::timestamp with time zone, now())
    FROM jsonb_array_elements(backup_data->'sales') AS sl;
  END IF;

  -- 8. Restore Expenses
  IF backup_data ? 'expenses' THEN
    INSERT INTO expenses (id, description, amount, kind, category, date, recurring, created_at)
    SELECT
      (e->>'id')::uuid,
      e->>'description',
      (e->>'amount')::numeric,
      e->>'kind',
      e->>'category',
      (e->>'date')::date,
      COALESCE((e->>'recurring')::boolean, false),
      COALESCE((e->>'created_at')::timestamp with time zone, now())
    FROM jsonb_array_elements(backup_data->'expenses') AS e;
  END IF;

END;
$\$ LANGUAGE plpgsql SECURITY DEFINER;


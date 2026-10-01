-- migration_multi_barber_foundation.sql

-- 1. Create table barbers
create table if not exists barbers (
  id text primary key,
  name text not null,
  slug text not null unique,
  email text,
  phone text,
  avatar_url text,
  active boolean not null default true,
  created_at timestamp with time zone not null default now()
);

-- Enable RLS for barbers
alter table barbers enable row level security;

-- Drop policy if exists to avoid errors on reruns
DO $$ 
BEGIN
    DROP POLICY IF EXISTS "Barbeiros são públicos para leitura" ON barbers;
EXCEPTION
    WHEN undefined_object THEN null;
END $$;

create policy "Barbeiros são públicos para leitura" on barbers for select using (true);

-- 2. Seed default barbers
insert into barbers (id, name, slug) values
  ('senna', 'Studio Senna', 'senna'),
  ('barber-2', 'Novo Profissional', 'novo-profissional')
on conflict (id) do nothing;

-- 3. Add barber_id to appointments
alter table appointments 
  add column if not exists barber_id text not null default 'senna' references barbers(id);

-- 4. Safely drop legacy index
drop index if exists idx_appointments_open_slot;

-- 5. Create new compound index
create unique index if not exists idx_appointments_barber_slot 
  on appointments using btree (barber_id, date, time)
  where status <> 'cancelado';

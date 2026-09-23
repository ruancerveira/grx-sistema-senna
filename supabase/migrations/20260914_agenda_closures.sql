create table public.agenda_closures (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  start_time time not null,
  end_time time not null,
  reason text,
  created_at timestamptz not null default now()
);

create index idx_agenda_closures_date on public.agenda_closures using btree (date);

alter table public.agenda_closures enable row level security;
create policy "authenticated_read_closures" on public.agenda_closures for select to authenticated using (true);
create policy "authenticated_write_closures" on public.agenda_closures for all to authenticated using (true) with check (true);
create policy "anon_read_closures" on public.agenda_closures for select to anon using (true);

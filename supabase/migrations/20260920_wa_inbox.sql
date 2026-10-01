-- Caixa de entrada WhatsApp Cloud API (PII: telefone + texto).
-- Incremental: rode no SQL Editor se o schema.sql completo já foi aplicado.
-- Sem policies para anon/authenticated: só service_role (bypass RLS).

create table if not exists public.wa_threads (
  id uuid primary key default gen_random_uuid(),
  wa_id text not null unique,
  profile_name text,
  last_message_at timestamptz not null default now(),
  last_inbound_at timestamptz,
  last_preview text not null default '',
  unread_count integer not null default 0 check (unread_count >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_wa_threads_last_message_at
  on public.wa_threads using btree (last_message_at desc);

create table if not exists public.wa_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.wa_threads (id) on delete cascade,
  wa_message_id text unique,
  direction text not null check (direction in ('in', 'out')),
  type text not null default 'text',
  body text not null default '',
  status text,
  created_at timestamptz not null default now()
);

create index if not exists idx_wa_messages_thread_created
  on public.wa_messages using btree (thread_id, created_at);
create index if not exists idx_wa_messages_wa_message_id
  on public.wa_messages using btree (wa_message_id);

alter table public.wa_threads enable row level security;
alter table public.wa_messages enable row level security;

revoke all on table public.wa_threads from anon, authenticated, public;
revoke all on table public.wa_messages from anon, authenticated, public;
grant all on table public.wa_threads to service_role;
grant all on table public.wa_messages to service_role;

-- Run once in Supabase SQL editor.
create table if not exists public.dubai_visa_requests (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null,
  email text not null,
  phone text not null,
  nationality text not null,
  travellers int not null check (travellers between 1 and 20),
  arrive date not null,
  depart date not null,
  visa_type text not null default 'not_sure',
  notes text,
  status text not null default 'new'
);
-- RLS on, no policies: only the service-role key (used by /api/visa-request) can read/write.
alter table public.dubai_visa_requests enable row level security;

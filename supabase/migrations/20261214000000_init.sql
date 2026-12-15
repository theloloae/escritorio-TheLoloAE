create extension if not exists "pgcrypto";
create table if not exists employees (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  role text not null,
  personality text not null,
  is_proactive boolean not null default false,
  waits_for_leftovers boolean not null default false,
  can_request_leave boolean not null default true,
  is_online boolean not null default true,
  daily_quota_pct numeric(5,2) not null,
  used_quota_pct numeric(6,2) not null default 0,
  extra_hours_minutes int not null default 0,
  created_at timestamptz not null default now()
);

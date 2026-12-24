-- Stores the admin pay cycle. Does not change task prices, rates, or hours.

create table if not exists public.payroll_settings (
  id text primary key default 'default' check (id = 'default'),
  cycle text not null check (cycle in ('monthly', 'semi-monthly')),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete restrict
);

alter table public.payroll_settings enable row level security;

revoke all on table public.payroll_settings from public, anon, authenticated;
grant all on table public.payroll_settings to service_role;

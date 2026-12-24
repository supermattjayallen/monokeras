-- Lets the admin add and remove pay cycles. Does not change task prices, rates, or hours.

create table if not exists public.payroll_cycles (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('monthly', 'semi-monthly')),
  pay_date date not null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete restrict
);

alter table public.payroll_cycles enable row level security;

revoke all on table public.payroll_cycles from public, anon, authenticated;
grant all on table public.payroll_cycles to service_role;

insert into public.payroll_cycles (kind, pay_date)
select
  cycle,
  case
    when cycle = 'monthly' then (
      date_trunc('month', (now() at time zone 'America/Chicago')) + interval '1 month - 1 day'
    )::date
    when extract(day from (now() at time zone 'America/Chicago')) <= 15 then (
      date_trunc('month', (now() at time zone 'America/Chicago')) + interval '14 days'
    )::date
    else (
      date_trunc('month', (now() at time zone 'America/Chicago')) + interval '1 month - 1 day'
    )::date
  end
from public.payroll_settings
where id = 'default'
  and not exists (select 1 from public.payroll_cycles);

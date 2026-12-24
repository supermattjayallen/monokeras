-- Stores an admin-chosen payment date. Does not change task prices, rates, or hours.

create table if not exists public.payroll_payment_dates (
  payment_key text primary key,
  pay_date date not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete restrict
);

alter table public.payroll_payment_dates enable row level security;

revoke all on table public.payroll_payment_dates from public, anon, authenticated;
grant all on table public.payroll_payment_dates to service_role;

-- Stores admin payment details. Does not change task prices, rates, or hours.

create table if not exists public.payroll_details (
  id uuid primary key default gen_random_uuid(),
  purpose text not null check (char_length(btrim(purpose)) > 0 and char_length(purpose) <= 200),
  amount numeric(12, 2) not null check (amount > 0),
  pay_date date not null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete restrict
);

alter table public.payroll_details enable row level security;

revoke all on table public.payroll_details from public, anon, authenticated;
grant all on table public.payroll_details to service_role;

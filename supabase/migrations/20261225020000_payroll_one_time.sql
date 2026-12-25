-- Allows a one-time pay cycle. Does not change task prices, rates, or hours.

alter table public.payroll_cycles drop constraint if exists payroll_cycles_kind_check;

alter table public.payroll_cycles
  add constraint payroll_cycles_kind_check
  check (kind in ('monthly', 'semi-monthly', 'one-time'));

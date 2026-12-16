-- Existing tasks stay fixed price. This does not set price or hours.

alter table public.tasks
  add column if not exists billing text;

update public.tasks
  set billing = 'fixed'
  where billing is null;

alter table public.tasks
  alter column billing set default 'fixed';

alter table public.tasks
  alter column billing set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tasks_billing_check'
      and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint tasks_billing_check
      check (billing in ('fixed', 'timesheet'));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tasks_timesheet_price_check'
      and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint tasks_timesheet_price_check
      check (billing = 'fixed' or price is null);
  end if;
end $$;

create table if not exists public.task_hours (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  employee_id uuid not null references auth.users (id) on delete restrict,
  hours numeric(6, 2) not null check (hours > 0 and hours <= 100),
  created_at timestamptz not null default now()
);

create index if not exists task_hours_task_created_idx
  on public.task_hours (task_id, created_at desc);

alter table public.task_hours enable row level security;

revoke all on table public.task_hours from public, anon, authenticated;
grant all on table public.task_hours to service_role;

create or replace function public.task_hours_require_timesheet()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.tasks
    where id = new.task_id
      and billing = 'timesheet'
  ) then
    raise exception 'hours require a timesheet task';
  end if;
  return new;
end;
$$;

revoke all on function public.task_hours_require_timesheet() from public, anon, authenticated;

drop trigger if exists task_hours_require_timesheet on public.task_hours;
create trigger task_hours_require_timesheet
  before insert or update on public.task_hours
  for each row
  execute function public.task_hours_require_timesheet();

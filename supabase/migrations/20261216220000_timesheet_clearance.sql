-- Records who cleared payment and when. Does not add hours or tasks.

create table if not exists public.timesheet_clearances (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  cleared_by uuid not null references auth.users (id) on delete restrict,
  cleared_at timestamptz not null default now()
);

create index if not exists timesheet_clearances_task_cleared_idx
  on public.timesheet_clearances (task_id, cleared_at desc);

alter table public.timesheet_clearances enable row level security;

revoke all on table public.timesheet_clearances from public, anon, authenticated;
grant all on table public.timesheet_clearances to service_role;

create or replace function public.timesheet_clearance_require_timesheet()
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
    raise exception 'payment clearance is only for a timesheet task';
  end if;
  return new;
end;
$$;

revoke all on function public.timesheet_clearance_require_timesheet() from public, anon, authenticated;

drop trigger if exists timesheet_clearance_require_timesheet on public.timesheet_clearances;
create trigger timesheet_clearance_require_timesheet
  before insert or update on public.timesheet_clearances
  for each row
  execute function public.timesheet_clearance_require_timesheet();

create or replace function public.clear_task_timesheet(target_task uuid, admin_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.tasks
    where id = target_task
      and billing = 'timesheet'
  ) then
    raise exception 'that task has no timesheet';
  end if;

  insert into public.timesheet_clearances (task_id, cleared_by)
  values (target_task, admin_id);

  delete from public.task_hours
  where task_id = target_task;
end;
$$;

revoke all on function public.clear_task_timesheet(uuid, uuid) from public, anon, authenticated;
grant execute on function public.clear_task_timesheet(uuid, uuid) to service_role;

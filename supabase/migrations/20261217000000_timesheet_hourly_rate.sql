-- Hourly rate for timesheet tasks. Existing rows stay null. This does not set a rate.

alter table public.tasks
  add column if not exists hourly_rate numeric(12, 2);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tasks_hourly_rate_check'
      and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint tasks_hourly_rate_check
      check (
        hourly_rate is null
        or (billing = 'timesheet' and hourly_rate >= 0)
      );
  end if;
end $$;

-- Marks a fixed-price task paid. Does not set prices, hours, or clearances.

alter table public.tasks
  add column if not exists paid_at timestamptz,
  add column if not exists paid_by uuid references auth.users (id) on delete restrict;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tasks_paid_check'
      and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint tasks_paid_check
      check (
        (paid_at is null and paid_by is null)
        or (billing = 'fixed' and paid_at is not null and paid_by is not null)
      );
  end if;
end $$;

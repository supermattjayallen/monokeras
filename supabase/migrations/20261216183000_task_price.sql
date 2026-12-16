-- Price is null until an admin sets it. Do not backfill existing rows.

alter table public.tasks
  add column if not exists price numeric(12, 2);

alter table public.tasks
  alter column assignee_id drop not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tasks_price_check'
      and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint tasks_price_check
      check (price is null or price >= 0);
  end if;
end $$;

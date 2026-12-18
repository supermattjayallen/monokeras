-- Let a signed-in employee hear task changes. Writes stay server-only.

grant select on table public.tasks to authenticated;

create or replace function public.can_read_work_tasks()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.staff_profiles
    where user_id = auth.uid()
      and (is_admin or role in ('employee', 'both'))
  );
$$;

revoke all on function public.can_read_work_tasks() from public, anon;
grant execute on function public.can_read_work_tasks() to authenticated;

drop policy if exists tasks_select_staff on public.tasks;
create policy tasks_select_staff
  on public.tasks
  for select
  to authenticated
  using (public.can_read_work_tasks());

alter table public.tasks replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'tasks'
  ) then
    alter publication supabase_realtime add table public.tasks;
  end if;
end $$;

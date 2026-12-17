-- Several employees can hold the same task. Existing assignee_id values are copied and left in place.

create table if not exists public.task_assignees (
  task_id uuid not null references public.tasks (id) on delete cascade,
  employee_id uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (task_id, employee_id)
);

create index if not exists task_assignees_employee_idx
  on public.task_assignees (employee_id, created_at desc);

alter table public.task_assignees enable row level security;

revoke all on table public.task_assignees from public, anon, authenticated;
grant all on table public.task_assignees to service_role;

insert into public.task_assignees (task_id, employee_id)
select id, assignee_id
from public.tasks
where assignee_id is not null
on conflict (task_id, employee_id) do nothing;

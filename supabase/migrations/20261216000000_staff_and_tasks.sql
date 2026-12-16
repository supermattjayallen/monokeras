-- Server-only staff roles and employee tasks.
-- is_admin is the admin list. It stays false unless exactly one auth user exists.

create table if not exists public.staff_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'hiring' check (role in ('hiring', 'employee', 'both')),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  details text not null default '' check (char_length(details) <= 8000),
  assignee_id uuid not null references auth.users (id) on delete restrict,
  created_by uuid not null references auth.users (id) on delete restrict,
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now()
);

create index if not exists tasks_assignee_created_idx
  on public.tasks (assignee_id, created_at desc);

create index if not exists tasks_created_at_idx
  on public.tasks (created_at desc);

alter table public.staff_profiles enable row level security;
alter table public.tasks enable row level security;

revoke all on table public.staff_profiles from public, anon, authenticated;
revoke all on table public.tasks from public, anon, authenticated;
grant all on table public.staff_profiles to service_role;
grant all on table public.tasks to service_role;

create or replace function public.ensure_staff_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.staff_profiles (user_id, role, is_admin)
  values (new.id, 'hiring', false)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke all on function public.ensure_staff_profile() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.ensure_staff_profile();

do $$
declare
  user_count integer;
  only_id uuid;
begin
  lock table auth.users in share row exclusive mode;

  insert into public.staff_profiles (user_id, role, is_admin)
  select id, 'hiring', false
  from auth.users
  on conflict (user_id) do nothing;

  select count(*)::integer into user_count from auth.users;
  if user_count <> 1 then
    return;
  end if;

  select id into only_id from auth.users limit 1;
  update public.staff_profiles
  set role = 'both',
      is_admin = true
  where user_id = only_id;
end $$;

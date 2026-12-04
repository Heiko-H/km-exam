alter table public.profiles
  add column blocked boolean not null default false;

revoke update on public.profiles from anon, authenticated;
revoke update (blocked) on public.profiles from anon, authenticated;
grant update (name, shortcode, country, details, modification_date) on public.profiles to authenticated;

create or replace function public.is_blocked_user(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.blocked from public.profiles as p where p.id = p_user_id), false)
$$;

revoke all on function public.is_blocked_user(uuid) from public, anon;
grant execute on function public.is_blocked_user(uuid) to authenticated, service_role;

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
for update to authenticated using (
  not (select public.is_blocked_user((select auth.uid())))
  and (id = (select auth.uid()) or (select public.has_permission('edit_users')))
  and (not public.is_admin_user(id) or (select public.is_admin()))
) with check (
  not (select public.is_blocked_user((select auth.uid())))
  and (id = (select auth.uid()) or (select public.has_permission('edit_users')))
  and (not public.is_admin_user(id) or (select public.is_admin()))
);

create or replace function public.effective_permissions(p_user_id uuid default auth.uid())
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  with active_user as (
    select p.id
    from public.profiles as p
    where p.id = p_user_id and not p.blocked
  ), granted as (
    select up.permission
    from public.user_permissions as up
    join active_user as au on au.id = up.user_id
    union
    select rp.permission
    from public.user_roles as ur
    join active_user as au on au.id = ur.user_id
    join public.role_permissions as rp on rp.role_id = ur.role_id
  ), expanded as (
    select p.code
    from public.permissions as p
    where exists (select 1 from granted as g where g.permission = 'is_admin')
    union
    select g.permission from granted as g
    union
    select 'read_' || substr(g.permission, 7) from granted as g where g.permission like 'write\_%'
    union
    select 'participate_exams' from granted as g where g.permission = 'create_exams'
  )
  select coalesce(array_agg(p.code order by p.sort, p.code), '{}'::text[])
  from expanded as e
  join public.permissions as p on p.code = e.code
$$;
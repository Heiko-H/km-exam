-- examiners → profiles (official Supabase pattern) plus fine-grained permissions and roles.
-- Effective permissions = direct permissions ∪ role permissions, then implications:
--   is_admin → everything, write_* → read_*, create_exams → participate_exams.

-- 1. Remove objects that depend on the old examiners columns.
drop trigger if exists protect_examiner_admin_flag on public.examiners;
drop function if exists public.protect_examiner_admin_flag();
drop trigger if exists on_auth_user_create_examiner on auth.users;
drop function if exists public.create_examiner_for_auth_user();
drop function if exists public.unique_examiner_shortcode(text);
drop policy if exists examiners_read on public.examiners;
drop policy if exists examiners_update_self on public.examiners;

-- 2. Permission catalog (texts come from the app's i18n).
create table public.permissions (
  code text primary key,
  sort integer not null default 0
);

insert into public.permissions (code, sort) values
  ('is_admin', 0),
  ('read_techniques', 10),
  ('write_techniques', 11),
  ('participate_exams', 20),
  ('create_exams', 21),
  ('read_news', 30),
  ('write_news', 31),
  ('read_events', 40),
  ('write_events', 41),
  ('edit_users', 50)
on conflict (code) do update set sort = excluded.sort;

-- 3. Rename examiners to profiles; the id is the Supabase Auth user id.
alter table public.examiners rename to profiles;
alter index if exists public.examiners_email_lower_unique rename to profiles_email_lower_unique;
alter index if exists public.examiners_shortcode_lower_unique rename to profiles_shortcode_lower_unique;

delete from public.profiles as p
where p.user_id is null
   or not exists (select 1 from auth.users as u where u.id = p.id);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  is_default boolean not null default false,
  modification_date timestamptz not null default now()
);

create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission text not null references public.permissions(code) on delete cascade,
  primary key (role_id, permission)
);

create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete cascade,
  primary key (user_id, role_id)
);

create table public.user_permissions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  permission text not null references public.permissions(code) on delete cascade,
  primary key (user_id, permission)
);

create index role_permissions_permission_idx on public.role_permissions (permission);
create index user_roles_role_idx on public.user_roles (role_id);
create index user_permissions_permission_idx on public.user_permissions (permission);

-- Keep the existing admin flag as a direct permission.
insert into public.user_permissions (user_id, permission)
select p.id, 'is_admin' from public.profiles as p where p.is_admin
on conflict do nothing;

alter table public.profiles drop column user_id;
alter table public.profiles drop column is_admin;
alter table public.profiles
  add constraint profiles_id_fkey foreign key (id) references auth.users(id) on delete cascade;

-- 4. Deleting a user keeps containers and evaluations (historical ids), but removes assignments.
alter table public.exam_events drop constraint if exists exam_events_created_by_fkey;
alter table public.evaluations drop constraint if exists evaluations_examiner_id_fkey;
alter table public.exam_event_examiners drop constraint if exists exam_event_examiners_examiner_id_fkey;
alter table public.exam_event_examiners
  add constraint exam_event_examiners_examiner_id_fkey
  foreign key (examiner_id) references public.profiles(id) on delete cascade;
alter table public.candidate_examiners drop constraint if exists candidate_examiners_examiner_id_fkey;
alter table public.candidate_examiners
  add constraint candidate_examiners_examiner_id_fkey
  foreign key (examiner_id) references public.profiles(id) on delete cascade;

-- 5. Permission functions.
create or replace function public.effective_permissions(p_user_id uuid default auth.uid())
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  with granted as (
    select up.permission
    from public.user_permissions as up
    where up.user_id = p_user_id
    union
    select rp.permission
    from public.user_roles as ur
    join public.role_permissions as rp on rp.role_id = ur.role_id
    where ur.user_id = p_user_id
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

create or replace function public.has_permission(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_code = any(public.effective_permissions((select auth.uid())))
$$;

create or replace function public.is_admin_user(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_permissions as up
    where up.user_id = p_user_id and up.permission = 'is_admin'
  )
$$;

create or replace function public.current_examiner_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.profiles as p where p.id = (select auth.uid())
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin_user((select auth.uid()))
$$;

-- Edit access: participate_exams and creator or assigned examiner.
create or replace function public.can_access_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_permission('participate_exams') and (
    exists (
      select 1 from public.exam_events as e
      where e.id = p_event_id and e.created_by = (select auth.uid())
    ) or exists (
      select 1 from public.exam_event_examiners as ee
      where ee.event_id = p_event_id and ee.examiner_id = (select auth.uid())
    )
  )
$$;

-- Read access: create_exams sees all containers, everyone else only editable ones.
create or replace function public.can_read_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_permission('create_exams') or public.can_access_event(p_event_id)
$$;

-- 6. Profiles are created from Supabase Auth users.
create or replace function public.unique_profile_shortcode(p_name text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_base text;
  v_candidate text;
  v_counter integer := 1;
begin
  v_base := upper(left(regexp_replace(coalesce(p_name, ''), '[^[:alpha:]]', '', 'g'), 2));
  v_base := rpad(v_base, 2, 'X');
  v_candidate := v_base;
  while exists (select 1 from public.profiles as p where lower(p.shortcode) = lower(v_candidate)) loop
    v_counter := v_counter + 1;
    v_candidate := v_base || v_counter::text;
  end loop;
  return v_candidate;
end;
$$;

create or replace function public.create_profile_for_user(p_id uuid, p_email text, p_meta jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(trim(p_meta ->> 'name'), ''),
    nullif(trim(p_meta ->> 'full_name'), ''),
    split_part(p_email, '@', 1)
  );
  insert into public.profiles (id, name, email, shortcode, country, details, modification_date)
  values (
    p_id, v_name, p_email, public.unique_profile_shortcode(v_name),
    coalesce(nullif(upper(trim(p_meta ->> 'country')), ''), 'DE'), '', now()
  )
  on conflict do nothing;

  if found then
    insert into public.user_roles (user_id, role_id)
    select p_id, r.id from public.roles as r where r.is_default
    on conflict do nothing;
  end if;
end;
$$;

create or replace function public.sync_profile_from_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null then
    return new;
  end if;

  if tg_op = 'UPDATE' and exists (select 1 from public.profiles as p where p.id = new.id) then
    update public.profiles
    set email = new.email,
        modification_date = now()
    where id = new.id
      and email is distinct from new.email;
    return new;
  end if;

  perform public.create_profile_for_user(new.id, new.email, new.raw_user_meta_data);
  return new;
end;
$$;

create trigger on_auth_user_sync_profile
after insert or update of email on auth.users
for each row execute function public.sync_profile_from_auth_user();

-- 7. Protection triggers (also apply to the secret key / Edge Function).
create or replace function public.protect_last_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.permission = 'is_admin'
    and (tg_op = 'DELETE' or new.permission is distinct from old.permission or new.user_id is distinct from old.user_id)
    and not exists (
      select 1 from public.user_permissions as up
      where up.permission = 'is_admin' and up.user_id <> old.user_id
    ) then
    raise exception 'The last administrator cannot lose is_admin or be deleted';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger protect_last_admin
before update or delete on public.user_permissions
for each row execute function public.protect_last_admin();

create or replace function public.forbid_admin_role_permission()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.permission = 'is_admin' then
    raise exception 'is_admin can only be granted directly, not through a role';
  end if;
  return new;
end;
$$;

create trigger forbid_admin_role_permission
before insert or update on public.role_permissions
for each row execute function public.forbid_admin_role_permission();

-- 8. Default role "Leser" and backfill for existing users.
insert into public.roles (id, name, description, is_default, modification_date)
values ('a0000000-0000-4000-8000-000000000001', 'Leser', 'Alle Leserechte', true, now())
on conflict do nothing;

insert into public.role_permissions (role_id, permission)
select 'a0000000-0000-4000-8000-000000000001', p.code
from public.permissions as p
where p.code like 'read\_%'
  and not exists (
    select 1 from public.role_permissions as rp
    where rp.role_id = 'a0000000-0000-4000-8000-000000000001'
  );

do $$
declare
  v_user record;
begin
  for v_user in
    select u.id, u.email, u.raw_user_meta_data
    from auth.users as u
    where u.email is not null
      and not exists (select 1 from public.profiles as p where p.id = u.id)
    order by u.created_at
  loop
    perform public.create_profile_for_user(v_user.id, v_user.email, v_user.raw_user_meta_data);
  end loop;
end;
$$;

insert into public.user_roles (user_id, role_id)
select p.id, r.id
from public.profiles as p
cross join public.roles as r
where r.is_default
  and not exists (select 1 from public.user_roles as ur where ur.user_id = p.id)
on conflict do nothing;

-- 9. Function privileges.
revoke all on function public.effective_permissions(uuid) from public, anon;
revoke all on function public.has_permission(text) from public, anon;
revoke all on function public.is_admin_user(uuid) from public, anon;
revoke all on function public.can_read_event(uuid) from public, anon;
revoke all on function public.unique_profile_shortcode(text) from public, anon, authenticated;
revoke all on function public.create_profile_for_user(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.sync_profile_from_auth_user() from public, anon, authenticated;
revoke all on function public.protect_last_admin() from public, anon, authenticated;
grant execute on function public.effective_permissions(uuid) to authenticated;
grant execute on function public.has_permission(text) to authenticated;
grant execute on function public.is_admin_user(uuid) to authenticated;
grant execute on function public.can_read_event(uuid) to authenticated;
grant execute on function public.effective_permissions(uuid) to service_role;
grant execute on function public.is_admin_user(uuid) to service_role;

-- 10. Row level security.
alter table public.permissions enable row level security;
alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_roles enable row level security;
alter table public.user_permissions enable row level security;

create policy permissions_read on public.permissions
for select to authenticated using (true);

create policy profiles_read on public.profiles
for select to authenticated using (true);
create policy profiles_update on public.profiles
for update to authenticated using (
  (id = (select auth.uid()) or (select public.has_permission('edit_users')))
  and (not public.is_admin_user(id) or (select public.is_admin()))
) with check (
  (id = (select auth.uid()) or (select public.has_permission('edit_users')))
  and (not public.is_admin_user(id) or (select public.is_admin()))
);

-- The e-mail address is owned by Supabase Auth and synchronized by trigger.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (name, shortcode, country, details, modification_date) on public.profiles to authenticated;

create policy roles_read on public.roles
for select to authenticated using (true);
create policy roles_write on public.roles
for all to authenticated using ((select public.has_permission('edit_users')))
with check ((select public.has_permission('edit_users')));

create policy role_permissions_read on public.role_permissions
for select to authenticated using (true);
create policy role_permissions_write on public.role_permissions
for all to authenticated using ((select public.has_permission('edit_users')))
with check ((select public.has_permission('edit_users')) and permission <> 'is_admin');

create policy user_roles_read on public.user_roles
for select to authenticated using (true);
create policy user_roles_insert on public.user_roles
for insert to authenticated with check (
  (select public.has_permission('edit_users'))
  and (not public.is_admin_user(user_id) or (select public.is_admin()))
);
create policy user_roles_delete on public.user_roles
for delete to authenticated using (
  (select public.has_permission('edit_users'))
  and (not public.is_admin_user(user_id) or (select public.is_admin()))
);

create policy user_permissions_read on public.user_permissions
for select to authenticated using (true);
create policy user_permissions_insert on public.user_permissions
for insert to authenticated with check (
  (select public.has_permission('edit_users'))
  and (permission <> 'is_admin' or (select public.is_admin()))
  and (not public.is_admin_user(user_id) or (select public.is_admin()))
);
create policy user_permissions_delete on public.user_permissions
for delete to authenticated using (
  (select public.has_permission('edit_users'))
  and (permission <> 'is_admin' or (select public.is_admin()))
  and (not public.is_admin_user(user_id) or (select public.is_admin()))
);
revoke update on public.user_permissions, public.user_roles from anon, authenticated;

-- Techniques and tags: read_techniques / write_techniques.
drop policy if exists techniques_read on public.techniques;
drop policy if exists techniques_admin_write on public.techniques;
drop policy if exists technique_translations_read on public.technique_translations;
drop policy if exists technique_translations_admin_write on public.technique_translations;
drop policy if exists tags_read on public.tags;
drop policy if exists tags_admin_write on public.tags;
drop policy if exists tag_translations_read on public.tag_translations;
drop policy if exists tag_translations_admin_write on public.tag_translations;
drop policy if exists technique_tags_read on public.technique_tags;
drop policy if exists technique_tags_admin_write on public.technique_tags;

create policy techniques_read on public.techniques
for select to authenticated using ((select public.has_permission('read_techniques')));
create policy techniques_write on public.techniques
for all to authenticated using ((select public.has_permission('write_techniques')))
with check ((select public.has_permission('write_techniques')));

create policy technique_translations_read on public.technique_translations
for select to authenticated using ((select public.has_permission('read_techniques')));
create policy technique_translations_write on public.technique_translations
for all to authenticated using ((select public.has_permission('write_techniques')))
with check ((select public.has_permission('write_techniques')));

create policy tags_read on public.tags
for select to authenticated using ((select public.has_permission('read_techniques')));
create policy tags_write on public.tags
for all to authenticated using ((select public.has_permission('write_techniques')))
with check ((select public.has_permission('write_techniques')));

create policy tag_translations_read on public.tag_translations
for select to authenticated using ((select public.has_permission('read_techniques')));
create policy tag_translations_write on public.tag_translations
for all to authenticated using ((select public.has_permission('write_techniques')))
with check ((select public.has_permission('write_techniques')));

create policy technique_tags_read on public.technique_tags
for select to authenticated using ((select public.has_permission('read_techniques')));
create policy technique_tags_write on public.technique_tags
for all to authenticated using ((select public.has_permission('write_techniques')))
with check ((select public.has_permission('write_techniques')));

-- Exam containers.
drop policy if exists events_read on public.exam_events;
drop policy if exists events_insert on public.exam_events;
drop policy if exists events_update on public.exam_events;
drop policy if exists events_delete on public.exam_events;

create policy events_read on public.exam_events
for select to authenticated using ((select public.can_read_event(id)));
create policy events_insert on public.exam_events
for insert to authenticated with check (
  created_by = (select auth.uid()) and (select public.has_permission('create_exams'))
);
create policy events_update on public.exam_events
for update to authenticated using ((select public.can_access_event(id)))
with check ((select public.can_access_event(id)));
-- Only the creator deletes; containers of deleted users may be removed by create_exams.
create policy events_delete on public.exam_events
for delete to authenticated using (
  created_by = (select auth.uid())
  or (
    (select public.has_permission('create_exams'))
    and not exists (select 1 from public.profiles as p where p.id = created_by)
  )
);

drop policy if exists event_examiners_access on public.exam_event_examiners;
drop policy if exists exams_access on public.exams;
drop policy if exists exam_techniques_access on public.exam_techniques;
drop policy if exists candidates_access on public.candidates;
drop policy if exists candidate_levels_access on public.candidate_levels;
drop policy if exists candidate_examiners_access on public.candidate_examiners;

create policy event_examiners_read on public.exam_event_examiners
for select to authenticated using ((select public.can_read_event(event_id)));
create policy event_examiners_write on public.exam_event_examiners
for all to authenticated using ((select public.can_access_event(event_id)))
with check ((select public.can_access_event(event_id)));

create policy exams_read on public.exams
for select to authenticated using ((select public.can_read_event(event_id)));
create policy exams_write on public.exams
for all to authenticated using ((select public.can_access_event(event_id)))
with check ((select public.can_access_event(event_id)));

create policy exam_techniques_read on public.exam_techniques
for select to authenticated using ((select public.can_read_event(event_id)));
create policy exam_techniques_write on public.exam_techniques
for all to authenticated using ((select public.can_access_event(event_id)))
with check ((select public.can_access_event(event_id)));

create policy candidates_read on public.candidates
for select to authenticated using ((select public.can_read_event(event_id)));
create policy candidates_write on public.candidates
for all to authenticated using ((select public.can_access_event(event_id)))
with check ((select public.can_access_event(event_id)));

create policy candidate_levels_read on public.candidate_levels
for select to authenticated using ((select public.can_read_event(event_id)));
create policy candidate_levels_write on public.candidate_levels
for all to authenticated using ((select public.can_access_event(event_id)))
with check ((select public.can_access_event(event_id)));

create policy candidate_examiners_read on public.candidate_examiners
for select to authenticated using ((select public.can_read_event(event_id)));
create policy candidate_examiners_write on public.candidate_examiners
for all to authenticated using ((select public.can_access_event(event_id)))
with check ((select public.can_access_event(event_id)));

-- Evaluations: everyone who can read the container reads them, each examiner writes only their own.
drop policy if exists evaluations_read on public.evaluations;
drop policy if exists task_evaluations_read on public.task_evaluations;
create policy evaluations_read on public.evaluations
for select to authenticated using ((select public.can_read_event(event_id)));
create policy task_evaluations_read on public.task_evaluations
for select to authenticated using ((select public.can_read_event(event_id)));

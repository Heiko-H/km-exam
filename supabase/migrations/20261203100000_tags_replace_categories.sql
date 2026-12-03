-- Replace technique categories and hard-coded levels with editable tags.

insert into public.permissions (code, sort) values ('write_tags', 12)
on conflict (code) do update set sort = excluded.sort;

insert into public.user_permissions (user_id, permission)
select user_id, 'write_tags' from public.user_permissions where permission = 'write_categories'
on conflict do nothing;
insert into public.role_permissions (role_id, permission)
select role_id, 'write_tags' from public.role_permissions where permission = 'write_categories'
on conflict do nothing;
delete from public.user_permissions where permission = 'write_categories';
delete from public.role_permissions where permission = 'write_categories';
delete from public.permissions where code = 'write_categories';

alter table public.tags
  add column is_exam_level boolean not null default false,
  add column is_general_task boolean not null default false;

create temporary table category_tag_map (
  category_id text primary key,
  tag_id uuid
) on commit drop;

insert into category_tag_map (category_id, tag_id)
select id,
  case id
    when 'level-1' then 'b0000000-0000-4000-8000-000000000001'::uuid
    when 'level-2' then 'b0000000-0000-4000-8000-000000000002'::uuid
    when 'level-3' then 'b0000000-0000-4000-8000-000000000003'::uuid
    when 'level-4' then 'b0000000-0000-4000-8000-000000000004'::uuid
    when 'level-5' then 'b0000000-0000-4000-8000-000000000005'::uuid
    when 'general' then 'b0000000-0000-4000-8000-000000000006'::uuid
    when 'other' then null
    else gen_random_uuid()
  end
from public.categories;

insert into public.tags (
  id, title, modification_date, de_updated_at, de_needs_update, is_exam_level, is_general_task
)
select mapping.tag_id, category.title, category.modification_date, category.de_updated_at,
  category.de_needs_update, category.exam_level is not null, category.is_general
from category_tag_map as mapping
join public.categories as category on category.id = mapping.category_id
where mapping.tag_id is not null
on conflict (id) do update set
  title = excluded.title,
  modification_date = excluded.modification_date,
  de_updated_at = excluded.de_updated_at,
  de_needs_update = excluded.de_needs_update,
  is_exam_level = excluded.is_exam_level,
  is_general_task = excluded.is_general_task;

insert into public.tags (id, title, modification_date, de_updated_at, is_exam_level, is_general_task) values
  ('b0000000-0000-4000-8000-000000000001', 'Stufe 1', now(), now(), true, false),
  ('b0000000-0000-4000-8000-000000000002', 'Stufe 2', now(), now(), true, false),
  ('b0000000-0000-4000-8000-000000000003', 'Stufe 3', now(), now(), true, false),
  ('b0000000-0000-4000-8000-000000000004', 'Stufe 4', now(), now(), true, false),
  ('b0000000-0000-4000-8000-000000000005', 'Stufe 5', now(), now(), true, false),
  ('b0000000-0000-4000-8000-000000000006', 'Allgemeine Aufgabe', now(), now(), false, true)
on conflict (id) do update set
  is_exam_level = excluded.is_exam_level,
  is_general_task = excluded.is_general_task;

insert into public.tag_translations (tag_id, language, title, updated_at, needs_update)
select mapping.tag_id, translation.language, translation.title, translation.updated_at, translation.needs_update
from category_tag_map as mapping
join public.category_translations as translation on translation.category_id = mapping.category_id
where mapping.tag_id is not null
on conflict (tag_id, language) do update set
  title = excluded.title,
  updated_at = excluded.updated_at,
  needs_update = excluded.needs_update;

insert into public.technique_tags (technique_id, tag_id)
select technique.id, mapping.tag_id
from public.techniques as technique
join category_tag_map as mapping on mapping.category_id = technique.category
where mapping.tag_id is not null
on conflict do nothing;

alter table public.techniques drop constraint if exists techniques_category_fkey;
alter table public.techniques drop column category;

alter table public.exams drop constraint if exists exams_level_check;
alter table public.exams alter column level type uuid using case level
  when 1 then 'b0000000-0000-4000-8000-000000000001'::uuid
  when 2 then 'b0000000-0000-4000-8000-000000000002'::uuid
  when 3 then 'b0000000-0000-4000-8000-000000000003'::uuid
  when 4 then 'b0000000-0000-4000-8000-000000000004'::uuid
  when 5 then 'b0000000-0000-4000-8000-000000000005'::uuid
end;
alter table public.exams add constraint exams_level_tag_fkey foreign key (level)
  references public.tags(id) on update cascade on delete restrict;

alter table public.candidate_levels drop constraint if exists candidate_levels_level_check;
alter table public.candidate_levels alter column level type uuid using case level
  when 1 then 'b0000000-0000-4000-8000-000000000001'::uuid
  when 2 then 'b0000000-0000-4000-8000-000000000002'::uuid
  when 3 then 'b0000000-0000-4000-8000-000000000003'::uuid
  when 4 then 'b0000000-0000-4000-8000-000000000004'::uuid
  when 5 then 'b0000000-0000-4000-8000-000000000005'::uuid
end;
alter table public.candidate_levels add constraint candidate_levels_level_tag_fkey foreign key (level)
  references public.tags(id) on update cascade on delete restrict;

update public.exams as exam
set random_config = (
  select coalesce(jsonb_object_agg(case config.key
    when '1' then 'b0000000-0000-4000-8000-000000000001'
    when '2' then 'b0000000-0000-4000-8000-000000000002'
    when '3' then 'b0000000-0000-4000-8000-000000000003'
    when '4' then 'b0000000-0000-4000-8000-000000000004'
    when '5' then 'b0000000-0000-4000-8000-000000000005'
    else config.key end, config.value), '{}'::jsonb)
  from jsonb_each(exam.random_config) as config(key, value)
)
where exam.random_config is not null;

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
    union
    select 'read_techniques' from granted as g where g.permission = 'write_tags'
  )
  select coalesce(array_agg(p.code order by p.sort, p.code), '{}'::text[])
  from expanded as e
  join public.permissions as p on p.code = e.code
$$;
revoke all on function public.effective_permissions(uuid) from public, anon;
grant execute on function public.effective_permissions(uuid) to authenticated, service_role;

drop policy if exists tags_write on public.tags;
create policy tags_write on public.tags
for all to authenticated using ((select public.has_permission('write_tags')))
with check ((select public.has_permission('write_tags')));
drop policy if exists tag_translations_write on public.tag_translations;
create policy tag_translations_write on public.tag_translations
for all to authenticated using ((select public.has_permission('write_tags')))
with check ((select public.has_permission('write_tags')));

drop table public.category_translations;
drop table public.categories;

create or replace function public.save_exam_event(payload jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_modification_date timestamptz;
  v_exam_ids uuid[];
  v_exam_id uuid;
  v_candidate_id uuid;
  v_examiner_ids uuid[];
  v_exam jsonb;
  v_candidate jsonb;
  v_saved_modification_date timestamptz;
begin
  if jsonb_typeof(payload) is distinct from 'object'
    or jsonb_typeof(payload -> 'examinerIds') is distinct from 'array'
    or jsonb_typeof(payload -> 'exams') is distinct from 'array'
    or jsonb_typeof(payload -> 'candidates') is distinct from 'array' then
    raise exception 'Invalid exam event payload';
  end if;

  v_event_id := (payload ->> 'id')::uuid;
  v_modification_date := (payload ->> 'modification_date')::timestamptz;
  if v_modification_date is null then
    raise exception 'Exam event modification_date is required';
  end if;

  insert into public.exam_events (
    id, location, exam_date, start_time, archived, details, created_by, modification_date
  ) values (
    v_event_id, payload ->> 'location', (payload ->> 'date')::date, (payload ->> 'startTime')::time,
    coalesce((payload ->> 'archived')::boolean, false), payload ->> 'details',
    (payload ->> 'createdBy')::uuid, v_modification_date
  )
  on conflict (id) do update set
    location = excluded.location, exam_date = excluded.exam_date, start_time = excluded.start_time,
    archived = excluded.archived, details = excluded.details, modification_date = excluded.modification_date
  where excluded.modification_date > public.exam_events.modification_date
  returning public.exam_events.modification_date into v_saved_modification_date;

  if not found then return; end if;

  v_examiner_ids := array(select value::uuid from jsonb_array_elements_text(payload -> 'examinerIds') as ids(value));
  delete from public.exam_event_examiners as ee
  where ee.event_id = v_event_id and not (ee.examiner_id = any(v_examiner_ids));
  insert into public.exam_event_examiners (event_id, examiner_id)
  select v_event_id, examiner_id from unnest(v_examiner_ids) as assigned(examiner_id) on conflict do nothing;

  v_exam_ids := array(select (item ->> 'id')::uuid from jsonb_array_elements(payload -> 'exams') as exams(item));
  delete from public.exams as e where e.event_id = v_event_id and not (e.id = any(v_exam_ids));
  for v_exam in select item from jsonb_array_elements(payload -> 'exams') as exams(item)
  loop
    v_exam_id := (v_exam ->> 'id')::uuid;
    insert into public.exams (id, event_id, name, level, kind, seed_number, random_config, modification_date)
    values (
      v_exam_id, v_event_id, v_exam ->> 'name', (v_exam ->> 'level')::uuid,
      coalesce(v_exam ->> 'kind', 'general'), nullif(v_exam ->> 'seedNumber', '')::integer,
      nullif(v_exam -> 'randomConfig', 'null'::jsonb),
      coalesce((v_exam ->> 'modification_date')::timestamptz, v_modification_date)
    )
    on conflict (id) do update set
      name = excluded.name, level = excluded.level, kind = excluded.kind,
      seed_number = excluded.seed_number, random_config = excluded.random_config,
      modification_date = excluded.modification_date
    where public.exams.event_id = v_event_id;

    delete from public.exam_techniques as et where et.exam_id = v_exam_id;
    insert into public.exam_techniques (event_id, exam_id, technique_id, order_index)
    select v_event_id, v_exam_id, (technique.value)::uuid, (technique.ordinality - 1)::integer
    from jsonb_array_elements_text(coalesce(v_exam -> 'techniqueIds', '[]'::jsonb))
      with ordinality as technique(value, ordinality);
  end loop;

  delete from public.candidates as c
  where c.event_id = v_event_id and not (c.id = any(array(
    select (item ->> 'id')::uuid from jsonb_array_elements(payload -> 'candidates') as candidates(item)
  )));
  for v_candidate in select item from jsonb_array_elements(payload -> 'candidates') as candidates(item)
  loop
    v_candidate_id := (v_candidate ->> 'id')::uuid;
    insert into public.candidates (id, event_id, name, email, cancelled, modification_date)
    values (
      v_candidate_id, v_event_id, v_candidate ->> 'name', nullif(v_candidate ->> 'email', ''),
      coalesce((v_candidate ->> 'cancelled')::boolean, false),
      coalesce((v_candidate ->> 'modification_date')::timestamptz, v_modification_date)
    )
    on conflict (id) do update set
      name = excluded.name, email = excluded.email, cancelled = excluded.cancelled,
      modification_date = excluded.modification_date
    where public.candidates.event_id = v_event_id;

    delete from public.candidate_levels as cl where cl.candidate_id = v_candidate_id;
    insert into public.candidate_levels (event_id, candidate_id, level)
    select v_event_id, v_candidate_id, (levels.value)::uuid
    from jsonb_array_elements_text(coalesce(v_candidate -> 'levels', '[]'::jsonb)) as levels(value)
    on conflict do nothing;

    v_examiner_ids := array(select value::uuid from jsonb_array_elements_text(coalesce(
      v_candidate -> 'examinerIds',
      case when v_candidate ? 'examinerId' and v_candidate ->> 'examinerId' is not null
        then jsonb_build_array(v_candidate ->> 'examinerId') else '[]'::jsonb end
    )) as assigned(value));
    delete from public.candidate_examiners as ce where ce.candidate_id = v_candidate_id;
    insert into public.candidate_examiners (event_id, candidate_id, examiner_id)
    select v_event_id, v_candidate_id, examiner_id from unnest(v_examiner_ids) as assigned(examiner_id)
    on conflict do nothing;
  end loop;
end;
$$;
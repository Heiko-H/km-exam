create or replace function public.current_examiner_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select e.id
  from public.examiners as e
  where e.user_id = (select auth.uid())
  limit 1
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select e.is_admin
    from public.examiners as e
    where e.id = (select public.current_examiner_id())
  ), false)
$$;

create or replace function public.can_access_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.exam_events as e
    where e.id = p_event_id
      and e.created_by = (select public.current_examiner_id())
  ) or exists (
    select 1
    from public.exam_event_examiners as ee
    where ee.event_id = p_event_id
      and ee.examiner_id = (select public.current_examiner_id())
  )
$$;

create or replace function public.link_examiner_to_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.email is distinct from new.email then
    update public.examiners
    set email = new.email,
        modification_date = now()
    where user_id = new.id;
  end if;

  update public.examiners
  set user_id = new.id,
      email = new.email,
      modification_date = now()
  where lower(email) = lower(new.email)
    and (user_id is null or user_id = new.id);

  return new;
end;
$$;

create trigger on_auth_user_link_examiner
after insert or update of email on auth.users
for each row execute function public.link_examiner_to_auth_user();

-- Runs as the caller (security invoker) so current_user reflects the real role:
-- the setup scripts (service_role) and migrations (postgres) may change the flag, examiners only if they are admins.
create or replace function public.protect_examiner_admin_flag()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.is_admin is distinct from old.is_admin
    and current_user not in ('service_role', 'postgres', 'supabase_admin')
    and not (select public.is_admin()) then
    raise exception 'Only an administrator can change examiner admin privileges';
  end if;
  return new;
end;
$$;

create trigger protect_examiner_admin_flag
before update of is_admin on public.examiners
for each row execute function public.protect_examiner_admin_flag();

create or replace function public.protect_exam_event_creator()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.created_by is distinct from old.created_by then
    raise exception 'An exam event creator cannot be changed';
  end if;
  return new;
end;
$$;

create trigger protect_exam_event_creator
before update of created_by on public.exam_events
for each row execute function public.protect_exam_event_creator();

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
    v_event_id,
    payload ->> 'location',
    (payload ->> 'date')::date,
    (payload ->> 'startTime')::time,
    coalesce((payload ->> 'archived')::boolean, false),
    payload ->> 'details',
    (payload ->> 'createdBy')::uuid,
    v_modification_date
  )
  on conflict (id) do update set
    location = excluded.location,
    exam_date = excluded.exam_date,
    start_time = excluded.start_time,
    archived = excluded.archived,
    details = excluded.details,
    modification_date = excluded.modification_date
  where excluded.modification_date > public.exam_events.modification_date
  returning public.exam_events.modification_date into v_saved_modification_date;

  if not found then
    return;
  end if;

  v_examiner_ids := array(
    select value::uuid
    from jsonb_array_elements_text(payload -> 'examinerIds') as ids(value)
  );
  delete from public.exam_event_examiners as ee
  where ee.event_id = v_event_id
    and not (ee.examiner_id = any(v_examiner_ids));
  insert into public.exam_event_examiners (event_id, examiner_id)
  select v_event_id, examiner_id
  from unnest(v_examiner_ids) as assigned(examiner_id)
  on conflict do nothing;

  v_exam_ids := array(
    select (item ->> 'id')::uuid
    from jsonb_array_elements(payload -> 'exams') as exams(item)
  );
  delete from public.exams as e
  where e.event_id = v_event_id
    and not (e.id = any(v_exam_ids));

  for v_exam in select item from jsonb_array_elements(payload -> 'exams') as exams(item)
  loop
    v_exam_id := (v_exam ->> 'id')::uuid;
    insert into public.exams (
      id, event_id, name, level, kind, seed_number, random_config, modification_date
    ) values (
      v_exam_id,
      v_event_id,
      v_exam ->> 'name',
      (v_exam ->> 'level')::integer,
      coalesce(v_exam ->> 'kind', 'general'),
      nullif(v_exam ->> 'seedNumber', '')::integer,
      nullif(v_exam -> 'randomConfig', 'null'::jsonb),
      coalesce((v_exam ->> 'modification_date')::timestamptz, v_modification_date)
    )
    on conflict (id) do update set
      name = excluded.name,
      level = excluded.level,
      kind = excluded.kind,
      seed_number = excluded.seed_number,
      random_config = excluded.random_config,
      modification_date = excluded.modification_date
    where public.exams.event_id = v_event_id;

    delete from public.exam_techniques as et where et.exam_id = v_exam_id;
    insert into public.exam_techniques (event_id, exam_id, technique_id, order_index)
    select v_event_id, v_exam_id, (technique.value)::uuid, (technique.ordinality - 1)::integer
    from jsonb_array_elements_text(coalesce(v_exam -> 'techniqueIds', '[]'::jsonb))
      with ordinality as technique(value, ordinality);
  end loop;

  delete from public.candidates as c
  where c.event_id = v_event_id
    and not (c.id = any(array(
      select (item ->> 'id')::uuid
      from jsonb_array_elements(payload -> 'candidates') as candidates(item)
    )));

  for v_candidate in select item from jsonb_array_elements(payload -> 'candidates') as candidates(item)
  loop
    v_candidate_id := (v_candidate ->> 'id')::uuid;
    insert into public.candidates (
      id, event_id, name, email, cancelled, modification_date
    ) values (
      v_candidate_id,
      v_event_id,
      v_candidate ->> 'name',
      nullif(v_candidate ->> 'email', ''),
      coalesce((v_candidate ->> 'cancelled')::boolean, false),
      coalesce((v_candidate ->> 'modification_date')::timestamptz, v_modification_date)
    )
    on conflict (id) do update set
      name = excluded.name,
      email = excluded.email,
      cancelled = excluded.cancelled,
      modification_date = excluded.modification_date
    where public.candidates.event_id = v_event_id;

    delete from public.candidate_levels as cl where cl.candidate_id = v_candidate_id;
    insert into public.candidate_levels (event_id, candidate_id, level)
    select v_event_id, v_candidate_id, (levels.value)::integer
    from jsonb_array_elements_text(coalesce(v_candidate -> 'levels', '[]'::jsonb)) as levels(value)
    on conflict do nothing;

    v_examiner_ids := array(
      select value::uuid
      from jsonb_array_elements_text(coalesce(
        v_candidate -> 'examinerIds',
        case when v_candidate ? 'examinerId' and v_candidate ->> 'examinerId' is not null
          then jsonb_build_array(v_candidate ->> 'examinerId') else '[]'::jsonb end
      )) as assigned(value)
    );
    delete from public.candidate_examiners as ce where ce.candidate_id = v_candidate_id;
    insert into public.candidate_examiners (event_id, candidate_id, examiner_id)
    select v_event_id, v_candidate_id, examiner_id
    from unnest(v_examiner_ids) as assigned(examiner_id)
    on conflict do nothing;
  end loop;
end;
$$;

create or replace function public.save_evaluation(payload jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_exam_id uuid;
  v_candidate_id uuid;
  v_examiner_id uuid;
  v_modification_date timestamptz;
  v_evaluation jsonb;
  v_task record;
  v_saved_modification_date timestamptz;
begin
  if jsonb_typeof(payload) is distinct from 'object'
    or jsonb_typeof(payload -> 'evaluation') is distinct from 'object' then
    raise exception 'Invalid evaluation payload';
  end if;

  v_exam_id := (payload ->> 'examId')::uuid;
  v_candidate_id := (payload ->> 'candidateId')::uuid;
  v_modification_date := (payload ->> 'modification_date')::timestamptz;
  v_examiner_id := (select public.current_examiner_id());
  v_evaluation := payload -> 'evaluation';

  if v_examiner_id is null or v_modification_date is null then
    raise exception 'Authenticated examiner and modification_date are required';
  end if;

  select e.event_id into v_event_id
  from public.exams as e
  join public.candidates as c on c.id = v_candidate_id and c.event_id = e.event_id
  where e.id = v_exam_id;

  if v_event_id is null
    or (payload ->> 'eventId') is distinct from v_event_id::text
    or not (select public.can_access_event(v_event_id)) then
    raise exception 'Examiner cannot access this exam event';
  end if;

  insert into public.evaluations (
    event_id, exam_id, candidate_id, examiner_id, passed, general_note, modification_date
  ) values (
    v_event_id,
    v_exam_id,
    v_candidate_id,
    v_examiner_id,
    nullif(v_evaluation ->> 'passed', '')::boolean,
    v_evaluation ->> 'generalNote',
    v_modification_date
  )
  on conflict (exam_id, candidate_id, examiner_id) do update set
    passed = excluded.passed,
    general_note = excluded.general_note,
    modification_date = excluded.modification_date
  where excluded.modification_date > public.evaluations.modification_date
  returning public.evaluations.modification_date into v_saved_modification_date;

  if not found then
    return;
  end if;

  if jsonb_typeof(v_evaluation -> 'tasks') is distinct from 'object' then
    raise exception 'Evaluation tasks must be an object';
  end if;

  delete from public.task_evaluations as te
  where te.event_id = v_event_id
    and te.exam_id = v_exam_id
    and te.candidate_id = v_candidate_id
    and te.examiner_id = v_examiner_id
    and not exists (
      select 1
      from jsonb_object_keys(v_evaluation -> 'tasks') as task_keys(key)
      where task_keys.key::uuid = te.technique_id
    );

  for v_task in
    select key, value
    from jsonb_each(v_evaluation -> 'tasks') as tasks(key, value)
  loop
    insert into public.task_evaluations (
      event_id, exam_id, candidate_id, examiner_id, technique_id,
      passed, repeated, note, rating_technique, rating_reflexes,
      rating_conditioning, rating_stability, modification_date
    ) values (
      v_event_id,
      v_exam_id,
      v_candidate_id,
      v_examiner_id,
      v_task.key::uuid,
      coalesce((v_task.value ->> 'passed')::boolean, false),
      coalesce((v_task.value ->> 'repeated')::boolean, false),
      v_task.value ->> 'note',
      nullif(v_task.value -> 'ratings' ->> 'technique', '')::integer,
      nullif(v_task.value -> 'ratings' ->> 'reflexes', '')::integer,
      nullif(v_task.value -> 'ratings' ->> 'conditioning', '')::integer,
      nullif(v_task.value -> 'ratings' ->> 'stability', '')::integer,
      v_modification_date
    )
    on conflict (exam_id, candidate_id, examiner_id, technique_id) do update set
      passed = excluded.passed,
      repeated = excluded.repeated,
      note = excluded.note,
      rating_technique = excluded.rating_technique,
      rating_reflexes = excluded.rating_reflexes,
      rating_conditioning = excluded.rating_conditioning,
      rating_stability = excluded.rating_stability,
      modification_date = excluded.modification_date;
  end loop;
end;
$$;

revoke all on function public.current_examiner_id() from public, anon;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.can_access_event(uuid) from public, anon;
revoke all on function public.save_exam_event(jsonb) from public, anon;
revoke all on function public.save_evaluation(jsonb) from public, anon;
grant execute on function public.current_examiner_id() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.can_access_event(uuid) to authenticated;
grant execute on function public.save_exam_event(jsonb) to authenticated;
grant execute on function public.save_evaluation(jsonb) to authenticated;
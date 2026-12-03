alter table public.exam_techniques
  drop constraint if exists exam_techniques_technique_id_fkey;
alter table public.exam_techniques
  add constraint exam_techniques_technique_id_fkey foreign key (technique_id)
  references public.techniques(id) on delete cascade;

alter table public.task_evaluations
  drop constraint if exists task_evaluations_technique_id_fkey;
alter table public.task_evaluations
  add constraint task_evaluations_technique_id_fkey foreign key (technique_id)
  references public.techniques(id) on delete cascade;

alter table public.candidate_levels
  drop constraint if exists candidate_levels_level_tag_fkey;
alter table public.candidate_levels
  add constraint candidate_levels_level_tag_fkey foreign key (level)
  references public.tags(id) on delete cascade;

alter table public.exams alter column level drop not null;
alter table public.exams
  drop constraint if exists exams_level_tag_fkey;
alter table public.exams
  add constraint exams_level_tag_fkey foreign key (level)
  references public.tags(id) on delete set null;

create or replace function public.clean_exam_tag_references()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.level is not null and not exists (
    select 1 from public.tags as tag where tag.id = new.level
  ) then
    new.level := null;
  end if;

  if new.random_config is not null then
    if jsonb_typeof(new.random_config) = 'object' then
      select coalesce(jsonb_object_agg(config.key, config.value), '{}'::jsonb)
      into new.random_config
      from jsonb_each(new.random_config) as config(key, value)
      where exists (
        select 1 from public.tags as tag where tag.id::text = config.key
      );
      new.random_config := nullif(new.random_config, '{}'::jsonb);
    else
      new.random_config := null;
    end if;
  end if;

  return new;
end;
$$;

create trigger clean_exam_tag_references
before insert or update on public.exams
for each row execute function public.clean_exam_tag_references();

create or replace function public.skip_unknown_candidate_level()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.tags as tag where tag.id = new.level) then
    return null;
  end if;
  return new;
end;
$$;

create trigger skip_unknown_candidate_level
before insert or update on public.candidate_levels
for each row execute function public.skip_unknown_candidate_level();

create or replace function public.skip_unknown_technique_reference()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.techniques as technique where technique.id = new.technique_id) then
    return null;
  end if;
  return new;
end;
$$;

create trigger skip_unknown_exam_technique
before insert or update on public.exam_techniques
for each row execute function public.skip_unknown_technique_reference();

create trigger skip_unknown_task_technique
before insert or update on public.task_evaluations
for each row execute function public.skip_unknown_technique_reference();

create or replace function public.remove_deleted_tag_from_random_config()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.exams
  set random_config = nullif(random_config - old.id::text, '{}'::jsonb)
  where random_config ? old.id::text;
  return old;
end;
$$;

create trigger remove_deleted_tag_from_random_config
after delete on public.tags
for each row execute function public.remove_deleted_tag_from_random_config();
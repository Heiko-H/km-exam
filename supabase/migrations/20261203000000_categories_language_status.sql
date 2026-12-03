-- Editable technique categories and per-language translation freshness.

insert into public.permissions (code, sort) values
  ('write_categories', 12),
  ('experimental_features', 60)
on conflict (code) do update set sort = excluded.sort;

create table public.categories (
  id text primary key,
  title text not null,
  exam_level integer check (exam_level between 1 and 5),
  is_general boolean not null default false,
  sort integer not null default 0,
  modification_date timestamptz not null default now(),
  de_updated_at timestamptz not null default now(),
  de_needs_update boolean not null default false,
  check (not is_general or exam_level is null)
);

insert into public.categories (id, title, exam_level, is_general, sort, modification_date, de_updated_at) values
  ('level-1', 'Stufe 1', 1, false, 10, now(), now()),
  ('level-2', 'Stufe 2', 2, false, 20, now(), now()),
  ('level-3', 'Stufe 3', 3, false, 30, now(), now()),
  ('level-4', 'Stufe 4', 4, false, 40, now(), now()),
  ('level-5', 'Stufe 5', 5, false, 50, now(), now()),
  ('general', 'Allgemeine Aufgabe', null, true, 60, now(), now()),
  ('other', 'Sonstige', null, false, 70, now(), now())
on conflict (id) do nothing;

create table public.category_translations (
  category_id text not null references public.categories(id) on update cascade on delete cascade,
  language text not null check (language in ('en', 'fr', 'it', 'es')),
  title text not null,
  updated_at timestamptz not null default now(),
  needs_update boolean not null default false,
  primary key (category_id, language)
);

alter table public.techniques drop constraint if exists techniques_category_check;
alter table public.techniques
  add constraint techniques_category_fkey foreign key (category)
  references public.categories(id) on update cascade on delete restrict;

alter table public.techniques
  add column de_updated_at timestamptz,
  add column de_needs_update boolean not null default false;
update public.techniques set de_updated_at = modification_date;
alter table public.techniques alter column de_updated_at set default now();
alter table public.techniques alter column de_updated_at set not null;

alter table public.technique_translations
  add column updated_at timestamptz,
  add column needs_update boolean not null default false;
update public.technique_translations as translation
set updated_at = technique.modification_date
from public.techniques as technique
where technique.id = translation.technique_id;
alter table public.technique_translations alter column updated_at set default now();
alter table public.technique_translations alter column updated_at set not null;

alter table public.tags
  add column de_updated_at timestamptz,
  add column de_needs_update boolean not null default false;
update public.tags set de_updated_at = modification_date;
alter table public.tags alter column de_updated_at set default now();
alter table public.tags alter column de_updated_at set not null;

alter table public.tag_translations
  add column updated_at timestamptz,
  add column needs_update boolean not null default false;
update public.tag_translations as translation
set updated_at = tag.modification_date
from public.tags as tag
where tag.id = translation.tag_id;
alter table public.tag_translations alter column updated_at set default now();
alter table public.tag_translations alter column updated_at set not null;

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
    select 'read_techniques' from granted as g where g.permission = 'write_categories'
  )
  select coalesce(array_agg(p.code order by p.sort, p.code), '{}'::text[])
  from expanded as e
  join public.permissions as p on p.code = e.code
$$;

alter table public.categories enable row level security;
alter table public.category_translations enable row level security;

create policy categories_read on public.categories
for select to authenticated using ((select public.has_permission('read_techniques')));
create policy categories_write on public.categories
for all to authenticated using ((select public.has_permission('write_categories')))
with check ((select public.has_permission('write_categories')));

create policy category_translations_read on public.category_translations
for select to authenticated using ((select public.has_permission('read_techniques')));
create policy category_translations_write on public.category_translations
for all to authenticated using ((select public.has_permission('write_categories')))
with check ((select public.has_permission('write_categories')));

grant select, insert, update, delete on public.categories, public.category_translations to authenticated;
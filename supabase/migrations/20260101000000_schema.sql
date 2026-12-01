create table public.techniques (
  id uuid primary key,
  category text not null check (category in ('level-1', 'level-2', 'level-3', 'level-4', 'level-5', 'general', 'other')),
  title text not null,
  teaser text,
  details_html text,
  modification_date timestamptz not null
);

create table public.technique_translations (
  technique_id uuid not null references public.techniques(id) on delete cascade,
  language text not null check (language in ('en', 'fr', 'it', 'es')),
  title text not null,
  teaser text,
  details_html text,
  primary key (technique_id, language)
);

create table public.tags (
  id uuid primary key,
  title text not null,
  modification_date timestamptz not null
);

create table public.tag_translations (
  tag_id uuid not null references public.tags(id) on delete cascade,
  language text not null check (language in ('en', 'fr', 'it', 'es')),
  title text not null,
  primary key (tag_id, language)
);

create table public.technique_tags (
  technique_id uuid not null references public.techniques(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  primary key (technique_id, tag_id)
);

create table public.examiners (
  id uuid primary key,
  user_id uuid unique references auth.users(id) on delete set null,
  name text not null,
  email text not null unique,
  shortcode text not null unique,
  country text not null,
  details text,
  is_admin boolean not null default false,
  modification_date timestamptz not null
);

create unique index examiners_email_lower_unique on public.examiners (lower(email));
create unique index examiners_shortcode_lower_unique on public.examiners (lower(shortcode));

create table public.exam_events (
  id uuid primary key,
  location text not null,
  exam_date date not null,
  start_time time not null check (
    start_time between time '08:00' and time '20:00'
    and extract(second from start_time) = 0
    and extract(minute from start_time)::integer % 15 = 0
  ),
  archived boolean not null default false,
  details text,
  created_by uuid not null references public.examiners(id),
  modification_date timestamptz not null
);

create table public.exam_event_examiners (
  event_id uuid not null references public.exam_events(id) on delete cascade,
  examiner_id uuid not null references public.examiners(id),
  primary key (event_id, examiner_id)
);

create table public.exams (
  id uuid primary key,
  event_id uuid not null references public.exam_events(id) on delete cascade,
  name text not null,
  level integer not null check (level between 1 and 5),
  kind text not null check (kind in ('general', 'random')),
  seed_number integer,
  random_config jsonb,
  modification_date timestamptz not null,
  unique (id, event_id)
);

create table public.exam_techniques (
  event_id uuid not null,
  exam_id uuid not null,
  technique_id uuid not null references public.techniques(id),
  order_index integer not null check (order_index >= 0),
  primary key (exam_id, technique_id),
  unique (exam_id, order_index),
  foreign key (exam_id, event_id) references public.exams(id, event_id) on delete cascade
);

create table public.candidates (
  id uuid primary key,
  event_id uuid not null references public.exam_events(id) on delete cascade,
  name text not null,
  email text,
  cancelled boolean not null default false,
  modification_date timestamptz not null,
  unique (id, event_id)
);

create table public.candidate_levels (
  event_id uuid not null,
  candidate_id uuid not null,
  level integer not null check (level between 1 and 5),
  primary key (candidate_id, level),
  foreign key (candidate_id, event_id) references public.candidates(id, event_id) on delete cascade
);

create table public.candidate_examiners (
  event_id uuid not null,
  candidate_id uuid not null,
  examiner_id uuid not null references public.examiners(id),
  primary key (candidate_id, examiner_id),
  foreign key (candidate_id, event_id) references public.candidates(id, event_id) on delete cascade
);

create table public.evaluations (
  event_id uuid not null,
  exam_id uuid not null,
  candidate_id uuid not null,
  examiner_id uuid not null references public.examiners(id),
  passed boolean,
  general_note text,
  modification_date timestamptz not null,
  primary key (exam_id, candidate_id, examiner_id),
  unique (exam_id, candidate_id, examiner_id, event_id),
  foreign key (exam_id, event_id) references public.exams(id, event_id) on delete cascade,
  foreign key (candidate_id, event_id) references public.candidates(id, event_id) on delete cascade
);

create table public.task_evaluations (
  event_id uuid not null,
  exam_id uuid not null,
  candidate_id uuid not null,
  examiner_id uuid not null,
  technique_id uuid not null references public.techniques(id),
  passed boolean not null default false,
  repeated boolean not null default false,
  note text,
  rating_technique integer check (rating_technique between 1 and 10),
  rating_reflexes integer check (rating_reflexes between 1 and 10),
  rating_conditioning integer check (rating_conditioning between 1 and 10),
  rating_stability integer check (rating_stability between 1 and 10),
  modification_date timestamptz not null,
  primary key (exam_id, candidate_id, examiner_id, technique_id),
  foreign key (exam_id, candidate_id, examiner_id, event_id)
    references public.evaluations(exam_id, candidate_id, examiner_id, event_id) on delete cascade
);

create index exam_events_created_by_idx on public.exam_events (created_by);
create index exam_events_exam_date_idx on public.exam_events (exam_date);
create index exam_event_examiners_examiner_idx on public.exam_event_examiners (examiner_id);
create index exams_event_idx on public.exams (event_id);
create index exam_techniques_event_idx on public.exam_techniques (event_id);
create index exam_techniques_technique_idx on public.exam_techniques (technique_id);
create index candidates_event_idx on public.candidates (event_id);
create index candidate_levels_event_idx on public.candidate_levels (event_id);
create index candidate_examiners_event_idx on public.candidate_examiners (event_id);
create index candidate_examiners_examiner_idx on public.candidate_examiners (examiner_id);
create index evaluations_event_idx on public.evaluations (event_id);
create index evaluations_examiner_idx on public.evaluations (examiner_id);
create index task_evaluations_event_idx on public.task_evaluations (event_id);
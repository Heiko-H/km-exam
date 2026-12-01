alter table public.techniques enable row level security;
alter table public.technique_translations enable row level security;
alter table public.tags enable row level security;
alter table public.tag_translations enable row level security;
alter table public.technique_tags enable row level security;
alter table public.examiners enable row level security;
alter table public.exam_events enable row level security;
alter table public.exam_event_examiners enable row level security;
alter table public.exams enable row level security;
alter table public.exam_techniques enable row level security;
alter table public.candidates enable row level security;
alter table public.candidate_levels enable row level security;
alter table public.candidate_examiners enable row level security;
alter table public.evaluations enable row level security;
alter table public.task_evaluations enable row level security;

create policy techniques_read on public.techniques
for select to authenticated using (true);
create policy techniques_admin_write on public.techniques
for all to authenticated using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy technique_translations_read on public.technique_translations
for select to authenticated using (true);
create policy technique_translations_admin_write on public.technique_translations
for all to authenticated using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy tags_read on public.tags
for select to authenticated using (true);
create policy tags_admin_write on public.tags
for all to authenticated using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy tag_translations_read on public.tag_translations
for select to authenticated using (true);
create policy tag_translations_admin_write on public.tag_translations
for all to authenticated using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy technique_tags_read on public.technique_tags
for select to authenticated using (true);
create policy technique_tags_admin_write on public.technique_tags
for all to authenticated using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy examiners_read on public.examiners
for select to authenticated using (true);
create policy examiners_update_self on public.examiners
for update to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

revoke update on public.examiners from anon, authenticated;
grant update (name, email, shortcode, country, details, modification_date)
on public.examiners to authenticated;

create policy events_read on public.exam_events
for select to authenticated using ((select public.can_access_event(id)));
create policy events_insert on public.exam_events
for insert to authenticated with check (
  created_by = (select public.current_examiner_id())
  or (select public.can_access_event(id))
);
create policy events_update on public.exam_events
for update to authenticated using ((select public.can_access_event(id)))
with check ((select public.can_access_event(id)));
create policy events_delete on public.exam_events
for delete to authenticated using (created_by = (select public.current_examiner_id()));

create policy event_examiners_access on public.exam_event_examiners
for all to authenticated using ((select public.can_access_event(event_id)))
with check ((select public.can_access_event(event_id)));
create policy exams_access on public.exams
for all to authenticated using ((select public.can_access_event(event_id)))
with check ((select public.can_access_event(event_id)));
create policy exam_techniques_access on public.exam_techniques
for all to authenticated using ((select public.can_access_event(event_id)))
with check ((select public.can_access_event(event_id)));
create policy candidates_access on public.candidates
for all to authenticated using ((select public.can_access_event(event_id)))
with check ((select public.can_access_event(event_id)));
create policy candidate_levels_access on public.candidate_levels
for all to authenticated using ((select public.can_access_event(event_id)))
with check ((select public.can_access_event(event_id)));
create policy candidate_examiners_access on public.candidate_examiners
for all to authenticated using ((select public.can_access_event(event_id)))
with check ((select public.can_access_event(event_id)));

create policy evaluations_read on public.evaluations
for select to authenticated using ((select public.can_access_event(event_id)));
create policy evaluations_insert_self on public.evaluations
for insert to authenticated with check (
  (select public.can_access_event(event_id))
  and examiner_id = (select public.current_examiner_id())
);
create policy evaluations_update_self on public.evaluations
for update to authenticated using (
  (select public.can_access_event(event_id))
  and examiner_id = (select public.current_examiner_id())
) with check (
  (select public.can_access_event(event_id))
  and examiner_id = (select public.current_examiner_id())
);
create policy evaluations_delete_self on public.evaluations
for delete to authenticated using (
  (select public.can_access_event(event_id))
  and examiner_id = (select public.current_examiner_id())
);

create policy task_evaluations_read on public.task_evaluations
for select to authenticated using ((select public.can_access_event(event_id)));
create policy task_evaluations_insert_self on public.task_evaluations
for insert to authenticated with check (
  (select public.can_access_event(event_id))
  and examiner_id = (select public.current_examiner_id())
);
create policy task_evaluations_update_self on public.task_evaluations
for update to authenticated using (
  (select public.can_access_event(event_id))
  and examiner_id = (select public.current_examiner_id())
) with check (
  (select public.can_access_event(event_id))
  and examiner_id = (select public.current_examiner_id())
);
create policy task_evaluations_delete_self on public.task_evaluations
for delete to authenticated using (
  (select public.can_access_event(event_id))
  and examiner_id = (select public.current_examiner_id())
);
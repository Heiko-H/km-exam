import type { SupabaseClient } from '@supabase/supabase-js';
import type { ExamData, ExamEvent, Examiner, Tag, Technique } from '../types';
import type { OpExecutor, PendingOp } from '../sync/syncQueue';
import { eventToPayload, rowsToEvents, type EventRows, type SaveEvaluationPayload } from './eventMappers';
import {
  examinerFromRow,
  normalizeDate,
  tagFromRows,
  tagToRows,
  techniqueFromRows,
  techniqueToRows,
  type ExaminerRow,
  type TagRow,
  type TagTranslationRow,
  type TechniqueRow,
  type TechniqueTranslationRow,
} from './mappers';

function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return (result.data ?? []) as T;
}

export async function loadMasterData(client: SupabaseClient): Promise<ExamData> {
  const [techniques, techniqueTranslations, techniqueTags, tags, tagTranslations, examiners] = await Promise.all([
    client.from('techniques').select('*'),
    client.from('technique_translations').select('*'),
    client.from('technique_tags').select('*'),
    client.from('tags').select('*'),
    client.from('tag_translations').select('*'),
    client.from('examiners').select('*'),
  ]);

  const translationRows = unwrap<TechniqueTranslationRow[]>(techniqueTranslations);
  const tagLinks = unwrap<Array<{ technique_id: string; tag_id: string }>>(techniqueTags);
  const tagTranslationRows = unwrap<TagTranslationRow[]>(tagTranslations);

  return {
    techniques: unwrap<TechniqueRow[]>(techniques).map((row) => techniqueFromRows(
      row,
      translationRows.filter((translation) => translation.technique_id === row.id),
      tagLinks.filter((link) => link.technique_id === row.id).map((link) => link.tag_id),
    )),
    tags: unwrap<TagRow[]>(tags).map((row) => tagFromRows(row, tagTranslationRows.filter((translation) => translation.tag_id === row.id))),
    examiners: unwrap<ExaminerRow[]>(examiners).map(examinerFromRow),
    generalTasks: [],
  };
}

export async function saveTechnique(client: SupabaseClient, item: Technique): Promise<void> {
  const rows = techniqueToRows(item);
  unwrap(await client.from('techniques').upsert(rows.technique));
  unwrap(await client.from('technique_translations').delete().eq('technique_id', item.id));
  if (rows.translations.length) unwrap(await client.from('technique_translations').insert(rows.translations));
  unwrap(await client.from('technique_tags').delete().eq('technique_id', item.id));
  if (rows.tagIds.length) {
    unwrap(await client.from('technique_tags').insert(rows.tagIds.map((tagId) => ({ technique_id: item.id, tag_id: tagId }))));
  }
}

export async function saveTag(client: SupabaseClient, tag: Tag): Promise<void> {
  const rows = tagToRows(tag);
  unwrap(await client.from('tags').upsert(rows.tag));
  unwrap(await client.from('tag_translations').delete().eq('tag_id', tag.id));
  if (rows.translations.length) unwrap(await client.from('tag_translations').insert(rows.translations));
}

export async function saveExaminerProfile(client: SupabaseClient, examiner: Examiner): Promise<void> {
  unwrap(await client.from('examiners').update({
    name: examiner.name,
    shortcode: examiner.shortcode,
    country: examiner.country,
    details: examiner.details,
    modification_date: normalizeDate(examiner.modification_date),
  }).eq('id', examiner.id));
}


export async function pullEvents(client: SupabaseClient): Promise<ExamEvent[]> {
  const tables = ['exam_events', 'exam_event_examiners', 'exams', 'exam_techniques', 'candidates', 'candidate_levels', 'candidate_examiners', 'evaluations', 'task_evaluations'] as const;
  const results = await Promise.all(tables.map((table) => client.from(table).select('*')));
  const [events, eventExaminers, exams, examTechniques, candidates, candidateLevels, candidateExaminers, evaluations, taskEvaluations] = results.map((result) => unwrap<unknown[]>(result));
  return rowsToEvents({
    events, eventExaminers, exams, examTechniques, candidates, candidateLevels, candidateExaminers, evaluations, taskEvaluations,
  } as EventRows);
}

export function createExecutor(client: SupabaseClient): OpExecutor {
  return async (op: PendingOp) => {
    switch (op.kind) {
      case 'saveEvent':
        unwrap(await client.rpc('save_exam_event', { payload: eventToPayload(op.event) }));
        return;
      case 'deleteEvent':
        unwrap(await client.from('exam_events').delete().eq('id', op.id));
        return;
      case 'saveEvaluation': {
        const payload: SaveEvaluationPayload = {
          eventId: op.eventId, examId: op.examId, candidateId: op.candidateId, modification_date: normalizeDate(op.modification_date), evaluation: op.evaluation,
        };
        unwrap(await client.rpc('save_evaluation', { payload }));
        return;
      }
      case 'saveTechnique':
        await saveTechnique(client, op.item);
        return;
      case 'saveTag':
        await saveTag(client, op.tag);
        return;
      case 'saveExaminer':
        await saveExaminerProfile(client, op.examiner);
    }
  };
}

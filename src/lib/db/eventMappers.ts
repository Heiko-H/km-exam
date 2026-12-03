import type { Candidate, ExamDefinition, ExamEvent, ExaminerEvaluation, Level, Ratings } from '../types';
import { normalizeDate } from './mappers';
import { legacyLevelId } from '../tags';

export interface SaveEventPayload {
  id: string;
  location: string;
  date: string;
  startTime: string;
  archived: boolean;
  details: string;
  createdBy: string;
  modification_date: string;
  examinerIds: string[];
  exams: Array<{
    id: string;
    name: string;
    level: Level | null;
    kind: 'general' | 'random';
    seedNumber: number | null;
    randomConfig: Record<Level, number> | null;
    techniqueIds: string[];
    modification_date: string;
  }>;
  candidates: Array<{
    id: string;
    name: string;
    email: string;
    cancelled: boolean;
    levels: Level[];
    examinerIds: string[];
    modification_date: string;
  }>;
}

export interface SaveEvaluationPayload {
  eventId: string;
  examId: string;
  candidateId: string;
  modification_date: string;
  evaluation: ExaminerEvaluation;
}

export interface EventRows {
  events: Array<{ id: string; location: string; exam_date: string; start_time: string; archived: boolean; details: string | null; created_by: string; modification_date: string }>;
  eventExaminers: Array<{ event_id: string; examiner_id: string }>;
  exams: Array<{ id: string; event_id: string; name: string; level: string | null; kind: string; seed_number: number | null; random_config: Record<Level, number> | null; modification_date: string }>;
  examTechniques: Array<{ event_id: string; exam_id: string; technique_id: string; order_index: number }>;
  candidates: Array<{ id: string; event_id: string; name: string; email: string | null; cancelled: boolean; modification_date: string }>;
  candidateLevels: Array<{ event_id: string; candidate_id: string; level: string }>;
  candidateExaminers: Array<{ event_id: string; candidate_id: string; examiner_id: string }>;
  evaluations: Array<{ event_id: string; exam_id: string; candidate_id: string; examiner_id: string; passed: boolean | null; general_note: string | null; modification_date: string }>;
  taskEvaluations: Array<{
    event_id: string; exam_id: string; candidate_id: string; examiner_id: string; technique_id: string;
    passed: boolean; repeated: boolean; note: string | null;
    rating_technique: number | null; rating_reflexes: number | null; rating_conditioning: number | null; rating_stability: number | null;
  }>;
}

function candidateExaminers(candidate: Candidate): string[] {
  if (candidate.examinerIds?.length) return [...candidate.examinerIds];
  return candidate.examinerId ? [candidate.examinerId] : [];
}

/** Container payload for `save_exam_event`; evaluations are deliberately excluded. */
export function eventToPayload(event: ExamEvent): SaveEventPayload {
  const modificationDate = normalizeDate(event.modification_date);
  return {
    id: event.id,
    location: event.location,
    date: event.date,
    startTime: event.startTime,
    archived: event.archived,
    details: event.details,
    createdBy: event.createdBy,
    modification_date: modificationDate,
    examinerIds: [...event.examinerIds],
    exams: event.exams.map((exam) => ({
      id: exam.id,
      name: exam.name,
      level: exam.level ? legacyLevelId(exam.level) : null,
      kind: exam.kind,
      seedNumber: exam.seedNumber ?? null,
      randomConfig: exam.randomConfig ? Object.fromEntries(Object.entries(exam.randomConfig).map(([level, count]) => [legacyLevelId(level), count])) : null,
      techniqueIds: [...exam.techniqueIds],
      modification_date: normalizeDate(exam.modification_date || event.modification_date),
    })),
    candidates: event.candidates.map((candidate) => ({
      id: candidate.id,
      name: candidate.name,
      email: candidate.email,
      cancelled: candidate.cancelled,
      levels: candidate.levels.map(legacyLevelId),
      examinerIds: candidateExaminers(candidate),
      modification_date: modificationDate,
    })),
  };
}

function ratingsFromRow(row: EventRows['taskEvaluations'][number]): Ratings {
  const ratings: Ratings = {};
  if (row.rating_technique !== null) ratings.technique = row.rating_technique;
  if (row.rating_reflexes !== null) ratings.reflexes = row.rating_reflexes;
  if (row.rating_conditioning !== null) ratings.conditioning = row.rating_conditioning;
  if (row.rating_stability !== null) ratings.stability = row.rating_stability;
  return ratings;
}

export function rowsToEvents(rows: EventRows): ExamEvent[] {
  return rows.events.map((event) => {
    const exams: ExamDefinition[] = rows.exams.filter((exam) => exam.event_id === event.id).map((exam) => ({
      id: exam.id,
      name: exam.name,
      level: exam.level ? legacyLevelId(exam.level) : '',
      kind: exam.kind === 'random' ? 'random' : 'general',
      techniqueIds: rows.examTechniques
        .filter((link) => link.exam_id === exam.id)
        .sort((left, right) => left.order_index - right.order_index)
        .map((link) => link.technique_id),
      ...(exam.seed_number !== null ? { seedNumber: exam.seed_number } : {}),
      ...(exam.random_config ? { randomConfig: Object.fromEntries(Object.entries(exam.random_config).map(([level, count]) => [legacyLevelId(level), count])) } : {}),
      modification_date: normalizeDate(exam.modification_date),
    }));

    const candidates: Candidate[] = rows.candidates.filter((candidate) => candidate.event_id === event.id).map((candidate) => ({
      id: candidate.id,
      name: candidate.name,
      email: candidate.email ?? '',
      cancelled: candidate.cancelled,
      levels: rows.candidateLevels.filter((level) => level.candidate_id === candidate.id).map((level) => legacyLevelId(level.level as string)),
      examinerIds: rows.candidateExaminers.filter((link) => link.candidate_id === candidate.id).map((link) => link.examiner_id),
    }));

    const results: ExamEvent['results'] = {};
    for (const evaluation of rows.evaluations.filter((item) => item.event_id === event.id)) {
      const tasks: ExaminerEvaluation['tasks'] = {};
      for (const task of rows.taskEvaluations) {
        if (task.exam_id !== evaluation.exam_id || task.candidate_id !== evaluation.candidate_id || task.examiner_id !== evaluation.examiner_id) continue;
        tasks[task.technique_id] = { passed: task.passed, repeated: task.repeated, note: task.note ?? '', ratings: ratingsFromRow(task) };
      }
      const examResults = (results[evaluation.exam_id] ??= {});
      const candidateResults = (examResults[evaluation.candidate_id] ??= {});
      candidateResults[evaluation.examiner_id] = {
        tasks,
        generalNote: evaluation.general_note ?? '',
        ...(evaluation.passed !== null ? { passed: evaluation.passed } : {}),
      };
    }

    return {
      id: event.id,
      location: event.location,
      date: event.exam_date,
      startTime: event.start_time.slice(0, 5),
      archived: event.archived,
      examinerIds: rows.eventExaminers.filter((link) => link.event_id === event.id).map((link) => link.examiner_id),
      details: event.details ?? '',
      createdBy: event.created_by,
      exams,
      candidates,
      results,
      modification_date: normalizeDate(event.modification_date),
    };
  });
}

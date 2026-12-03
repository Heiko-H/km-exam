import type { ExamEvent, ExaminerEvaluation, Profile, Tag, Technique } from '../types';
import { removeTagFromEvents, removeTagFromTechniques, removeTechniqueFromEvents } from '../tags';

export type PendingOp =
  | { kind: 'saveEvent'; event: ExamEvent }
  | { kind: 'deleteEvent'; id: string }
  | { kind: 'deleteTechnique'; id: string }
  | { kind: 'deleteTag'; id: string }
  | { kind: 'saveEvaluation'; eventId: string; examId: string; candidateId: string; evaluation: ExaminerEvaluation; modification_date: string }
  | { kind: 'saveTechnique'; item: Technique }
  | { kind: 'saveTag'; tag: Tag }
  | { kind: 'saveProfile'; profile: Profile };

export type OpExecutor = (op: PendingOp) => Promise<void>;

const PREFIX = 'km-exam:v3:queue:';

function opKey(op: PendingOp): string {
  switch (op.kind) {
    case 'saveEvent': return `event:${op.event.id}`;
    case 'deleteEvent': return `event:${op.id}`;
    case 'deleteTechnique': return `technique:${op.id}`;
    case 'deleteTag': return `tag:${op.id}`;
    case 'saveEvaluation': return `evaluation:${op.examId}:${op.candidateId}`;
    case 'saveTechnique': return `technique:${op.item.id}`;
    case 'saveTag': return `tag:${op.tag.id}`;
    case 'saveProfile': return `profile:${op.profile.id}`;
  }
}

export function loadQueue(userId: string, storage: Storage = localStorage): PendingOp[] {
  try {
    const parsed = JSON.parse(storage.getItem(PREFIX + userId) ?? '[]') as unknown;
    return Array.isArray(parsed) ? parsed as PendingOp[] : [];
  } catch {
    return [];
  }
}

export function saveQueue(userId: string, queue: PendingOp[], storage: Storage = localStorage): void {
  storage.setItem(PREFIX + userId, JSON.stringify(queue));
}

/** Appends operations; a newer operation replaces a pending one for the same record. */
export function enqueue(queue: PendingOp[], ops: PendingOp[]): PendingOp[] {
  let next = [...queue];
  for (const op of ops) {
    const key = opKey(op);
    next = next.filter((existing) => opKey(existing) !== key);
    if (op.kind === 'deleteEvent') next = next.filter((existing) => existing.kind !== 'saveEvaluation' || existing.eventId !== op.id);
    if (op.kind === 'deleteTechnique') {
      next = next.flatMap<PendingOp>((existing): PendingOp[] => {
        if (existing.kind === 'saveTechnique' && existing.item.id === op.id) return [];
        if (existing.kind === 'saveEvent') return [{ ...existing, event: removeTechniqueFromEvents([existing.event], op.id)[0] }];
        if (existing.kind === 'saveEvaluation') {
          const tasks = { ...existing.evaluation.tasks };
          delete tasks[op.id];
          return [{ ...existing, evaluation: { ...existing.evaluation, tasks } }];
        }
        return [existing];
      });
    }
    if (op.kind === 'deleteTag') {
      next = next.flatMap<PendingOp>((existing): PendingOp[] => {
        if (existing.kind === 'saveTechnique') return [{ ...existing, item: removeTagFromTechniques([existing.item], op.id)[0] }];
        if (existing.kind === 'saveEvent') return [{ ...existing, event: removeTagFromEvents([existing.event], op.id)[0] }];
        return [existing];
      });
    }
    next.push(op);
  }
  return next;
}

/** Container fingerprint without evaluations and timestamp, so rating an exam never re-uploads the container. */
function withoutResults(event: ExamEvent): string {
  const { results: _results, modification_date: _date, ...rest } = event;
  return JSON.stringify(rest);
}

/** Derives container and own-evaluation operations from a local state change. */
export function diffEvents(previous: ExamEvent[], next: ExamEvent[], examinerId: string, now = new Date().toISOString()): PendingOp[] {
  const ops: PendingOp[] = [];
  const before = new Map(previous.map((event) => [event.id, event]));
  const after = new Set(next.map((event) => event.id));

  for (const event of next) {
    const old = before.get(event.id);
    if (!old || withoutResults(old) !== withoutResults(event)) ops.push({ kind: 'saveEvent', event });
    for (const [examId, byCandidate] of Object.entries(event.results ?? {})) {
      for (const [candidateId, byExaminer] of Object.entries(byCandidate)) {
        const evaluation = byExaminer[examinerId];
        if (!evaluation) continue;
        const oldEvaluation = old?.results?.[examId]?.[candidateId]?.[examinerId];
        if (JSON.stringify(oldEvaluation) !== JSON.stringify(evaluation)) {
          ops.push({ kind: 'saveEvaluation', eventId: event.id, examId, candidateId, evaluation, modification_date: now });
        }
      }
    }
  }
  for (const event of previous) {
    if (!after.has(event.id) && event.createdBy === examinerId) ops.push({ kind: 'deleteEvent', id: event.id });
  }
  return ops;
}

/** Uploads operations in order; stops at the first failure and keeps the rest. */
export async function flushQueue(queue: PendingOp[], execute: OpExecutor): Promise<{ remaining: PendingOp[]; error: unknown }> {
  let remaining = [...queue];
  while (remaining.length) {
    try {
      await execute(remaining[0]);
      remaining = remaining.slice(1);
    } catch (error) {
      return { remaining, error };
    }
  }
  return { remaining, error: null };
}

/** Server state wins, except for events with operations that are still pending locally. */
export function mergePulledEvents(local: ExamEvent[], server: ExamEvent[], queue: PendingOp[]): ExamEvent[] {
  const pendingIds = new Set(queue.flatMap((op) => {
    if (op.kind === 'saveEvent') return [op.event.id];
    if (op.kind === 'saveEvaluation') return [op.eventId];
    if (op.kind === 'deleteEvent') return [op.id];
    if (op.kind === 'deleteTechnique' || op.kind === 'deleteTag') return local.map((event) => event.id);
    return [];
  }));
  const deleted = new Set(queue.flatMap((op) => op.kind === 'deleteEvent' ? [op.id] : []));
  const merged = server.filter((event) => !pendingIds.has(event.id));
  for (const event of local) {
    if (pendingIds.has(event.id) && !deleted.has(event.id)) merged.push(event);
  }
  return merged;
}

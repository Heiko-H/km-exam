import { describe, expect, it } from 'vitest';
import { diffEvents, enqueue, flushQueue, mergePulledEvents, type PendingOp } from './syncQueue';
import { clearAllCaches, loadSnapshot, saveSnapshot } from './localCache';
import { eventToPayload, rowsToEvents, type EventRows } from '../db/eventMappers';
import type { ExamEvent } from '../types';

function event(patch: Partial<ExamEvent> = {}): ExamEvent {
  return {
    id: 'ev1', location: 'Halle', date: '2026-12-01', startTime: '09:00', archived: false, examinerIds: ['me'], details: '',
    createdBy: 'me', exams: [], candidates: [], results: {}, modification_date: '2026-12-01T08:00:00.000Z', ...patch,
  };
}

const evaluation = { tasks: { t1: { passed: true, repeated: false, note: '', ratings: { technique: 7 } } }, generalNote: 'gut', passed: true };
const level1 = 'b0000000-0000-4000-8000-000000000001';
const level2 = 'b0000000-0000-4000-8000-000000000002';

describe('sync queue', () => {
  it('uploads operations in order and keeps the rest after a network error', async () => {
    const queue: PendingOp[] = [{ kind: 'deleteEvent', id: 'a' }, { kind: 'deleteEvent', id: 'b' }, { kind: 'deleteEvent', id: 'c' }];
    const done: string[] = [];
    const result = await flushQueue(queue, async (op) => {
      if (op.kind === 'deleteEvent' && op.id === 'b') throw new Error('offline');
      if (op.kind === 'deleteEvent') done.push(op.id);
    });
    expect(done).toEqual(['a']);
    expect(result.remaining).toEqual(queue.slice(1));
    expect(result.error).toBeInstanceOf(Error);
  });

  it('separates container changes from the own evaluation', () => {
    const before = event();
    const rated = event({ results: { ex1: { c1: { me: evaluation } } }, modification_date: '2026-12-01T09:00:00.000Z' });
    expect(diffEvents([before], [rated], 'me', 'now').map((op) => op.kind)).toEqual(['saveEvaluation']);

    const moved = event({ location: 'Neue Halle' });
    expect(diffEvents([before], [moved], 'me').map((op) => op.kind)).toEqual(['saveEvent']);
    expect(diffEvents([before], [], 'me')).toEqual([{ kind: 'deleteEvent', id: 'ev1' }]);
    expect(diffEvents([event({ createdBy: 'other' })], [], 'me')).toEqual([]);
  });

  it('replaces pending operations for the same record', () => {
    const first: PendingOp = { kind: 'saveEvent', event: event() };
    const second: PendingOp = { kind: 'saveEvent', event: event({ location: 'B' }) };
    expect(enqueue([first], [second])).toEqual([second]);
  });

  it('removes pending technique saves and stale exam/evaluation references when deleting a technique', () => {
    const evaluationWithTasks = {
      ...evaluation,
      tasks: { ...evaluation.tasks, t2: evaluation.tasks.t1 },
    };
    const pendingEvent = event({
      exams: [{ id: 'ex1', name: 'Test', level: level1, kind: 'general', techniqueIds: ['t1', 't2'], modification_date: '2026-12-01' }],
      results: { ex1: { c1: { me: evaluationWithTasks } } },
    });
    const queue: PendingOp[] = [
      { kind: 'saveTechnique', item: { id: 't1', title: 'T1', tags: [], modification_date: '2026-12-01' } },
      { kind: 'saveEvent', event: pendingEvent },
      { kind: 'saveEvaluation', eventId: 'ev1', examId: 'ex1', candidateId: 'c1', evaluation: pendingEvent.results.ex1.c1.me, modification_date: 'now' },
    ];
    const next = enqueue(queue, [{ kind: 'deleteTechnique', id: 't1' }]);

    expect(next).toHaveLength(3);
    expect(next[0]).toMatchObject({ kind: 'saveEvent', event: { exams: [{ techniqueIds: ['t2'] }] } });
    expect(next[0]).toMatchObject({ kind: 'saveEvent', event: { results: { ex1: { c1: { me: { tasks: { t2: expect.any(Object) } } } } } } });
    expect(next[0].kind === 'saveEvent' && next[0].event.results.ex1.c1.me.tasks).not.toHaveProperty('t1');
    expect(next[1]).toMatchObject({ kind: 'saveEvaluation', evaluation: { tasks: { t2: expect.any(Object) } } });
    expect(next[2]).toEqual({ kind: 'deleteTechnique', id: 't1' });
  });

  it('strips deleted tags from pending technique and event saves', () => {
    const pendingEvent = event({
      exams: [{ id: 'ex1', name: 'Test', level: level1, kind: 'random', techniqueIds: [], randomConfig: { [level1]: 1, [level2]: 2 }, modification_date: '2026-12-01' }],
      candidates: [{ id: 'c1', name: 'A', email: '', levels: [level1, level2], examinerIds: [], cancelled: false }],
    });
    const technique = { id: 't1', title: 'T1', tags: [level1, level2], modification_date: '2026-12-01' };

    expect(enqueue([
      { kind: 'saveTechnique', item: technique },
      { kind: 'saveEvent', event: pendingEvent },
    ], [{ kind: 'deleteTag', id: level1 }])).toEqual([
      { kind: 'saveTechnique', item: { ...technique, tags: [level2] } },
      { kind: 'saveEvent', event: {
        ...pendingEvent,
        exams: [{ ...pendingEvent.exams[0], level: '', randomConfig: { [level2]: 2 } }],
        candidates: [{ ...pendingEvent.candidates[0], levels: [level2] }],
      } },
      { kind: 'deleteTag', id: level1 },
    ]);
  });

  it('keeps locally pending events when merging pulled server data', () => {
    const local = [event({ id: 'pending', location: 'lokal' }), event({ id: 'synced', location: 'alt' })];
    const server = [event({ id: 'pending', location: 'server' }), event({ id: 'synced', location: 'neu' })];
    const merged = mergePulledEvents(local, server, [{ kind: 'saveEvent', event: local[0] }]);
    expect(merged.find((item) => item.id === 'pending')?.location).toBe('lokal');
    expect(merged.find((item) => item.id === 'synced')?.location).toBe('neu');
  });

  it('keeps unsynced queues but removes snapshots on logout', () => {
    const store = new Map<string, string>();
    const storage = {
      get length() { return store.size; },
      key: (index: number) => [...store.keys()][index] ?? null,
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
      clear: () => store.clear(),
    } as Storage;
    saveSnapshot('u1', { data: { techniques: [], tags: [], examiners: [], generalTasks: [] }, events: [] }, storage);
    storage.setItem('km-exam:v3:queue:u1', JSON.stringify([{ kind: 'deleteEvent', id: 'x' }]));
    storage.setItem('km-exam:v3:queue:u2', '[]');
    clearAllCaches(storage);
    expect([...store.keys()]).toEqual(['km-exam:v3:queue:u1']);
  });

  it('normalizes legacy cached text fields into titles', () => {
    const store = new Map<string, string>();
    const storage = {
      get length() { return store.size; },
      key: (index: number) => [...store.keys()][index] ?? null,
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
      clear: () => store.clear(),
    } as Storage;
    storage.setItem('km-exam:v3:cache:legacy', JSON.stringify({
      data: {
        techniques: [{ id: 't1', text: 'Legacy technique', category: 'level-1', level: 'legacy-level', tags: [], modification_date: '2026-01-01', translations: { en: { text: 'Legacy English' } } }],
        tags: [{ id: 'tag1', text: 'Legacy tag', category: 'legacy-category', level: 'legacy-level', isExamLevel: true, isGeneralTask: false, modification_date: '2026-01-01' }],
        examiners: [], generalTasks: [],
      },
      events: [],
      savedAt: '2026-01-01',
    }));

    const snapshot = loadSnapshot('legacy', storage);
    expect(snapshot?.data.techniques[0]).toMatchObject({ title: 'Legacy technique', translations: { en: { title: 'Legacy English' } } });
    expect(snapshot?.data.techniques[0]).not.toHaveProperty('text');
    expect(snapshot?.data.techniques[0]).not.toHaveProperty('category');
    expect(snapshot?.data.techniques[0]).not.toHaveProperty('level');
    expect(snapshot?.data.tags[0]).toMatchObject({ title: 'Legacy tag' });
    expect(snapshot?.data.tags[0]).not.toHaveProperty('category');
    expect(snapshot?.data.tags[0]).not.toHaveProperty('level');
  });
});

describe('event mappers', () => {
  it('maps an empty exam level to null for storage and back to an empty string', () => {
    const noLevel = event({ exams: [{ id: 'ex1', name: 'Test', level: '', kind: 'general', techniqueIds: [], modification_date: '2026-12-01' }] });
    const payload = eventToPayload(noLevel);
    expect(payload.exams[0].level).toBeNull();
    expect(rowsToEvents({
      events: [{ id: 'ev1', location: 'Halle', exam_date: '2026-12-01', start_time: '09:00:00', archived: false, details: null, created_by: 'me', modification_date: '2026-12-01' }],
      eventExaminers: [], exams: [{ id: 'ex1', event_id: 'ev1', name: 'Test', level: null, kind: 'general', seed_number: null, random_config: null, modification_date: '2026-12-01' }],
      examTechniques: [], candidates: [], candidateLevels: [], candidateExaminers: [], evaluations: [], taskEvaluations: [],
    })[0].exams[0].level).toBe('');
  });

  it('round-trips a container including the evaluations of all examiners', () => {
    const original = event({
      examinerIds: ['me', 'other'],
      exams: [{ id: 'ex1', name: 'Stufe 1', level: level1, kind: 'random', seedNumber: 1, randomConfig: { [level1]: 2, [level2]: 0 }, techniqueIds: ['t2', 't1'], modification_date: '2026-12-01T08:00:00.000Z' }],
      candidates: [{ id: 'c1', name: 'Max', email: 'max@example.com', levels: [level1], examinerIds: ['me'], cancelled: false }],
      results: { ex1: { c1: { me: evaluation, other: { tasks: {}, generalNote: '' } } } },
    });
    const payload = eventToPayload(original);
    expect(payload).not.toHaveProperty('results');

    const rows: EventRows = {
      events: [{ id: payload.id, location: payload.location, exam_date: payload.date, start_time: `${payload.startTime}:00`, archived: payload.archived, details: payload.details, created_by: payload.createdBy, modification_date: payload.modification_date }],
      eventExaminers: payload.examinerIds.map((id) => ({ event_id: 'ev1', examiner_id: id })),
      exams: payload.exams.map((exam) => ({ id: exam.id, event_id: 'ev1', name: exam.name, level: exam.level, kind: exam.kind, seed_number: exam.seedNumber, random_config: exam.randomConfig, modification_date: exam.modification_date })),
      examTechniques: payload.exams.flatMap((exam) => exam.techniqueIds.map((id, index) => ({ event_id: 'ev1', exam_id: exam.id, technique_id: id, order_index: index }))).reverse(),
      candidates: payload.candidates.map((candidate) => ({ id: candidate.id, event_id: 'ev1', name: candidate.name, email: candidate.email, cancelled: candidate.cancelled, modification_date: candidate.modification_date })),
      candidateLevels: [{ event_id: 'ev1', candidate_id: 'c1', level: level1 }],
      candidateExaminers: [{ event_id: 'ev1', candidate_id: 'c1', examiner_id: 'me' }],
      evaluations: [
        { event_id: 'ev1', exam_id: 'ex1', candidate_id: 'c1', examiner_id: 'me', passed: true, general_note: 'gut', modification_date: 'x' },
        { event_id: 'ev1', exam_id: 'ex1', candidate_id: 'c1', examiner_id: 'other', passed: null, general_note: null, modification_date: 'x' },
      ],
      taskEvaluations: [{ event_id: 'ev1', exam_id: 'ex1', candidate_id: 'c1', examiner_id: 'me', technique_id: 't1', passed: true, repeated: false, note: null, rating_technique: 7, rating_reflexes: null, rating_conditioning: null, rating_stability: null }],
    };
    expect(rowsToEvents(rows)).toEqual([original]);
  });
});

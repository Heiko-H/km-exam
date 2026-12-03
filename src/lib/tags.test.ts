import { describe, expect, it } from 'vitest';
import { examLevelTags, hasLevel, isGeneralTask, legacyLevelId, normalizeEventLevels, removeTagFromEvents, removeTagFromTechniques, removeTechniqueFromEvents, sortLevels, tagTitle, tagUsage, techniqueUsage } from './tags';
import type { ExamEvent, Tag, Technique } from './types';

const tags: Tag[] = [
  { id: 'level-10', title: 'Stufe 10', isExamLevel: true, isGeneralTask: false, modification_date: '2026-01-01' },
  { id: 'level-2', title: 'Stufe 2', isExamLevel: true, isGeneralTask: false, modification_date: '2026-01-01' },
  { id: 'general', title: 'Allgemein', isExamLevel: false, isGeneralTask: true, modification_date: '2026-01-01' },
];

describe('tags', () => {
  it('sorts exam levels by localized numeric name and identifies general-task tags', () => {
    expect(examLevelTags(tags, 'de').map((tag) => tag.id)).toEqual(['level-2', 'level-10']);
    expect(tagTitle(tags[0], 'en')).toBe('Stufe 10');
    expect(hasLevel({ tags: ['level-2'] }, 'level-2')).toBe(true);
    expect(isGeneralTask({ tags: ['general'] }, tags)).toBe(true);
  });

  it('normalizes numeric and level-name legacy ids without changing current tag ids', () => {
    expect(legacyLevelId(3)).toBe('b0000000-0000-4000-8000-000000000003');
    expect(legacyLevelId('level-5')).toBe('b0000000-0000-4000-8000-000000000005');
    expect(legacyLevelId('custom-level')).toBe('custom-level');
  });

  it('counts and removes a tag from exams, candidates and technique tags', () => {
    const technique: Technique = { id: 't1', title: 'Technique', tags: ['tag1', 'tag2'], modification_date: '2026-01-01' };
    const event: ExamEvent = {
      id: 'event', location: 'Dojo', date: '2026-01-01', startTime: '09:00', archived: false,
      examinerIds: [], details: '', createdBy: 'user',
      exams: [{ id: 'exam', name: 'Test', level: 'tag1', kind: 'random', techniqueIds: ['t1'], randomConfig: { tag1: 2, tag2: 1 }, modification_date: '2026-01-01' }],
      candidates: [{ id: 'candidate', name: 'A', email: '', levels: ['tag1', 'tag2'], examinerIds: [], cancelled: false }],
      results: {}, modification_date: '2026-01-01',
    };

    expect(tagUsage([event], [technique], 'tag1')).toEqual({ exams: 1, candidates: 1, techniques: 1 });
    expect(removeTagFromEvents([event], 'tag1')[0]).toMatchObject({
      exams: [{ level: '', randomConfig: { tag2: 1 } }],
      candidates: [{ levels: ['tag2'] }],
    });
    expect(removeTagFromTechniques([technique], 'tag1')[0].tags).toEqual(['tag2']);
  });

  it('counts and removes a technique from exams and examiner results', () => {
    const resultEvaluation = {
      tasks: {
        t1: { passed: true, repeated: false, note: '', ratings: {} },
        t2: { passed: false, repeated: false, note: '', ratings: {} },
      },
      generalNote: '',
    };
    const event: ExamEvent = {
      id: 'event', location: 'Dojo', date: '2026-01-01', startTime: '09:00', archived: false,
      examinerIds: [], details: '', createdBy: 'user',
      exams: [{ id: 'exam', name: 'Test', level: '', kind: 'general', techniqueIds: ['t1', 't2'], modification_date: '2026-01-01' }],
      candidates: [{ id: 'candidate', name: 'A', email: '', levels: [], examinerIds: [], cancelled: false }],
      results: { exam: { candidate: { examiner: resultEvaluation } } },
      modification_date: '2026-01-01',
    };

    expect(techniqueUsage([event], 't1')).toEqual({ exams: 1, candidates: 1, techniques: 0 });
    expect(removeTechniqueFromEvents([event], 't1')[0]).toMatchObject({
      exams: [{ techniqueIds: ['t2'] }],
      results: { exam: { candidate: { examiner: { tasks: { t2: expect.any(Object) } } } } },
    });
    expect(removeTechniqueFromEvents([event], 't1')[0].results.exam.candidate.examiner.tasks).not.toHaveProperty('t1');
  });

  it('normalizes queued event and random configuration levels on load', () => {
    const event: ExamEvent = {
      id: 'event', location: 'Dojo', date: '2026-01-01', startTime: '09:00', archived: false,
      examinerIds: [], details: '', createdBy: 'user',
      exams: [{ id: 'exam', name: 'Test', level: '2', kind: 'random', techniqueIds: [], randomConfig: { '2': 1 }, modification_date: '2026-01-01' }],
      candidates: [{ id: 'candidate', name: 'A', email: '', levels: ['1', '3'], examinerIds: [], cancelled: false }],
      results: {}, modification_date: '2026-01-01',
    };
    const normalized = normalizeEventLevels(event);
    expect(normalized.exams[0].level).toBe('b0000000-0000-4000-8000-000000000002');
    expect(normalized.exams[0].randomConfig).toEqual({ 'b0000000-0000-4000-8000-000000000002': 1 });
    expect(normalized.candidates[0].levels).toEqual(['b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000003']);
    expect(sortLevels(['b0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000002'], [], 'de')).toEqual([
      'b0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000003',
    ]);
  });
});
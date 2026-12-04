import { describe, expect, it } from 'vitest';
import { createLegacyExport } from './legacyExport';
import type { ExamData, ExamEvent } from './types';

describe('createLegacyExport', () => {
  it('exports the local event data and master data in the versioned format', () => {
    const data: ExamData = {
      techniques: [{ id: 'technique-1', title: 'Technik', tags: [], modification_date: '2026-01-01T00:00:00.000Z' }],
      tags: [{ id: 'tag-1', title: 'Tag', isExamLevel: false, isGeneralTask: false, modification_date: '2026-01-01T00:00:00.000Z' }],
      examiners: [{ id: 'examiner-1', name: 'Prüfer', email: 'examiner@example.com', shortcode: 'PR', country: 'DE', details: '', permissions: [], blocked: false, modification_date: '2026-01-01T00:00:00.000Z' }],
      generalTasks: [],
    };
    const events: ExamEvent[] = [{
      id: 'event-1',
      location: 'Prüfungsort',
      date: '2026-01-02',
      startTime: '08:00',
      archived: false,
      examinerIds: ['examiner-1'],
      details: '',
      createdBy: 'examiner-1',
      exams: [],
      candidates: [],
      results: {},
      modification_date: '2026-01-02T03:04:05.000Z',
    }];
    const exportedAt = '2026-01-02T03:04:05.000Z';

    expect(createLegacyExport(data, events, exportedAt)).toEqual({
      version: 1,
      exportedAt,
      events,
      techniques: data.techniques,
      tags: data.tags,
      examiners: data.examiners,
    });
  });
});
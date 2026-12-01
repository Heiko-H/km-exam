import type { ExamData, ExamEvent } from './types';

export interface LegacyExport {
  version: 1;
  exportedAt: string;
  events: ExamEvent[];
  techniques: ExamData['techniques'];
  tags: ExamData['tags'];
  examiners: ExamData['examiners'];
}

export function createLegacyExport(data: ExamData, events: ExamEvent[], exportedAt = new Date().toISOString()): LegacyExport {
  return {
    version: 1,
    exportedAt,
    events,
    techniques: data.techniques,
    tags: data.tags,
    examiners: data.examiners,
  };
}
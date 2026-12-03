import type { ExamEvent } from '../lib/types';
import { localDateString } from '../lib/random';

export function createEmptyEvent(examinerId: string): ExamEvent {
  return { id: crypto.randomUUID(), location: '', date: localDateString(), startTime: '09:00', archived: false, examinerIds: [examinerId], details: '', createdBy: examinerId, exams: [], candidates: [], results: {}, modification_date: new Date().toISOString() };
}

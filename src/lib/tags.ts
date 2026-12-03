import type { ExamEvent, Language, Level, Tag, Technique } from './types';

export const LEGACY_LEVEL_IDS: Readonly<Record<string, Level>> = {
  '1': 'b0000000-0000-4000-8000-000000000001',
  '2': 'b0000000-0000-4000-8000-000000000002',
  '3': 'b0000000-0000-4000-8000-000000000003',
  '4': 'b0000000-0000-4000-8000-000000000004',
  '5': 'b0000000-0000-4000-8000-000000000005',
};

export function legacyLevelId(value: string | number): Level {
  const legacy = String(value).match(/^(?:level-)?([1-5])$/)?.[1];
  return legacy ? LEGACY_LEVEL_IDS[legacy] : String(value);
}

export function normalizeEventLevels(event: ExamEvent): ExamEvent {
  return {
    ...event,
    exams: event.exams.map((exam) => ({
      ...exam,
      level: legacyLevelId(exam.level),
      ...(exam.randomConfig ? { randomConfig: Object.fromEntries(Object.entries(exam.randomConfig).map(([level, count]) => [legacyLevelId(level), count])) } : {}),
    })),
    candidates: event.candidates.map((candidate) => ({ ...candidate, levels: candidate.levels.map(legacyLevelId) })),
  };
}

export interface ItemUsage {
  exams: number;
  candidates: number;
  techniques: number;
}

export function techniqueUsage(events: readonly ExamEvent[], techniqueId: string): ItemUsage {
  let exams = 0;
  const candidates = new Set<string>();
  for (const event of events) {
    const examsUsingTechnique = event.exams.filter((exam) => exam.techniqueIds.includes(techniqueId));
    exams += examsUsingTechnique.length;
    for (const candidate of event.candidates) {
      const hasResult = Object.values(event.results).some((byCandidate) => (
        Boolean(byCandidate[candidate.id]) && Object.values(byCandidate[candidate.id]).some((evaluation) => techniqueId in evaluation.tasks)
      ));
      const assignedToExam = examsUsingTechnique.some((exam) => {
        const configuredLevels = Object.entries(exam.randomConfig ?? {}).filter(([, count]) => count > 0).map(([level]) => level);
        const levels = configuredLevels.length ? configuredLevels : exam.level ? [exam.level] : null;
        return levels ? candidate.levels.some((level) => levels.includes(level)) : true;
      });
      if (hasResult || assignedToExam) candidates.add(`${event.id}:${candidate.id}`);
    }
    for (const byCandidate of Object.values(event.results)) {
      for (const [candidateId, byExaminer] of Object.entries(byCandidate)) {
        if (Object.values(byExaminer).some((evaluation) => techniqueId in evaluation.tasks)) {
          candidates.add(`${event.id}:${candidateId}`);
        }
      }
    }
  }
  return { exams, candidates: candidates.size, techniques: 0 };
}

export function tagUsage(events: readonly ExamEvent[], techniques: readonly Technique[], tagId: string): ItemUsage {
  return {
    exams: events.reduce((count, event) => count + event.exams.filter((exam) => exam.level === tagId || tagId in (exam.randomConfig ?? {})).length, 0),
    candidates: new Set(events.flatMap((event) => event.candidates.filter((candidate) => candidate.levels.includes(tagId)).map((candidate) => candidate.id))).size,
    techniques: techniques.filter((technique) => technique.tags.includes(tagId)).length,
  };
}

export function removeTechniqueFromEvents(events: readonly ExamEvent[], techniqueId: string): ExamEvent[] {
  return events.map((event) => ({
    ...event,
    exams: event.exams.map((exam) => ({ ...exam, techniqueIds: exam.techniqueIds.filter((id) => id !== techniqueId) })),
    results: Object.fromEntries(Object.entries(event.results).map(([examId, byCandidate]) => [examId, Object.fromEntries(Object.entries(byCandidate).map(([candidateId, byExaminer]) => [
      candidateId,
      Object.fromEntries(Object.entries(byExaminer).map(([examinerId, evaluation]) => {
        const tasks = { ...evaluation.tasks };
        delete tasks[techniqueId];
        return [examinerId, { ...evaluation, tasks }];
      })),
    ]))])),
  }));
}

export function removeTagFromEvents(events: readonly ExamEvent[], tagId: string): ExamEvent[] {
  return events.map((event) => ({
    ...event,
    exams: event.exams.map((exam) => {
      if (!exam.randomConfig || !(tagId in exam.randomConfig)) return { ...exam, level: exam.level === tagId ? '' : exam.level };
      const randomConfig = { ...exam.randomConfig };
      delete randomConfig[tagId];
      return { ...exam, level: exam.level === tagId ? '' : exam.level, randomConfig: Object.keys(randomConfig).length ? randomConfig : undefined };
    }),
    candidates: event.candidates.map((candidate) => ({ ...candidate, levels: candidate.levels.filter((level) => level !== tagId) })),
  }));
}

export function removeTagFromTechniques(techniques: readonly Technique[], tagId: string): Technique[] {
  return techniques.map((technique) => ({ ...technique, tags: technique.tags.filter((id) => id !== tagId) }));
}

export function tagTitle(tag: Tag, language: Language): string {
  return language === 'de' ? tag.title : tag.translations?.[language]?.title || tag.title;
}

export function examLevelTags(tags: readonly Tag[], language: Language): Tag[] {
  const collator = new Intl.Collator(language, { numeric: true, sensitivity: 'base' });
  return tags.filter((tag) => tag.isExamLevel).sort((left, right) => collator.compare(tagTitle(left, language), tagTitle(right, language)));
}

export function isGeneralTask(technique: { tags: readonly string[] }, tags: readonly Tag[]): boolean {
  const generalTaskIds = new Set(tags.filter((tag) => tag.isGeneralTask).map((tag) => tag.id));
  return technique.tags.some((id) => generalTaskIds.has(id));
}

export function hasLevel(technique: { tags: readonly string[] }, level: Level): boolean {
  return technique.tags.includes(level);
}

export function sortLevels(levels: readonly Level[], tags: readonly Tag[], language: Language): Level[] {
  const byId = new Map(tags.map((tag) => [tag.id, tag]));
  const collator = new Intl.Collator(language, { numeric: true, sensitivity: 'base' });
  return [...new Set(levels)].sort((left, right) => collator.compare(
    byId.has(left) ? tagTitle(byId.get(left)!, language) : left,
    byId.has(right) ? tagTitle(byId.get(right)!, language) : right,
  ));
}
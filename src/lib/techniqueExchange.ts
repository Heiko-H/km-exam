import type { Language, LanguageStatus, LanguageStatusMap, Tag, Technique, TranslationLanguage } from './types';

const languages: readonly Language[] = ['de', 'en', 'fr', 'it', 'es'];
const translationLanguages: readonly TranslationLanguage[] = ['en', 'fr', 'it', 'es'];

type ExportContent = { title: string; teaser: string; details: string };
type ExportTagContent = { title: string };
type LegacyTranslationContent = { title?: string; text?: string; teaser?: string; details?: string };
type ExportLanguageStatus = { updatedAt: string | null; needsUpdate: boolean };
type ExportTechnique = Pick<Technique, 'id' | 'title'> & {
  teaser: string;
  details: string;
  translations: Record<TranslationLanguage, ExportContent>;
  languageStatus: Record<Language, ExportLanguageStatus>;
};
type ExportTag = Pick<Tag, 'id' | 'title'> & {
  translations: Partial<Record<TranslationLanguage, ExportTagContent>>;
  languageStatus: Record<Language, ExportLanguageStatus>;
};

export interface TechniqueExport {
  version: 1;
  exportedAt: string;
  techniques: ExportTechnique[];
}

export interface TagExport {
  version: 1;
  exportedAt: string;
  tags: ExportTag[];
}

export interface TechniqueImportResult {
  techniques: Technique[];
  updated: number;
  skipped: number;
}

export interface TagImportResult {
  tags: Tag[];
  updated: number;
  skipped: number;
}

export function createTechniqueExport(techniques: readonly Technique[], exportedAt = new Date().toISOString()): TechniqueExport {
  return {
    version: 1,
    exportedAt,
    techniques: techniques.map((technique) => {
      const { translations, languageStatus, text: legacyText } = structuredClone(technique as Technique & { text?: string });
      return {
        id: technique.id,
        title: technique.title || legacyText || '',
        teaser: technique.teaser ?? '',
        details: technique.details ?? '',
        translations: Object.fromEntries(translationLanguages.map((language) => {
          const legacyTranslations = translations as unknown as Partial<Record<TranslationLanguage, LegacyTranslationContent>> | undefined;
          const translation = legacyTranslations?.[language];
          return [language, {
            title: translation?.title ?? translation?.text ?? '',
            teaser: translation?.teaser ?? '',
            details: translation?.details ?? '',
          }];
        })) as Record<TranslationLanguage, ExportContent>,
        languageStatus: Object.fromEntries(languages.map((language) => [language, {
          updatedAt: languageStatus?.[language]?.updatedAt ?? null,
          needsUpdate: languageStatus?.[language]?.needsUpdate ?? false,
        }])) as Record<Language, ExportLanguageStatus>,
      };
    }),
  };
}

export function createTagExport(tags: readonly Tag[], exportedAt = new Date().toISOString()): TagExport {
  return {
    version: 1,
    exportedAt,
    tags: tags.map((tag) => {
      const legacyTag = tag as Tag & { text?: string };
      return {
        id: tag.id,
        title: tag.title || legacyTag.text || '',
        translations: Object.fromEntries(translationLanguages.map((language) => {
          const legacyTranslations = tag.translations as unknown as Partial<Record<TranslationLanguage, LegacyTranslationContent>> | undefined;
          const translation = legacyTranslations?.[language];
          return [language, { title: translation?.title ?? translation?.text ?? '' }];
        })) as Record<TranslationLanguage, ExportTagContent>,
        languageStatus: Object.fromEntries(languages.map((language) => [language, {
          updatedAt: tag.languageStatus?.[language]?.updatedAt ?? null,
          needsUpdate: tag.languageStatus?.[language]?.needsUpdate ?? false,
        }])) as Record<Language, ExportLanguageStatus>,
      };
    }),
  };
}

function parseJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    throw new Error('invalid_json');
  }
}

function normalizeStatus(value: unknown): Record<Language, ExportLanguageStatus> {
  const status = value && typeof value === 'object' ? value as Partial<Record<Language, Partial<ExportLanguageStatus>>> : {};
  return Object.fromEntries(languages.map((language) => {
    const updatedAt = status[language]?.updatedAt;
    const needsUpdate = status[language]?.needsUpdate;
    if (updatedAt !== undefined && updatedAt !== null && (typeof updatedAt !== 'string' || Number.isNaN(Date.parse(updatedAt)))) throw new Error('invalid_format');
    if (needsUpdate !== undefined && typeof needsUpdate !== 'boolean') throw new Error('invalid_format');
    return [language, { updatedAt: updatedAt ?? null, needsUpdate: needsUpdate ?? false }];
  })) as Record<Language, ExportLanguageStatus>;
}

function parseTranslations(value: unknown, includeTechniqueFields: true): Record<TranslationLanguage, ExportContent>;
function parseTranslations(value: unknown, includeTechniqueFields: false): Record<TranslationLanguage, ExportTagContent>;
function parseTranslations(value: unknown, includeTechniqueFields: boolean): Record<TranslationLanguage, ExportContent> | Record<TranslationLanguage, ExportTagContent> {
  if (value !== undefined && (!value || typeof value !== 'object' || Array.isArray(value))) throw new Error('invalid_format');
  const translations = value && typeof value === 'object' ? value as Partial<Record<TranslationLanguage, LegacyTranslationContent>> : {};
  return Object.fromEntries(translationLanguages.map((language) => {
    const content = translations[language];
    if (content !== undefined && (!content || typeof content !== 'object' || Array.isArray(content))) throw new Error('invalid_format');
    const title = content?.title ?? content?.text ?? '';
    if (typeof title !== 'string') throw new Error('invalid_format');
    if (!includeTechniqueFields) return [language, { title }];
    const teaser = content?.teaser ?? '';
    const details = content?.details ?? '';
    if (typeof teaser !== 'string' || typeof details !== 'string') throw new Error('invalid_format');
    return [language, { title, teaser, details }];
  })) as Record<TranslationLanguage, ExportContent> | Record<TranslationLanguage, ExportTagContent>;
}

function parseExport(value: unknown): TechniqueExport {
  const parsed = parseJson(value);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as { techniques?: unknown }).techniques)) {
    throw new Error('invalid_format');
  }

  const techniques = (parsed as { techniques: unknown[] }).techniques;
  const normalized = techniques.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('invalid_format');
    const technique = item as Partial<Technique> & { text?: string };
    if (typeof technique.id !== 'string'
      || !(typeof technique.title === 'string' || typeof technique.text === 'string')
      || (technique.teaser !== undefined && typeof technique.teaser !== 'string')
      || (technique.details !== undefined && typeof technique.details !== 'string')) {
      throw new Error('invalid_format');
    }
    return {
      id: technique.id,
      title: technique.title ?? technique.text ?? '',
      teaser: technique.teaser ?? '',
      details: technique.details ?? '',
      translations: parseTranslations(technique.translations, true),
      languageStatus: normalizeStatus(technique.languageStatus),
    } as ExportTechnique;
  });
  return { ...(parsed as Omit<TechniqueExport, 'techniques'>), techniques: normalized };
}

function parseTagExport(value: unknown): TagExport {
  const parsed = parseJson(value);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as { tags?: unknown }).tags)) throw new Error('invalid_format');
  const tags = (parsed as { tags: unknown[] }).tags.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('invalid_format');
    const tag = item as Partial<Tag> & { text?: string };
    if (typeof tag.id !== 'string' || !(typeof tag.title === 'string' || typeof tag.text === 'string')) throw new Error('invalid_format');
    return {
      id: tag.id,
      title: tag.title ?? tag.text ?? '',
      translations: parseTranslations(tag.translations, false),
      languageStatus: normalizeStatus(tag.languageStatus),
    } as ExportTag;
  });
  return { ...(parsed as Omit<TagExport, 'tags'>), tags };
}

type LanguageVersion = {
  languageStatus?: Partial<Record<Language, { updatedAt?: string | null; needsUpdate?: boolean }>>;
  modification_date?: string;
};

function languageTimestamp(item: LanguageVersion, language: Language): string | undefined {
  return item.languageStatus?.[language]?.updatedAt || item.modification_date;
}

function isNewer(incoming: LanguageVersion, current: LanguageVersion, language: Language): boolean {
  const nextTimestamp = languageTimestamp(incoming, language);
  const currentTimestamp = languageTimestamp(current, language);
  return Boolean(nextTimestamp && (!currentTimestamp || Date.parse(nextTimestamp) > Date.parse(currentTimestamp)));
}

function withStatus(item: LanguageVersion, language: Language, incoming: LanguageVersion): LanguageStatusMap {
  const status: LanguageStatus = {
    ...(languageTimestamp(incoming, language) ? { updatedAt: languageTimestamp(incoming, language) } : {}),
    needsUpdate: incoming.languageStatus?.[language]?.needsUpdate ?? false,
  };
  return { ...item.languageStatus, [language]: status } as LanguageStatusMap;
}

export function applyTechniqueImport(currentTechniques: Technique[], value: unknown): TechniqueImportResult {
  const incoming = parseExport(value);
  const incomingById = new Map(incoming.techniques.map((technique) => [technique.id, technique]));
  let updated = 0;
  let skipped = 0;
  const techniques = currentTechniques.map((current) => {
    const source = incomingById.get(current.id);
    if (!source) return current;

    let next = current;
    let changed = false;
    for (const language of languages) {
      if (!isNewer(source, current, language)) continue;
      changed = true;
      if (language === 'de') {
        next = {
          ...next,
          title: source.title,
          teaser: source.teaser || undefined,
          details: source.details || undefined,
        };
      } else {
        const translation = source.translations?.[language];
        const translations = { ...next.translations };
        if (translation) translations[language] = structuredClone(translation);
        else delete translations[language];
        next = { ...next, translations };
      }
      next = { ...next, languageStatus: withStatus(next, language, source) };
    }
    if (!changed) return current;

    const latestTimestamp = languages
      .map((language) => next.languageStatus?.[language]?.updatedAt)
      .filter((timestamp): timestamp is string => Boolean(timestamp))
      .sort((left, right) => Date.parse(right) - Date.parse(left))[0];
    updated += 1;
    return { ...next, modification_date: latestTimestamp ?? next.modification_date };
  });

  const knownIds = new Set(currentTechniques.map((technique) => technique.id));
  skipped = incoming.techniques.filter((technique) => !knownIds.has(technique.id)).length;
  return { techniques, updated, skipped };
}

export function applyTagImport(currentTags: Tag[], value: unknown): TagImportResult {
  const incoming = parseTagExport(value);
  const incomingById = new Map(incoming.tags.map((tag) => [tag.id, tag]));
  let updated = 0;
  const tags = currentTags.map((current) => {
    const source = incomingById.get(current.id);
    if (!source) return current;

    let next = current;
    let changed = false;
    for (const language of languages) {
      if (!isNewer(source, current, language)) continue;
      changed = true;
      if (language === 'de') {
        next = { ...next, title: source.title };
      } else {
        const translation = source.translations?.[language];
        const translations = { ...next.translations };
        if (translation) translations[language] = structuredClone(translation);
        else delete translations[language];
        next = { ...next, translations };
      }
      next = { ...next, languageStatus: withStatus(next, language, source) };
    }
    if (!changed) return current;

    const latestTimestamp = languages
      .map((language) => next.languageStatus?.[language]?.updatedAt)
      .filter((timestamp): timestamp is string => Boolean(timestamp))
      .sort((left, right) => Date.parse(right) - Date.parse(left))[0];
    updated += 1;
    return { ...next, modification_date: latestTimestamp ?? next.modification_date };
  });

  const knownIds = new Set(currentTags.map((tag) => tag.id));
  const skipped = incoming.tags.filter((tag) => !knownIds.has(tag.id)).length;
  return { tags, updated, skipped };
}
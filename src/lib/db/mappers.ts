import type { Category, Examiner, Tag, Technique, TranslationLanguage, Translations } from '../types';

export interface TechniqueRow {
  id: string;
  category: string;
  title: string;
  teaser: string | null;
  details_html: string | null;
  modification_date: string;
}

export interface TechniqueTranslationRow {
  technique_id: string;
  language: string;
  title: string;
  teaser: string | null;
  details_html: string | null;
}

export interface TagRow {
  id: string;
  title: string;
  modification_date: string;
}

export interface TagTranslationRow {
  tag_id: string;
  language: string;
  title: string;
}

export interface ExaminerRow {
  id: string;
  user_id?: string | null;
  name: string;
  email: string;
  shortcode: string;
  country: string;
  details: string | null;
  is_admin: boolean;
  modification_date: string;
}

const translationLanguages: readonly TranslationLanguage[] = ['en', 'fr', 'it', 'es'];

function isTranslationLanguage(value: string): value is TranslationLanguage {
  return (translationLanguages as readonly string[]).includes(value);
}

/** Converts date-only values and Postgres timestamps into comparable ISO strings. */
export function normalizeDate(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T00:00:00.000Z`;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
}

export function techniqueFromRows(row: TechniqueRow, translations: TechniqueTranslationRow[], tagIds: string[]): Technique {
  const mapped: Translations = {};
  for (const translation of translations) {
    if (translation.technique_id !== row.id || !isTranslationLanguage(translation.language)) continue;
    mapped[translation.language] = {
      title: translation.title,
      ...(translation.teaser ? { teaser: translation.teaser } : {}),
      ...(translation.details_html ? { details: translation.details_html } : {}),
    };
  }
  return {
    id: row.id,
    category: row.category as Category,
    title: row.title,
    text: row.title,
    ...(row.teaser ? { teaser: row.teaser } : {}),
    ...(row.details_html ? { details: row.details_html } : {}),
    tags: tagIds,
    translations: mapped,
    modification_date: normalizeDate(row.modification_date),
  };
}

export function techniqueToRows(item: Technique): { technique: TechniqueRow; translations: TechniqueTranslationRow[]; tagIds: string[] } {
  return {
    technique: {
      id: item.id,
      category: item.category,
      title: item.title || item.text,
      teaser: item.teaser ?? null,
      details_html: item.details ?? null,
      modification_date: normalizeDate(item.modification_date),
    },
    translations: Object.entries(item.translations ?? {}).flatMap(([language, content]) => (
      isTranslationLanguage(language) && content && (content.title || content.text)
        ? [{ technique_id: item.id, language, title: (content.title || content.text) as string, teaser: content.teaser ?? null, details_html: content.details ?? null }]
        : []
    )),
    tagIds: [...item.tags],
  };
}

export function tagFromRows(row: TagRow, translations: TagTranslationRow[]): Tag {
  const mapped: Translations = {};
  for (const translation of translations) {
    if (translation.tag_id !== row.id || !isTranslationLanguage(translation.language)) continue;
    mapped[translation.language] = { title: translation.title, text: translation.title };
  }
  return { id: row.id, title: row.title, text: row.title, translations: mapped, modification_date: normalizeDate(row.modification_date) };
}

export function tagToRows(tag: Tag): { tag: TagRow; translations: TagTranslationRow[] } {
  return {
    tag: { id: tag.id, title: tag.title || tag.text, modification_date: normalizeDate(tag.modification_date) },
    translations: Object.entries(tag.translations ?? {}).flatMap(([language, content]) => (
      isTranslationLanguage(language) && content && (content.title || content.text)
        ? [{ tag_id: tag.id, language, title: (content.title || content.text) as string }]
        : []
    )),
  };
}

export function examinerFromRow(row: ExaminerRow): Examiner {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    shortcode: row.shortcode,
    country: row.country,
    details: row.details ?? '',
    is_admin: row.is_admin,
    modification_date: normalizeDate(row.modification_date),
  };
}

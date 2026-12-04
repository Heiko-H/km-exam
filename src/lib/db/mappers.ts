import type { LanguageStatusMap, Profile, Tag, Technique, TranslationLanguage, Translations } from '../types';
import { expandPermissions } from '../../../supabase/functions/admin-users/rules.ts';

export interface TechniqueRow {
  id: string;
  title: string;
  teaser: string | null;
  details_html: string | null;
  modification_date: string;
  de_updated_at: string;
  de_needs_update: boolean;
}

export interface TechniqueTranslationRow {
  technique_id: string;
  language: string;
  title: string;
  teaser: string | null;
  details_html: string | null;
  updated_at: string;
  needs_update: boolean;
}

export interface TagRow {
  id: string;
  title: string;
  is_exam_level: boolean;
  is_general_task: boolean;
  modification_date: string;
  de_updated_at: string;
  de_needs_update: boolean;
}

export interface TagTranslationRow {
  tag_id: string;
  language: string;
  title: string;
  updated_at: string;
  needs_update: boolean;
}


export interface ProfileRow {
  id: string;
  name: string;
  email: string;
  shortcode: string;
  country: string;
  details: string | null;
  blocked: boolean;
  modification_date: string;
}

export interface PermissionRows {
  userPermissions: Array<{ user_id: string; permission: string }>;
  userRoles: Array<{ user_id: string; role_id: string }>;
  rolePermissions: Array<{ role_id: string; permission: string }>;
}

const translationLanguages: readonly TranslationLanguage[] = ['en', 'fr', 'it', 'es'];

function isTranslationLanguage(value: string): value is TranslationLanguage {
  return (translationLanguages as readonly string[]).includes(value);
}

function normalizedStatus(updatedAt: string | undefined, needsUpdate: boolean): { updatedAt?: string; needsUpdate: boolean } {
  return { ...(updatedAt ? { updatedAt: normalizeDate(updatedAt) } : {}), needsUpdate };
}

/** Converts date-only values and Postgres timestamps into comparable ISO strings. */
export function normalizeDate(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T00:00:00.000Z`;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
}

export function techniqueFromRows(row: TechniqueRow, translations: TechniqueTranslationRow[], tagIds: string[]): Technique {
  const mapped: Translations = {};
  const languageStatus: LanguageStatusMap = {
    de: normalizedStatus(row.de_updated_at ?? row.modification_date, row.de_needs_update ?? false),
  };
  for (const translation of translations) {
    if (translation.technique_id !== row.id || !isTranslationLanguage(translation.language)) continue;
    mapped[translation.language] = {
      title: translation.title,
      ...(translation.teaser ? { teaser: translation.teaser } : {}),
      ...(translation.details_html ? { details: translation.details_html } : {}),
    };
    languageStatus[translation.language] = normalizedStatus(translation.updated_at, translation.needs_update);
  }
  return {
    id: row.id,
    title: row.title,
    ...(row.teaser ? { teaser: row.teaser } : {}),
    ...(row.details_html ? { details: row.details_html } : {}),
    tags: tagIds,
    translations: mapped,
    languageStatus,
    modification_date: normalizeDate(row.modification_date),
  };
}

export function techniqueToRows(item: Technique): { technique: TechniqueRow; translations: TechniqueTranslationRow[]; tagIds: string[] } {
  return {
    technique: {
      id: item.id,
      title: item.title,
      teaser: item.teaser ?? null,
      details_html: item.details ?? null,
      modification_date: normalizeDate(item.modification_date),
      de_updated_at: normalizeDate(item.languageStatus?.de?.updatedAt ?? item.modification_date),
      de_needs_update: item.languageStatus?.de?.needsUpdate ?? false,
    },
    translations: Object.entries(item.translations ?? {}).flatMap(([language, content]) => (
      isTranslationLanguage(language) && content && content.title
        ? [{
          technique_id: item.id,
          language,
          title: content.title,
          teaser: content.teaser ?? null,
          details_html: content.details ?? null,
          updated_at: normalizeDate(item.languageStatus?.[language]?.updatedAt ?? item.modification_date),
          needs_update: item.languageStatus?.[language]?.needsUpdate ?? false,
        }]
        : []
    )),
    tagIds: [...item.tags],
  };
}

export function tagFromRows(row: TagRow, translations: TagTranslationRow[]): Tag {
  const mapped: Translations = {};
  const languageStatus: LanguageStatusMap = {
    de: normalizedStatus(row.de_updated_at ?? row.modification_date, row.de_needs_update ?? false),
  };
  for (const translation of translations) {
    if (translation.tag_id !== row.id || !isTranslationLanguage(translation.language)) continue;
    mapped[translation.language] = { title: translation.title };
    languageStatus[translation.language] = normalizedStatus(translation.updated_at, translation.needs_update);
  }
  return {
    id: row.id,
    title: row.title,
    isExamLevel: row.is_exam_level,
    isGeneralTask: row.is_general_task,
    translations: mapped,
    languageStatus,
    modification_date: normalizeDate(row.modification_date),
  };
}

export function tagToRows(tag: Tag): { tag: TagRow; translations: TagTranslationRow[] } {
  return {
    tag: {
      id: tag.id,
      title: tag.title,
      is_exam_level: tag.isExamLevel,
      is_general_task: tag.isGeneralTask,
      modification_date: normalizeDate(tag.modification_date),
      de_updated_at: normalizeDate(tag.languageStatus?.de?.updatedAt ?? tag.modification_date),
      de_needs_update: tag.languageStatus?.de?.needsUpdate ?? false,
    },
    translations: Object.entries(tag.translations ?? {}).flatMap(([language, content]) => (
      isTranslationLanguage(language) && content && content.title
        ? [{
          tag_id: tag.id,
          language,
          title: content.title,
          updated_at: normalizeDate(tag.languageStatus?.[language]?.updatedAt ?? tag.modification_date),
          needs_update: tag.languageStatus?.[language]?.needsUpdate ?? false,
        }]
        : []
    )),
  };
}

/** Direct permissions of a user (without role permissions and implications). */
export function directPermissions(userId: string, rows: Pick<PermissionRows, 'userPermissions'>): string[] {
  return rows.userPermissions.filter((row) => row.user_id === userId).map((row) => row.permission);
}

export function roleIdsOf(userId: string, rows: Pick<PermissionRows, 'userRoles'>): string[] {
  return rows.userRoles.filter((row) => row.user_id === userId).map((row) => row.role_id);
}

/** Same rules as public.effective_permissions(): direct ∪ roles, then implications. */
export function effectivePermissions(userId: string, rows: PermissionRows): string[] {
  const roleIds = new Set(roleIdsOf(userId, rows));
  return expandPermissions([
    ...directPermissions(userId, rows),
    ...rows.rolePermissions.filter((row) => roleIds.has(row.role_id)).map((row) => row.permission),
  ]);
}

export function profileFromRow(row: ProfileRow, permissions: string[] = []): Profile {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    shortcode: row.shortcode,
    country: row.country,
    details: row.details ?? '',
    permissions: row.blocked ? [] : permissions,
    blocked: row.blocked ?? false,
    modification_date: normalizeDate(row.modification_date),
  };
}

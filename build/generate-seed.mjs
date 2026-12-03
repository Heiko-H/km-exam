import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function sqlLiteral(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number') return String(value);
  if (typeof value !== 'string') throw new TypeError(`Unsupported SQL value: ${typeof value}`);
  return `'${value.replaceAll("'", "''")}'`;
}

function timestamp(value) {
  if (typeof value !== 'string') return value;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00.000Z` : value;
}

function insert(table, columns, rows, conflict) {
  if (rows.length === 0) return '';
  const values = rows.map((row) => `(${row.map(sqlLiteral).join(', ')})`).join(',\n  ');
  return `insert into public.${table} (${columns.join(', ')}) values\n  ${values}\non conflict (${conflict.key}) ${conflict.action};`;
}

export const PERMISSIONS = [
  'is_admin',
  'read_techniques',
  'write_techniques',
  'write_tags',
  'participate_exams',
  'create_exams',
  'read_news',
  'write_news',
  'read_events',
  'write_events',
  'edit_users',
];

const PERMISSION_SORT = {
  is_admin: 0,
  read_techniques: 10,
  write_techniques: 11,
  write_tags: 12,
  participate_exams: 20,
  create_exams: 21,
  read_news: 30,
  write_news: 31,
  read_events: 40,
  write_events: 41,
  edit_users: 50,
};

export const DEFAULT_ROLE_ID = 'a0000000-0000-4000-8000-000000000001';

const SYSTEM_TAGS = [
  ...[1, 2, 3, 4, 5].map((level) => ({
    id: `b0000000-0000-4000-8000-${String(level).padStart(12, '0')}`,
    title: `Stufe ${level}`,
    isExamLevel: true,
    isGeneralTask: false,
  })),
  { id: 'b0000000-0000-4000-8000-000000000006', title: 'Allgemeine Aufgabe', isExamLevel: false, isGeneralTask: true },
];


// The default role is only created once; later edits in the app are never overwritten.
function permissionStatements() {
  const readPermissions = PERMISSIONS.filter((code) => code.startsWith('read_'));
  return [
    insert('permissions', ['code', 'sort'], PERMISSIONS.map((code) => [code, PERMISSION_SORT[code]]), {
      key: 'code',
      action: 'do update set sort = excluded.sort',
    }),
    `insert into public.roles (id, name, description, is_default, modification_date) values\n  (${sqlLiteral(DEFAULT_ROLE_ID)}, 'Leser', 'Alle Leserechte', TRUE, now())\non conflict do nothing;`,
    `insert into public.role_permissions (role_id, permission)\nselect ${sqlLiteral(DEFAULT_ROLE_ID)}, code from (values ${readPermissions.map((code) => `(${sqlLiteral(code)})`).join(', ')}) as defaults(code)\nwhere not exists (select 1 from public.role_permissions where role_id = ${sqlLiteral(DEFAULT_ROLE_ID)});`,
  ];
}

function categoryTagId(category) {
  if (category === 'general') return 'b0000000-0000-4000-8000-000000000006';
  const level = /^level-([1-5])$/.exec(category ?? '')?.[1];
  return level ? `b0000000-0000-4000-8000-${level.padStart(12, '0')}` : undefined;
}

// Legacy data may still contain a category; it is converted into the matching system tag.
function normalizeTechniques(techniques) {
  return techniques.map(({ category, ...technique }) => ({
    ...technique,
    tags: [...new Set([...(technique.tags ?? []), categoryTagId(category)].filter(Boolean))],
  }));
}

/**
 * @typedef {{ id: string, title: string, teaser?: string | null, details?: string | null, modification_date?: string, tags?: string[], translations?: Record<string, { title?: string, teaser?: string, details?: string }>, category?: string }} SeedTechnique
 * @typedef {{ id: string, title: string, modification_date?: string, isExamLevel?: boolean, isGeneralTask?: boolean, translations?: Record<string, { title?: string }> }} SeedTag
 */

// Profiles are not seeded: they are created from Supabase Auth users by a database trigger.
/** @param {{ techniques?: SeedTechnique[], tags?: SeedTag[] }} data */
export function generateSeedSql({ techniques: rawTechniques = [], tags = [] }) {
  const techniques = normalizeTechniques(rawTechniques);
  const statements = ['-- Generated from data/*.json by pnpm db:seed:generate.', 'begin;', ...permissionStatements()];

  statements.push(insert('techniques', [
    'id', 'title', 'teaser', 'details_html', 'modification_date',
  ], techniques.map((item) => [
    item.id, item.title, item.teaser, item.details, timestamp(item.modification_date),
  ]), {
    key: 'id',
    action: 'do update set title = excluded.title, teaser = excluded.teaser, details_html = excluded.details_html, modification_date = excluded.modification_date where excluded.modification_date > public.techniques.modification_date',
  }));

  statements.push(insert('technique_translations', [
    'technique_id', 'language', 'title', 'teaser', 'details_html',
  ], techniques.flatMap((item) => Object.entries(item.translations ?? {}).map(([language, content]) => [
    item.id, language, content.title ?? item.title, content.teaser, content.details,
  ])), {
    key: 'technique_id, language',
    action: 'do update set title = excluded.title, teaser = excluded.teaser, details_html = excluded.details_html',
  }));

  statements.push(insert('tags', ['id', 'title', 'modification_date', 'is_exam_level', 'is_general_task'], tags.map((tag) => [
    tag.id, tag.title, timestamp(tag.modification_date), Boolean(tag.isExamLevel), Boolean(tag.isGeneralTask),
  ]), {
    key: 'id',
    action: 'do update set title = excluded.title, modification_date = excluded.modification_date where excluded.modification_date > public.tags.modification_date',
  }));

  statements.push(insert('tags', ['id', 'title', 'modification_date', 'is_exam_level', 'is_general_task'], SYSTEM_TAGS.map((tag) => [
    tag.id, tag.title, '2026-11-26T00:00:00.000Z', tag.isExamLevel, tag.isGeneralTask,
  ]), {
    key: 'id',
    action: 'do nothing',
  }));

  statements.push(insert('tag_translations', ['tag_id', 'language', 'title'], tags.flatMap((tag) => (
    Object.entries(tag.translations ?? {}).map(([language, content]) => [tag.id, language, content.title ?? tag.title])
  )), {
    key: 'tag_id, language',
    action: 'do update set title = excluded.title',
  }));

  statements.push(insert('technique_tags', ['technique_id', 'tag_id'], techniques.flatMap((item) => (
    [...new Set(item.tags ?? [])].map((tagId) => [item.id, tagId])
  )), {
    key: 'technique_id, tag_id',
    action: 'do nothing',
  }));

  return `${statements.filter(Boolean).join('\n\n')}\n\ncommit;\n`;
}

function readData(name) {
  const path = resolve(root, 'data', name);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
}

export function writeSeed() {
  const seed = generateSeedSql({
    techniques: readData('techniques.json'),
    tags: readData('tags.json'),
  });
  const target = resolve(root, 'supabase', 'seed.sql');
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, seed, 'utf8');
  console.log(`Wrote ${target}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeSeed();
}
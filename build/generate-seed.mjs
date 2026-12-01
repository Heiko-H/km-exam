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

// Examiners are not seeded: their profiles are created from Supabase Auth users by a database trigger.
export function generateSeedSql({ techniques = [], tags = [] }) {
  const statements = ['-- Generated from data/*.json by pnpm db:seed:generate.', 'begin;'];

  statements.push(insert('techniques', [
    'id', 'category', 'title', 'teaser', 'details_html', 'modification_date',
  ], techniques.map((item) => [
    item.id, item.category, item.title, item.teaser, item.details ?? item.text, timestamp(item.modification_date),
  ]), {
    key: 'id',
    action: 'do update set category = excluded.category, title = excluded.title, teaser = excluded.teaser, details_html = excluded.details_html, modification_date = excluded.modification_date where excluded.modification_date > public.techniques.modification_date',
  }));

  statements.push(insert('technique_translations', [
    'technique_id', 'language', 'title', 'teaser', 'details_html',
  ], techniques.flatMap((item) => Object.entries(item.translations ?? {}).map(([language, content]) => [
    item.id, language, content.title ?? item.title, content.teaser, content.details ?? content.text,
  ])), {
    key: 'technique_id, language',
    action: 'do update set title = excluded.title, teaser = excluded.teaser, details_html = excluded.details_html',
  }));

  statements.push(insert('tags', ['id', 'title', 'modification_date'], tags.map((tag) => [
    tag.id, tag.title, timestamp(tag.modification_date),
  ]), {
    key: 'id',
    action: 'do update set title = excluded.title, modification_date = excluded.modification_date where excluded.modification_date > public.tags.modification_date',
  }));

  statements.push(insert('tag_translations', ['tag_id', 'language', 'title'], tags.flatMap((tag) => (
    Object.entries(tag.translations ?? {}).map(([language, content]) => [tag.id, language, content.title ?? tag.title])
  )), {
    key: 'tag_id, language',
    action: 'do update set title = excluded.title',
  }));

  statements.push(insert('technique_tags', ['technique_id', 'tag_id'], techniques.flatMap((item) => (
    (item.tags ?? []).map((tagId) => [item.id, tagId])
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
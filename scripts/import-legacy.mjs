import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadEnv, validateEnv } from './lib/env.mjs';
import { adminClient } from './lib/supabase.mjs';

const LANGUAGES = ['en', 'fr', 'it', 'es'];
const LEVEL_TAG_IDS = {
  1: 'b0000000-0000-4000-8000-000000000001',
  2: 'b0000000-0000-4000-8000-000000000002',
  3: 'b0000000-0000-4000-8000-000000000003',
  4: 'b0000000-0000-4000-8000-000000000004',
  5: 'b0000000-0000-4000-8000-000000000005',
};
const GENERAL_TASK_TAG_ID = 'b0000000-0000-4000-8000-000000000006';

export function legacyLevelId(value) {
  const legacy = String(value).match(/^(?:level-)?([1-5])$/)?.[1];
  return legacy ? LEVEL_TAG_IDS[legacy] : value;
}

function normalizedRandomConfig(config) {
  if (!config) return null;
  return Object.fromEntries(Object.entries(config).map(([level, count]) => [legacyLevelId(level), count]));
}

function time(value) {
  const parsed = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? `${value}T00:00:00.000Z` : value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function iso(value) {
  return new Date(time(value) || Date.now()).toISOString();
}

/** Merges several legacy exports; per id the newer modification_date wins. */
export function mergeExports(exports) {
  const merged = { events: new Map(), techniques: new Map(), tags: new Map(), examiners: new Map() };
  for (const data of exports) {
    if (data?.version !== 1) throw new Error('Unbekanntes Exportformat (erwartet version: 1).');
    for (const kind of Object.keys(merged)) {
      for (const item of data[kind] ?? []) {
        const existing = merged[kind].get(item.id);
        if (!existing || time(item.modification_date) > time(existing.modification_date)) merged[kind].set(item.id, item);
      }
    }
  }
  return Object.fromEntries(Object.entries(merged).map(([kind, map]) => [kind, [...map.values()]]));
}

/** Converts a legacy ExamEvent into rows for all container tables. */
export function eventRows(event) {
  const eventId = event.id;
  const modification = iso(event.modification_date);
  const rows = {
    exam_events: [{ id: eventId, location: event.location, exam_date: event.date, start_time: event.startTime, archived: Boolean(event.archived), details: event.details ?? '', created_by: event.createdBy, modification_date: modification }],
    exam_event_examiners: (event.examinerIds ?? []).map((id) => ({ event_id: eventId, examiner_id: id })),
    exams: [], exam_techniques: [], candidates: [], candidate_levels: [], candidate_examiners: [], evaluations: [], task_evaluations: [],
  };
  for (const exam of event.exams ?? []) {
    rows.exams.push({ id: exam.id, event_id: eventId, name: exam.name, level: legacyLevelId(exam.level), kind: exam.kind === 'random' ? 'random' : 'general', seed_number: exam.seedNumber ?? null, random_config: normalizedRandomConfig(exam.randomConfig), modification_date: iso(exam.modification_date || event.modification_date) });
    [...new Set(exam.techniqueIds ?? [])].forEach((techniqueId, index) => rows.exam_techniques.push({ event_id: eventId, exam_id: exam.id, technique_id: techniqueId, order_index: index }));
  }
  for (const candidate of event.candidates ?? []) {
    rows.candidates.push({ id: candidate.id, event_id: eventId, name: candidate.name, email: candidate.email || null, cancelled: Boolean(candidate.cancelled), modification_date: modification });
    for (const level of new Set(candidate.levels ?? [])) rows.candidate_levels.push({ event_id: eventId, candidate_id: candidate.id, level: legacyLevelId(level) });
    const examiners = candidate.examinerIds?.length ? candidate.examinerIds : (candidate.examinerId ? [candidate.examinerId] : []);
    for (const examinerId of new Set(examiners)) rows.candidate_examiners.push({ event_id: eventId, candidate_id: candidate.id, examiner_id: examinerId });
  }
  const examIds = new Set(rows.exams.map((exam) => exam.id));
  const candidateIds = new Set(rows.candidates.map((candidate) => candidate.id));
  for (const [examId, byCandidate] of Object.entries(event.results ?? {})) {
    if (!examIds.has(examId)) continue;
    for (const [candidateId, byExaminer] of Object.entries(byCandidate ?? {})) {
      if (!candidateIds.has(candidateId)) continue;
      for (const [examinerId, evaluation] of Object.entries(byExaminer ?? {})) {
        rows.evaluations.push({ event_id: eventId, exam_id: examId, candidate_id: candidateId, examiner_id: examinerId, passed: evaluation.passed ?? null, general_note: evaluation.generalNote ?? null, modification_date: modification });
        for (const [techniqueId, task] of Object.entries(evaluation.tasks ?? {})) {
          rows.task_evaluations.push({
            event_id: eventId, exam_id: examId, candidate_id: candidateId, examiner_id: examinerId, technique_id: techniqueId,
            passed: Boolean(task.passed), repeated: Boolean(task.repeated), note: task.note || null,
            rating_technique: task.ratings?.technique ?? null, rating_reflexes: task.ratings?.reflexes ?? null,
            rating_conditioning: task.ratings?.conditioning ?? null, rating_stability: task.ratings?.stability ?? null,
            modification_date: modification,
          });
        }
      }
    }
  }
  return rows;
}

function check(result, context) {
  if (result.error) throw new Error(`${context}: ${result.error.message}`);
  return result.data;
}

async function existingDates(client, table) {
  const rows = check(await client.from(table).select('id, modification_date'), table);
  return new Map(rows.map((row) => [row.id, time(row.modification_date)]));
}

export async function importLegacy(data, { client, dryRun = false, log = console.log }) {
  // Examiner profiles from old exports are ignored: users and profiles are managed in Supabase Auth.
  const summary = { events: 0, techniques: 0, tags: 0, skipped: 0, failed: 0 };

  const tagDates = await existingDates(client, 'tags');
  for (const tag of data.tags) {
    if (tagDates.has(tag.id) && time(tag.modification_date) <= tagDates.get(tag.id)) { summary.skipped += 1; continue; }
    log(`  Tag ${tag.title || tag.text}`);
    if (!dryRun) {
      check(await client.from('tags').upsert({ id: tag.id, title: tag.title || tag.text, modification_date: iso(tag.modification_date) }), `Tag ${tag.id}`);
      check(await client.from('tag_translations').delete().eq('tag_id', tag.id), `Tag ${tag.id}`);
      const translations = LANGUAGES.flatMap((language) => {
        const content = tag.translations?.[language];
        const title = content?.title || content?.text;
        return title ? [{ tag_id: tag.id, language, title }] : [];
      });
      if (translations.length) check(await client.from('tag_translations').insert(translations), `Tag ${tag.id}`);
    }
    summary.tags += 1;
  }

  const techniqueDates = await existingDates(client, 'techniques');
  for (const item of data.techniques) {
    if (techniqueDates.has(item.id) && time(item.modification_date) <= techniqueDates.get(item.id)) { summary.skipped += 1; continue; }
    log(`  Technik ${item.title || item.text}`);
    if (!dryRun) {
      check(await client.from('techniques').upsert({ id: item.id, title: item.title || item.text, teaser: item.teaser ?? null, details_html: item.details ?? null, modification_date: iso(item.modification_date) }), `Technik ${item.id}`);
      check(await client.from('technique_translations').delete().eq('technique_id', item.id), `Technik ${item.id}`);
      const translations = LANGUAGES.flatMap((language) => {
        const content = item.translations?.[language];
        const title = content?.title || content?.text;
        return title ? [{ technique_id: item.id, language, title, teaser: content.teaser ?? null, details_html: content.details ?? null }] : [];
      });
      if (translations.length) check(await client.from('technique_translations').insert(translations), `Technik ${item.id}`);
      check(await client.from('technique_tags').delete().eq('technique_id', item.id), `Technik ${item.id}`);
      const categoryTag = LEVEL_TAG_IDS[String(item.category).replace('level-', '')] ?? (item.category === 'general' ? GENERAL_TASK_TAG_ID : undefined);
      const tagIds = [...new Set([...(item.tags ?? []), categoryTag].filter(Boolean))];
      if (tagIds.length) check(await client.from('technique_tags').insert(tagIds.map((tagId) => ({ technique_id: item.id, tag_id: tagId }))), `Technik ${item.id}`);
    }
    summary.techniques += 1;
  }

  const eventDates = await existingDates(client, 'exam_events');
  const order = ['exam_events', 'exam_event_examiners', 'exams', 'exam_techniques', 'candidates', 'candidate_levels', 'candidate_examiners', 'evaluations', 'task_evaluations'];
  for (const event of data.events) {
    if (eventDates.has(event.id) && time(event.modification_date) <= eventDates.get(event.id)) { summary.skipped += 1; continue; }
    log(`  Prüfungscontainer ${event.date} ${event.location}`);
    if (dryRun) { summary.events += 1; continue; }
    try {
      const rows = eventRows(event);
      // Replacing the whole container keeps the import idempotent; child rows are removed by cascade.
      check(await client.from('exam_events').delete().eq('id', event.id), 'Löschen');
      for (const table of order) if (rows[table].length) check(await client.from(table).insert(rows[table]), table);
      summary.events += 1;
    } catch (error) {
      summary.failed += 1;
      log(`    ✖ übersprungen: ${error.message}`);
    }
  }
  return summary;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const files = args.filter((arg) => !arg.startsWith('--'));
  if (!files.length) throw new Error('Bitte mindestens eine Exportdatei angeben: pnpm db:import-legacy .\\export.json');
  const env = loadEnv();
  const errors = validateEnv(env, { required: ['VITE_SUPABASE_URL', 'SUPABASE_SECRET_KEY'] }).filter((item) => ['VITE_SUPABASE_URL', 'SUPABASE_SECRET_KEY'].includes(item.variable));
  if (errors.length) throw new Error(errors.map((item) => `${item.variable}: ${item.message}`).join('\n'));
  const data = mergeExports(files.map((file) => JSON.parse(readFileSync(resolve(file), 'utf8'))));
  console.log(`${data.events.length} Container, ${data.techniques.length} Techniken, ${data.tags.length} Tags in ${files.length} Datei(en); Prüfer aus dem Export werden ignoriert.`);
  const summary = await importLegacy(data, { client: adminClient(env), dryRun });
  console.log(`Importiert: ${summary.events} Container, ${summary.techniques} Techniken, ${summary.tags} Tags; ${summary.skipped} unverändert übersprungen, ${summary.failed} fehlgeschlagen.`);
  if (summary.failed) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  main().catch((error) => {
    console.error(`✖ ${error.message}`);
    process.exit(1);
  });
}

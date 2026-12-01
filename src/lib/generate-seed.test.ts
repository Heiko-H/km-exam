import { describe, expect, it } from 'vitest';
import { generateSeedSql, sqlLiteral } from '../../build/generate-seed.mjs';

describe('generateSeedSql', () => {
  it('creates escaped, idempotent Postgres upserts for all master data', () => {
    const seed = generateSeedSql({
      techniques: [{
        id: '00000000-0000-4000-8000-000000000001',
        category: 'general',
        title: "O'Brien",
        teaser: 'Technique',
        details: "<p>It's safe</p>",
        modification_date: '2026-11-26',
        tags: ['00000000-0000-4000-8000-000000000002'],
        translations: { en: { title: 'English', details: '<p>Details</p>' } },
      }],
      tags: [{
        id: '00000000-0000-4000-8000-000000000002',
        title: 'Tag',
        modification_date: '2026-11-26',
        translations: { en: { title: 'Label' } },
      }],
    });

    expect(seed).toContain("'O''Brien'");
    expect(seed).toContain("'2026-11-26T00:00:00.000Z'");
    expect(seed).toContain('on conflict (id) do update');
    expect(seed).toContain('excluded.modification_date > public.techniques.modification_date');
    expect(seed).toContain('on conflict (technique_id, language) do update');
    expect(seed).toContain('on conflict (technique_id, tag_id) do nothing');
  });

  it('never seeds examiners, because profiles come from Supabase Auth users', () => {
    expect(generateSeedSql({ techniques: [], tags: [] })).not.toContain('public.examiners');
  });

  it('serializes boolean literals as PostgreSQL booleans', () => {
    expect(sqlLiteral(true)).toBe('TRUE');
    expect(sqlLiteral(false)).toBe('FALSE');
  });
});
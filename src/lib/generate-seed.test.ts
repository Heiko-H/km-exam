import { describe, expect, it } from 'vitest';
import { DEFAULT_ROLE_ID, PERMISSIONS, generateSeedSql, sqlLiteral } from '../../build/generate-seed.mjs';

describe('generateSeedSql', () => {
  it('creates escaped, idempotent Postgres upserts for all master data', () => {
    const seed = generateSeedSql({
      techniques: [{
        id: '00000000-0000-4000-8000-000000000001',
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

  it('never seeds profiles, because they come from Supabase Auth users', () => {
    const seed = generateSeedSql({ techniques: [], tags: [] });
    expect(seed).not.toContain('public.examiners');
    expect(seed).not.toContain('public.profiles');
  });

  it('converts legacy technique categories into system tag references', () => {
    const legacyTechniques = [
      { id: 'tech-level', title: 'Level', category: 'level-2', tags: [], modification_date: '2026-01-01' },
      { id: 'tech-general', title: 'General', category: 'general', tags: [], modification_date: '2026-01-01' },
    ];
    const seed = generateSeedSql({ techniques: legacyTechniques, tags: [] });

    expect(seed).toContain("('tech-level', 'b0000000-0000-4000-8000-000000000002')");
    expect(seed).toContain("('tech-general', 'b0000000-0000-4000-8000-000000000006')");
    expect(seed).not.toContain('level-2');
    expect(seed).not.toContain('category');
  });

  it('seeds the permission catalog and a default reader role without overwriting edits', () => {
    const seed = generateSeedSql({ techniques: [], tags: [] });
    for (const code of PERMISSIONS) expect(seed).toContain(`'${code}'`);
    expect(seed).toContain('on conflict (code) do update set sort = excluded.sort');
    expect(seed).toContain(`'${DEFAULT_ROLE_ID}', 'Leser'`);
    expect(seed).toMatch(/insert into public\.roles[\s\S]*on conflict do nothing;/);
    const rolePermissions = seed.slice(seed.indexOf('insert into public.role_permissions'));
    expect(rolePermissions).toContain("('read_techniques'), ('read_news'), ('read_events')");
    expect(rolePermissions.split(';')[0]).not.toContain('is_admin');
    expect(rolePermissions).toContain('where not exists');
  });

  it('serializes boolean literals as PostgreSQL booleans', () => {
    expect(sqlLiteral(true)).toBe('TRUE');
    expect(sqlLiteral(false)).toBe('FALSE');
  });
});
import { describe, expect, it } from 'vitest';
import { effectivePermissions, normalizeDate, profileFromRow, tagFromRows, tagToRows, techniqueFromRows, techniqueToRows } from './mappers';
import type { Technique } from '../types';

describe('db mappers', () => {
  it('normalizes date-only values and Postgres timestamps to ISO strings', () => {
    expect(normalizeDate('2026-11-26')).toBe('2026-11-26T00:00:00.000Z');
    expect(normalizeDate('2026-11-26 10:15:00+00')).toBe('2026-11-26T10:15:00.000Z');
  });

  it('round-trips a technique with translations and tags', () => {
    const technique: Technique = {
      id: 't1', title: 'Gerader Schlag', teaser: 'Kurz', details: '<p>Details</p>',
      tags: ['tag1'], translations: { en: { title: 'Straight punch', details: '<p>Details EN</p>' } },
      languageStatus: {
        de: { updatedAt: '2026-01-02T00:00:00.000Z', needsUpdate: false },
        en: { updatedAt: '2026-01-01T00:00:00.000Z', needsUpdate: true },
      },
      modification_date: '2026-01-02T00:00:00.000Z',
    };
    const rows = techniqueToRows(technique);
    const mapped = techniqueFromRows(rows.technique, rows.translations, rows.tagIds);
    expect(mapped).toEqual(technique);
  });

  it('round-trips a tag and maps profile rows with permissions', () => {
    const tag = {
      id: 'g1', title: 'Abwehr', isExamLevel: false, isGeneralTask: false, translations: { fr: { title: 'Défense' } },
      languageStatus: { de: { updatedAt: '2026-01-01T00:00:00.000Z', needsUpdate: true }, fr: { updatedAt: '2026-01-03T00:00:00.000Z', needsUpdate: false } },
      modification_date: '2026-01-03T00:00:00.000Z',
    };
    const rows = tagToRows(tag);
    expect(tagFromRows(rows.tag, rows.translations)).toEqual(tag);

    expect(profileFromRow({ id: 'e1', name: 'A', email: 'a@example.com', shortcode: 'A', country: 'DE', details: null, blocked: false, modification_date: '2026-01-01' }, ['read_news']))
      .toEqual({ id: 'e1', name: 'A', email: 'a@example.com', shortcode: 'A', country: 'DE', details: '', permissions: ['read_news'], blocked: false, modification_date: '2026-01-01T00:00:00.000Z' });
    expect(profileFromRow({ id: 'e2', name: 'B', email: 'b@example.com', shortcode: 'B', country: 'DE', details: null, blocked: true, modification_date: '2026-01-01' }, ['read_news']).permissions).toEqual([]);
  });

  it('computes effective permissions from direct rights and roles like the database', () => {
    const rows = {
      userPermissions: [{ user_id: 'u1', permission: 'write_techniques' }, { user_id: 'admin', permission: 'is_admin' }],
      userRoles: [{ user_id: 'u1', role_id: 'leader' }, { user_id: 'u2', role_id: 'reader' }],
      rolePermissions: [{ role_id: 'leader', permission: 'create_exams' }, { role_id: 'reader', permission: 'read_news' }],
    };
    expect(effectivePermissions('u1', rows)).toEqual(['read_techniques', 'write_techniques', 'participate_exams', 'create_exams']);
    expect(effectivePermissions('u2', rows)).toEqual(['read_news']);
    expect(effectivePermissions('admin', rows)).toContain('edit_users');
    expect(effectivePermissions('nobody', rows)).toEqual([]);
  });
});

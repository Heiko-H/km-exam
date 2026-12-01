import { describe, expect, it } from 'vitest';
import { examinerFromRow, normalizeDate, tagFromRows, tagToRows, techniqueFromRows, techniqueToRows } from './mappers';
import type { Technique } from '../types';

describe('db mappers', () => {
  it('normalizes date-only values and Postgres timestamps to ISO strings', () => {
    expect(normalizeDate('2026-11-26')).toBe('2026-11-26T00:00:00.000Z');
    expect(normalizeDate('2026-11-26 10:15:00+00')).toBe('2026-11-26T10:15:00.000Z');
  });

  it('round-trips a technique with translations and tags', () => {
    const technique: Technique = {
      id: 't1', category: 'level-1', title: 'Gerader Schlag', text: 'Gerader Schlag', teaser: 'Kurz', details: '<p>Details</p>',
      tags: ['tag1'], translations: { en: { title: 'Straight punch', details: '<p>Details EN</p>' } },
      modification_date: '2026-01-01T00:00:00.000Z',
    };
    const rows = techniqueToRows(technique);
    const mapped = techniqueFromRows(rows.technique, rows.translations, rows.tagIds);
    expect(mapped).toEqual(technique);
  });

  it('round-trips a tag and maps examiner rows including the admin flag', () => {
    const tag = { id: 'g1', title: 'Abwehr', text: 'Abwehr', translations: { fr: { title: 'Défense', text: 'Défense' } }, modification_date: '2026-01-01T00:00:00.000Z' };
    const rows = tagToRows(tag);
    expect(tagFromRows(rows.tag, rows.translations)).toEqual(tag);

    expect(examinerFromRow({ id: 'e1', name: 'A', email: 'a@example.com', shortcode: 'A', country: 'DE', details: null, is_admin: true, modification_date: '2026-01-01' }))
      .toEqual({ id: 'e1', name: 'A', email: 'a@example.com', shortcode: 'A', country: 'DE', details: '', is_admin: true, modification_date: '2026-01-01T00:00:00.000Z' });
  });
});

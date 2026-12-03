import { describe, expect, it } from 'vitest';
import { applyTagImport, applyTechniqueImport, createTagExport, createTechniqueExport } from './techniqueExchange';
import type { Tag, Technique } from './types';

const current: Technique = {
  id: 'existing',
  title: 'Alt',
  tags: ['keep-tag'],
  translations: { en: { title: 'Old English' } },
  languageStatus: {
    de: { updatedAt: '2026-01-01T00:00:00.000Z', needsUpdate: false },
    en: { updatedAt: '2026-01-02T00:00:00.000Z', needsUpdate: true },
  },
  modification_date: '2026-01-02T00:00:00.000Z',
};

describe('technique exchange', () => {
  it('exports techniques with all language content and status', () => {
    const exported = createTechniqueExport([current], '2026-02-01T00:00:00.000Z');
    expect(exported.version).toBe(1);
    expect(exported.exportedAt).toBe('2026-02-01T00:00:00.000Z');
    expect(exported.techniques[0].translations.en).toEqual({ title: 'Old English', teaser: '', details: '' });
    expect(exported.techniques[0].translations.fr).toEqual({ title: '', teaser: '', details: '' });
    expect(Object.keys(exported.techniques[0]).sort()).toEqual(['details', 'id', 'languageStatus', 'teaser', 'title', 'translations']);
    expect(exported.techniques[0]).not.toHaveProperty('tags');
    expect(exported.techniques[0]).not.toHaveProperty('modification_date');
    expect(JSON.stringify(exported)).not.toContain('"text"');
    expect(exported.techniques[0].languageStatus.en).toEqual({ updatedAt: '2026-01-02T00:00:00.000Z', needsUpdate: true });
    expect(exported.techniques[0].languageStatus.fr).toEqual({ updatedAt: null, needsUpdate: false });
    expect(exported.techniques[0].languageStatus.de.updatedAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('imports only newer language versions and skips unknown ids', () => {
    const result = applyTechniqueImport([current], {
      version: 1,
      exportedAt: '2026-03-01T00:00:00.000Z',
      techniques: [
        {
          ...current,
          title: 'Neu',
          tags: ['corrupt-tag'],
          category: 'corrupt-category',
          generalTask: true,
          translations: { en: { title: 'New English' }, fr: { title: 'Nouveau' } },
          languageStatus: {
            de: { updatedAt: '2026-02-01T00:00:00.000Z', needsUpdate: true },
            en: { updatedAt: '2026-01-02T00:00:00.000Z', needsUpdate: false },
            fr: { updatedAt: '2026-02-03T00:00:00.000Z', needsUpdate: false },
          },
        },
        { ...current, id: 'unknown' },
      ],
    });

    expect(result.updated).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.techniques[0]).toMatchObject({
      title: 'Neu',
      tags: ['keep-tag'],
      translations: { en: { title: 'Old English' }, fr: { title: 'Nouveau' } },
      languageStatus: {
        de: { updatedAt: '2026-02-01T00:00:00.000Z', needsUpdate: true },
        en: { updatedAt: '2026-01-02T00:00:00.000Z', needsUpdate: true },
        fr: { updatedAt: '2026-02-03T00:00:00.000Z', needsUpdate: false },
      },
    });
  });

  it('imports legacy text-only exports into title fields', () => {
    const result = applyTechniqueImport([current], {
      version: 1,
      exportedAt: '2026-03-01T00:00:00.000Z',
      techniques: [{
        id: 'existing',
        text: 'Neuer Titel',
        tags: [],
        modification_date: '2026-03-01T00:00:00.000Z',
        translations: { en: { text: 'New English' } },
        languageStatus: {
          de: { updatedAt: '2026-03-01T00:00:00.000Z', needsUpdate: false },
          en: { updatedAt: '2026-03-01T00:00:00.000Z', needsUpdate: false },
        },
      }],
    });

    expect(result.techniques[0].title).toBe('Neuer Titel');
    expect(result.techniques[0].translations?.en).toEqual({ title: 'New English', teaser: '', details: '' });
    expect(result.techniques[0]).not.toHaveProperty('text');
    expect(result.techniques[0].tags).toEqual(['keep-tag']);
  });

  it('exports only tag translations and imports them without changing tag flags', () => {
    const tag: Tag = {
      id: 'tag-1',
      title: 'Alt',
      isExamLevel: true,
      isGeneralTask: false,
      modification_date: '2026-01-02T00:00:00.000Z',
      translations: { en: { title: 'Old English' } },
      languageStatus: {
        de: { updatedAt: '2026-01-01T00:00:00.000Z', needsUpdate: false },
        en: { updatedAt: '2026-01-02T00:00:00.000Z', needsUpdate: true },
      },
    };
    const exported = createTagExport([tag], '2026-02-01T00:00:00.000Z');
    expect(exported.version).toBe(1);
    expect(exported.exportedAt).toBe('2026-02-01T00:00:00.000Z');
    expect(Object.keys(exported.tags[0]).sort()).toEqual(['id', 'languageStatus', 'title', 'translations']);
    expect(exported.tags[0].translations.en).toEqual({ title: 'Old English' });
    expect(JSON.stringify(exported)).not.toContain('generalTask');
    expect(JSON.stringify(exported)).not.toContain('isExamLevel');
    expect(JSON.stringify(exported)).not.toContain('modification_date');

    const result = applyTagImport([tag], {
      version: 1,
      exportedAt: '2026-03-01T00:00:00.000Z',
      tags: [
        {
          id: 'tag-1',
          title: 'Neu',
          text: 'Ignored legacy title',
          isExamLevel: false,
          isGeneralTask: true,
          modification_date: '2026-03-10T00:00:00.000Z',
          translations: { en: { title: 'New English' }, fr: { title: 'Nouveau' } },
          languageStatus: {
            de: { updatedAt: '2026-02-01T00:00:00.000Z', needsUpdate: false },
            en: { updatedAt: '2026-02-02T00:00:00.000Z', needsUpdate: false },
            fr: { updatedAt: '2026-02-03T00:00:00.000Z', needsUpdate: false },
          },
        },
        { id: 'unknown', title: 'Unknown' },
      ],
    });

    expect(result.updated).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.tags[0]).toMatchObject({
      title: 'Neu',
      isExamLevel: true,
      isGeneralTask: false,
      translations: { en: { title: 'New English' }, fr: { title: 'Nouveau' } },
      modification_date: '2026-02-03T00:00:00.000Z',
    });
  });

  it('rejects invalid files without returning changed data', () => {
    expect(() => applyTechniqueImport([current], '{broken')).toThrow('invalid_json');
    expect(() => applyTechniqueImport([current], { techniques: [{ id: 'bad' }] })).toThrow('invalid_format');
    expect(() => applyTagImport([], { techniques: [] })).toThrow('invalid_format');
    expect(() => applyTagImport([], { tags: [{ id: 'bad' }] })).toThrow('invalid_format');
  });
});
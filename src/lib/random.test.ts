import { describe, expect, it } from 'vitest';
import { createSeedString, fisherYates, selectExamTechniques, selectTechniques } from './random';
import type { Level, Technique } from './types';

const level1 = 'b0000000-0000-4000-8000-000000000001';
const level2 = 'b0000000-0000-4000-8000-000000000002';
const techniques: Technique[] = [
  { id: 'a', tags: [level1], modification_date: '2026-11-24', title: 'A' },
  { id: 'b', tags: [level1], modification_date: '2026-11-24', title: 'B' },
  { id: 'c', tags: [level1], modification_date: '2026-11-24', title: 'C' },
  { id: 'd', tags: [level2], modification_date: '2026-11-24', title: 'D' },
  { id: 'e', tags: [level2], modification_date: '2026-11-24', title: 'E' },
];
const counts: Record<Level, number> = { [level1]: 2, [level2]: 1 };
const seed = { firstName: 'Ada', lastName: 'Lovelace', level: level2, candidateCount: 4, date: '2026-11-13' };

describe('deterministic technique selection', () => {
  it('builds the seed from all required fields', () => {
    expect(createSeedString(seed)).toBe(`Ada|Lovelace|${level2}|4|2026-11-13`);
  });

  it('returns the same order for identical input and the requested count per level', async () => {
    const first = await selectTechniques(techniques, counts, seed);
    const second = await selectTechniques(techniques, counts, seed);
    expect(first.map((item) => item.title)).toEqual(second.map((item) => item.title));
    expect(first).toHaveLength(3);
    expect(first.filter((item) => item.tags.includes(level1))).toHaveLength(2);
    expect(first.filter((item) => item.tags.includes(level2))).toHaveLength(1);
    expect(new Set(first.map((item) => item.title)).size).toBe(3);
  });

  it('rejects counts above the available number of techniques', async () => {
    await expect(selectTechniques(techniques, { ...counts, [level1]: 4 }, seed)).rejects.toThrow('Prüfungsstufe');
  });

  it('selects exam techniques deterministically from location, date, level and sequence', async () => {
    const inputs = { location: 'Dojo Berlin', date: '2026-12-01', level: level2, sequence: 1 };
    const first = await selectExamTechniques(techniques, counts, inputs);
    const again = await selectExamTechniques(techniques, counts, inputs);
    expect(first.map((item) => item.id)).toEqual(again.map((item) => item.id));
    expect(first).toHaveLength(3);
  });

  it('shuffles a copy and preserves every item', () => {
    const original = [1, 2, 3, 4];
    const shuffled = fisherYates(original, () => 0.5);
    expect(original).toEqual([1, 2, 3, 4]);
    expect(shuffled).toHaveLength(4);
    expect([...shuffled].sort()).toEqual(original);
  });
});
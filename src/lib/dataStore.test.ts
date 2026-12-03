import { describe, expect, it } from 'vitest';
import { mergeByModificationDate } from './dataStore';

describe('modification date merging', () => {
  it('keeps new local changes and retains untouched bundled entries', () => {
    const bundled = [
      { id: 'one', modification_date: '2026-01-01', title: 'old' },
      { id: 'two', modification_date: '2026-01-01', title: 'unchanged' },
    ];
    const local = [{ id: 'one', modification_date: '2026-02-01', title: 'local' }];

    expect(mergeByModificationDate(bundled, local)).toEqual([
      { id: 'one', modification_date: '2026-02-01', title: 'local' },
      { id: 'two', modification_date: '2026-01-01', title: 'unchanged' },
    ]);
  });

  it('compares date-only and ISO timestamps by their actual time', () => {
    const server = [{ id: 'one', modification_date: '2026-01-01T10:00:00+00:00' }];
    const local = [{ id: 'one', modification_date: '2026-01-01' }];
    expect(mergeByModificationDate(server, local)).toEqual(server);
  });
});
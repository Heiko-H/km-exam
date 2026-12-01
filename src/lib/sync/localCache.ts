import type { ExamData, ExamEvent } from '../types';

const PREFIX = 'km-exam:v3:cache:';

export interface CacheSnapshot {
  data: ExamData;
  events: ExamEvent[];
  savedAt: string;
}

function key(userId: string): string {
  return `${PREFIX}${userId}`;
}

export function loadSnapshot(userId: string, storage: Storage = localStorage): CacheSnapshot | null {
  try {
    const raw = storage.getItem(key(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CacheSnapshot>;
    if (!parsed.data || !Array.isArray(parsed.data.techniques) || !Array.isArray(parsed.events)) return null;
    return parsed as CacheSnapshot;
  } catch {
    return null;
  }
}

export function saveSnapshot(userId: string, snapshot: Omit<CacheSnapshot, 'savedAt'>, storage: Storage = localStorage): void {
  storage.setItem(key(userId), JSON.stringify({ ...snapshot, savedAt: new Date().toISOString() }));
}

/**
 * Removes cached snapshots on logout. Queues with unsynced changes are kept so offline
 * evaluations survive the automatic midnight logout and are uploaded after the next login.
 */
export function clearAllCaches(storage: Storage = localStorage): void {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const item = storage.key(index);
    if (!item || !(item.startsWith('km-exam:v3:') || item.startsWith('km-exam:v2:'))) continue;
    if (item.startsWith('km-exam:v3:queue:') && storage.getItem(item) !== '[]') continue;
    keys.push(item);
  }
  for (const item of keys) storage.removeItem(item);
}

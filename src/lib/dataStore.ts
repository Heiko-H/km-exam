function timestamp(value: string): number {
  const parsed = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00.000Z` : value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function mergeByModificationDate<T extends { id: string; modification_date: string }>(
  bundled: readonly T[],
  local: readonly T[],
): T[] {
  const merged = new Map(bundled.map((item) => [item.id, item]));
  for (const item of local) {
    const bundledItem = merged.get(item.id);
    if (!bundledItem || timestamp(item.modification_date) > timestamp(bundledItem.modification_date)) merged.set(item.id, item);
  }
  return [...merged.values()];
}

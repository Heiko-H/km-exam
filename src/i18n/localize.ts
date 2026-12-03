import type { Language, LocalizedText } from '../lib/types';

export function localize(item: LocalizedText, language: Language): { title: string; teaser?: string; details?: string } {
  if (language === 'de') {
    return { title: item.title ?? '', teaser: item.teaser, details: item.details };
  }
  const selected = item.translations?.[language];
  const english = item.translations?.en;
  const title = selected?.title || english?.title || item.title || '';
  return {
    title,
    teaser: selected?.teaser || english?.teaser || item.teaser,
    details: selected?.details || english?.details || item.details,
  };
}
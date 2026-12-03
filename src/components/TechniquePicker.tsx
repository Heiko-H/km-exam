import { useMemo, useState } from 'react';
import type { Tag, Technique } from '../lib/types';
import { localize } from '../i18n/localize';
import { useI18n } from '../i18n/I18nProvider';
import { IconButton } from './Icons';
import { Modal } from './Modal';
import { tagTitle } from '../lib/tags';

const PAGE_SIZE = 25;

export function TechniquePicker({ techniques, tags, selectedIds, onApply, onClose }: {
  techniques: Technique[];
  tags: Tag[];
  selectedIds: string[];
  onApply: (ids: string[]) => void;
  onClose: () => void;
}) {
  const { t, language } = useI18n();
  const [query, setQuery] = useState('');
  const [filterTagId, setFilterTagId] = useState('all');
  const [page, setPage] = useState(0);
  const [draftIds, setDraftIds] = useState(selectedIds);
  const filtered = useMemo(() => techniques.filter((technique) => {
    if (filterTagId !== 'all' && !technique.tags.includes(filterTagId)) return false;
    const localized = localize(technique, language);
    return `${localized.title} ${localized.teaser ?? ''}`.toLocaleLowerCase(language).includes(query.trim().toLocaleLowerCase(language));
  }).sort((a, b) => (localize(a, language).title ?? a.title).localeCompare(localize(b, language).title ?? b.title, language)), [filterTagId, language, query, techniques]);
  const filterTags = ['all', ...tags.map((tag) => tag.id)];
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  function tagLabel(id: string) {
    if (id === 'all') return t('events.all');
    const tag = tags.find((item) => item.id === id);
    return tag ? tagTitle(tag, language) : id;
  }

  return (
    <Modal actions={<IconButton className="border-primary bg-primary text-white hover:bg-primary-hover" icon="save" label={t('events.applySelection')} onClick={() => { onApply(draftIds); onClose(); }} />} onClose={onClose} size="large" title={t('events.techniqueSearch')}>
      <div className="space-y-4">
        <label className="block text-sm text-slate-300">{t('tech.search')}<input autoFocus className="mt-1.5 min-h-11 w-full rounded-md border border-slate-600 bg-field px-3 text-white" onChange={(event) => { setQuery(event.target.value); setPage(0); }} value={query} /></label>
        <div aria-label={t('tech.tags')} className="flex flex-wrap gap-2" role="group">
          {filterTags.map((item) => <button aria-pressed={filterTagId === item} className={`min-h-9 rounded-full border px-3 text-sm ${filterTagId === item ? 'border-primary bg-primary/15 text-primary' : 'border-slate-600 text-slate-300 hover:bg-slate-700'}`} key={item} onClick={() => { setFilterTagId(item); setPage(0); }} type="button">{tagLabel(item)}</button>)}
        </div>
        <div className="divide-y divide-slate-700 rounded-lg border border-slate-700">
          {visible.map((technique) => {
            const localized = localize(technique, language);
            const selected = draftIds.includes(technique.id);
            return <button aria-pressed={selected} className={`flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left ${selected ? 'bg-primary/10' : 'hover:bg-slate-800'}`} key={technique.id} onClick={() => setDraftIds((current) => selected ? current.filter((id) => id !== technique.id) : [...current, technique.id])} type="button">
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${selected ? 'border-primary bg-primary text-white' : 'border-slate-500'}`}>{selected ? '✓' : ''}</span>
              <span className="min-w-0 flex-1"><span className="block truncate font-medium text-white">{localized.title}</span>{localized.teaser && <span className="block truncate text-xs text-slate-400">{localized.teaser}</span>}</span>
              <span className="flex shrink-0 flex-wrap gap-1">{technique.tags.map((id) => <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] text-slate-400" key={id}>{tagLabel(id)}</span>)}</span>
            </button>;
          })}
          {visible.length === 0 && <p className="p-5 text-center text-sm text-slate-400">{t('events.emptyTechniques')}</p>}
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs tabular-nums text-slate-400">{t('events.techniqueRange', { from: filtered.length ? page * PAGE_SIZE + 1 : 0, to: Math.min((page + 1) * PAGE_SIZE, filtered.length), total: filtered.length })} · {t('events.selectedCount', { count: draftIds.length })}</span>
          <div className="flex gap-2"><IconButton disabled={page === 0} icon="left" label={t('tech.previous')} onClick={() => setPage((current) => Math.max(0, current - 1))} /><IconButton disabled={page + 1 >= pageCount} icon="right" label={t('tech.next')} onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))} /></div>
        </div>
      </div>
    </Modal>
  );
}
import { useMemo, useRef, useState } from 'react';
import { localize } from '../i18n/localize';
import { useI18n } from '../i18n/I18nProvider';
import type { ExamEvent, Language, LanguageStatusMap, Tag, Technique, TranslationLanguage } from '../lib/types';
import { applyTagImport, applyTechniqueImport, createTagExport, createTechniqueExport } from '../lib/techniqueExchange';
import { FlagIcon } from './LanguageSelect';
import { IconButton } from './Icons';
import { Modal } from './Modal';
import { PageHeader } from './PageHeader';
import type { AppRoute } from './NavigationMenu';
import { RichTextEditor } from './RichTextEditor';
import { Switch } from './Switch';
import { tagTitle, tagUsage, techniqueUsage, type ItemUsage } from '../lib/tags';

const languages: Language[] = ['en', 'it', 'de', 'fr', 'es'];
const preferenceKey = 'km-exam:translation-update-preferences';
type SortKey = 'name' | 'tags' | 'modified';
type DeleteTarget = { kind: 'technique' | 'tag'; id: string; title: string };

function newTechnique(): Technique {
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), title: '', teaser: '', tags: [], languageStatus: { de: { updatedAt: now, needsUpdate: false } }, modification_date: now };
}

function newTag(): Tag {
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), title: '', isExamLevel: false, isGeneralTask: false, languageStatus: { de: { updatedAt: now, needsUpdate: false } }, modification_date: now };
}

function markLanguageEdited(status: LanguageStatusMap | undefined, language: Language): LanguageStatusMap {
  return { ...status, [language]: { updatedAt: new Date().toISOString(), needsUpdate: false } };
}

function localizedText(item: Technique, language: Language) {
  if (language === 'de') return { title: item.title, teaser: item.teaser ?? '', details: item.details ?? '' };
  const translation = item.translations?.[language];
  return { title: translation?.title ?? '', teaser: translation?.teaser ?? '', details: translation?.details ?? '' };
}

function localizedTagText(tag: Tag, language: Language): string {
  if (language === 'de') return tag.title;
  return tag.translations?.[language]?.title ?? '';
}

function loadUpdatePreferences(): Partial<Record<Language, boolean>> {
  try {
    const stored = localStorage.getItem(preferenceKey);
    return stored ? JSON.parse(stored) as Partial<Record<Language, boolean>> : {};
  } catch {
    return {};
  }
}

function withNeedsUpdate<T extends { languageStatus?: LanguageStatusMap }>(item: T, selected: readonly Language[]): T {
  const languageStatus = { ...item.languageStatus };
  for (const language of selected) languageStatus[language] = { ...languageStatus[language], needsUpdate: true };
  return { ...item, languageStatus };
}

interface TechniqueManagerProps {
  items: Technique[];
  tags: Tag[];
  events: ExamEvent[];
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onLock: () => void;
  onSaveItem: (item: Technique) => void;
  onSaveTag: (tag: Tag) => void;
  onDeleteItem: (id: string) => void;
  onDeleteTag: (id: string) => void;
  canEdit?: boolean;
  canEditTags?: boolean;
}

export function TechniqueManager({ items, tags, events, activeRoute, onNavigate, onLock, onSaveItem, onSaveTag, onDeleteItem, onDeleteTag, canEdit = false, canEditTags = false }: TechniqueManagerProps) {
  const { t, language } = useI18n();
  const [tab, setTab] = useState<'techniques' | 'tags'>('techniques');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<number | 'all'>(20);
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [editingItem, setEditingItem] = useState<Technique | null>(null);
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [translationFilter, setTranslationFilter] = useState<'all' | 'needs' | Language>('all');
  const [exchangeError, setExchangeError] = useState('');
  const [exchangeStatus, setExchangeStatus] = useState('');
  const importInput = useRef<HTMLInputElement>(null);
  const localizedTags = useMemo(() => new Map(tags.map((tag) => [tag.id, tagTitle(tag, language)])), [tags, language]);
  const collator = useMemo(() => new Intl.Collator(language, { numeric: true, sensitivity: 'base' }), [language]);
  const normalizedQuery = query.trim().toLocaleLowerCase(language);
  const filteredItems = items.filter((item) => {
    if (translationFilter === 'needs' && !languages.some((itemLanguage) => item.languageStatus?.[itemLanguage]?.needsUpdate)) return false;
    if (translationFilter !== 'all' && translationFilter !== 'needs' && !item.languageStatus?.[translationFilter]?.needsUpdate) return false;
    const localized = localize(item, language);
    const searchable = [localized.title, localized.details ?? '', ...item.tags.map((id) => localizedTags.get(id) ?? id)].join(' ').toLocaleLowerCase(language);
    return searchable.includes(normalizedQuery);
  });
  const filteredTags = tags.filter((tag) => `${tagTitle(tag, language)} ${tag.isExamLevel ? t('tech.examLevel') : ''} ${tag.isGeneralTask ? t('tech.generalTask') : ''}`.toLocaleLowerCase(language).includes(normalizedQuery));
  const sortedItems = [...filteredItems].sort((a, b) => {
    const left = sortKey === 'tags' ? a.tags.map((id) => localizedTags.get(id) ?? id).join(', ') : sortKey === 'modified' ? a.modification_date : localize(a, language).title;
    const right = sortKey === 'tags' ? b.tags.map((id) => localizedTags.get(id) ?? id).join(', ') : sortKey === 'modified' ? b.modification_date : localize(b, language).title;
    return collator.compare(left, right) * (sortDirection === 'asc' ? 1 : -1);
  });
  const filtered = tab === 'techniques' ? sortedItems : filteredTags;
  const effectivePageSize = pageSize === 'all' ? Math.max(filtered.length, 1) : pageSize;
  const pageCount = Math.max(1, Math.ceil(filtered.length / effectivePageSize));
  const visible = filtered.slice(page * effectivePageSize, (page + 1) * effectivePageSize);

  function changeSort(next: SortKey) {
    if (sortKey === next) setSortDirection((direction) => direction === 'asc' ? 'desc' : 'asc');
    else {
      setSortKey(next);
      setSortDirection('asc');
    }
    setPage(0);
  }

  function sortLabel(key: SortKey, label: string) {
    return <button aria-label={`${label}${sortKey === key ? (sortDirection === 'asc' ? ', ascending' : ', descending') : ''}`} className="text-left hover:text-white" onClick={() => changeSort(key)} type="button">{label}{sortKey === key ? (sortDirection === 'asc' ? ' ↑' : ' ↓') : ''}</button>;
  }

  function saveTechnique(item: Technique) {
    onSaveItem({ ...item, modification_date: new Date().toISOString() });
    setEditingItem(null);
  }

  function saveTag(tag: Tag) {
    onSaveTag({ ...tag, modification_date: new Date().toISOString() });
    setEditingTag(null);
  }

  function requestDelete(target: DeleteTarget) {
    setDeleteTarget(target);
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'technique') {
      onDeleteItem(deleteTarget.id);
      setEditingItem(null);
    } else {
      onDeleteTag(deleteTarget.id);
      setEditingTag(null);
    }
    setDeleteTarget(null);
  }

  function usageFor(target: DeleteTarget): ItemUsage {
    return target.kind === 'technique'
      ? techniqueUsage(events, target.id)
      : tagUsage(events, items, target.id);
  }

  function exportTechniques() {
    const contents = JSON.stringify(createTechniqueExport(items), null, 2);
    downloadJson(contents, `techniken-${new Date().toISOString().slice(0, 10)}.json`);
  }

  function exportTags() {
    const contents = JSON.stringify(createTagExport(tags), null, 2);
    downloadJson(contents, `schlagwoerter-${new Date().toISOString().slice(0, 10)}.json`);
  }

  function downloadJson(contents: string, fileName: string) {
    const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function importTechniques(file?: File) {
    if (!file) return;
    setExchangeError('');
    setExchangeStatus('');
    try {
      const contents = await file.text();
      if (tab === 'tags') {
        const result = applyTagImport(tags, contents);
        result.tags.forEach((tag, index) => {
          if (tag !== tags[index]) onSaveTag(tag);
        });
        setExchangeStatus(t('tech.importedTags', { count: result.updated, skipped: result.skipped }));
      } else {
        const result = applyTechniqueImport(items, contents);
        result.techniques.forEach((item, index) => {
          if (item !== items[index]) onSaveItem(item);
        });
        setExchangeStatus(t('tech.imported', { count: result.updated, skipped: result.skipped }));
      }
    } catch (reason) {
      const code = reason instanceof Error && reason.message === 'invalid_json'
        ? 'tech.importInvalidJson'
        : tab === 'tags' ? 'tech.importInvalidTagFormat' : 'tech.importInvalidFormat';
      setExchangeError(t(code));
    } finally {
      if (importInput.current) importInput.current.value = '';
    }
  }

  return (
    <>
      <PageHeader activeRoute={activeRoute} onLock={onLock} onNavigate={onNavigate} title={t('tech.title')} />
      <main className="app-container space-y-5 py-5 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-slate-700 bg-panel p-1" role="tablist">
            <button aria-selected={tab === 'techniques'} className={`rounded-md px-4 py-2 text-sm font-medium ${tab === 'techniques' ? 'bg-primary text-white' : 'text-slate-300'}`} onClick={() => { setTab('techniques'); setPage(0); }} role="tab" type="button">{t('tech.tabTechniques')}</button>
            <button aria-selected={tab === 'tags'} className={`rounded-md px-4 py-2 text-sm font-medium ${tab === 'tags' ? 'bg-primary text-white' : 'text-slate-300'}`} onClick={() => { setTab('tags'); setPage(0); }} role="tab" type="button">{t('tech.tabTags')}</button>
          </div>
          <div className="flex gap-2">
            {canEdit && tab === 'techniques' && <IconButton icon="plus" label={t('tech.new')} onClick={() => setEditingItem(newTechnique())} />}
            {canEditTags && tab === 'tags' && <IconButton icon="plus" label={t('tech.newTag')} onClick={() => setEditingTag(newTag())} />}
            {tab === 'techniques' && canEdit && <IconButton icon="upload" label={t('tech.upload')} onClick={() => importInput.current?.click()} />}
            {tab === 'tags' && canEditTags && <IconButton icon="upload" label={t('tech.upload')} onClick={() => importInput.current?.click()} />}
            {tab === 'techniques' && <IconButton icon="download" label={t('tech.download')} onClick={exportTechniques} />}
            {tab === 'tags' && <IconButton icon="download" label={t('tech.download')} onClick={exportTags} />}
            <input accept="application/json,.json" className="hidden" onChange={(event) => void importTechniques(event.target.files?.[0])} ref={importInput} type="file" />
          </div>
        </div>
        {exchangeError && <p aria-live="assertive" className="rounded-md border border-red-800 bg-red-950/30 p-3 text-sm text-red-200">{exchangeError}</p>}
        {exchangeStatus && <p aria-live="polite" className="rounded-md border border-emerald-800 bg-emerald-950/30 p-3 text-sm text-emerald-200">{exchangeStatus}</p>}
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
          <label className="block text-sm font-medium text-slate-300">{t('tech.search')}<input className="mt-1 min-h-11 w-full rounded-md border border-slate-600 bg-field px-3 text-white outline-none focus:border-primary" onChange={(event) => { setQuery(event.target.value); setPage(0); }} value={query} /></label>
          {tab === 'techniques' && <label className="block text-sm font-medium text-slate-300">{t('tech.translationFilter')}<select className="mt-1 min-h-11 w-full rounded-md border border-slate-600 bg-field px-3 text-white outline-none focus:border-primary" onChange={(event) => { setTranslationFilter(event.target.value as 'all' | 'needs' | Language); setPage(0); }} value={translationFilter}><option value="all">{t('tech.translationAll')}</option><option value="needs">{t('tech.translationNeedsUpdate')}</option>{languages.map((itemLanguage) => <option key={itemLanguage} value={itemLanguage}>{itemLanguage.toUpperCase()}</option>)}</select></label>}
        </div>
        {tab === 'techniques' ? <div className="overflow-hidden rounded-xl border border-slate-700 bg-panel">
          <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto_5.5rem] gap-3 border-b border-slate-700 px-4 py-3 text-xs font-semibold uppercase text-slate-400 sm:grid"><span>{sortLabel('name', t('tech.name'))}</span><span>{sortLabel('tags', t('tech.tags'))}</span><span>{t('tech.translationStatus')}</span><span>{sortLabel('modified', t('tech.modified'))}</span><span /></div>
          {visible.length === 0 && <p className="p-5 text-slate-400">{t('tech.noResults')}</p>}
          {visible.map((value) => {
            const item = value as Technique;
            return <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-slate-700/70 px-4 py-3 last:border-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto_5.5rem] sm:gap-3" key={item.id}>
              <span className="min-w-0 truncate font-medium text-white">{localize(item, language).title || '—'}</span>
              <span className="hidden min-w-0 flex-wrap gap-1 sm:flex">{item.tags.map((id) => <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-300" key={id}>{localizedTags.get(id) ?? id}</span>)}</span>
              <LanguageStatusBadges status={item.languageStatus} />
              <span className="hidden text-xs tabular-nums text-slate-400 sm:block">{item.modification_date.slice(0, 10)}</span>
              <span className="flex gap-1">{canEdit && <IconButton icon="edit" label={t('tech.edit')} onClick={() => setEditingItem(item)} />}{canEdit && <IconButton icon="delete" label={t('tech.delete')} onClick={() => requestDelete({ kind: 'technique', id: item.id, title: localize(item, language).title })} />}</span>
              <span className="col-span-2 text-xs text-slate-400 sm:hidden">{item.tags.map((id) => localizedTags.get(id) ?? id).join(', ')} · {item.modification_date.slice(0, 10)}</span>
            </div>;
          })}
        </div> : <div className="overflow-hidden rounded-xl border border-slate-700 bg-panel">
          {visible.length === 0 && <p className="p-5 text-slate-400">{t('tech.noResults')}</p>}
          {visible.map((value) => {
            const tag = value as Tag;
            return <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-b border-slate-700/70 px-4 py-4 last:border-0 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,auto)_auto_auto_auto] sm:px-5" key={tag.id}>
              <span className="min-w-0 truncate font-semibold text-white">{tagTitle(tag, language) || '—'}</span>
              <span className="col-span-3 flex flex-wrap gap-1.5 sm:col-span-1">{tag.isExamLevel && <span className="rounded-full border border-primary/50 px-2.5 py-1 text-xs text-primary">{t('tech.examLevel')}</span>}{tag.isGeneralTask && <span className="rounded-full border border-sky-700 px-2.5 py-1 text-xs text-sky-200">{t('tech.generalTask')}</span>}</span>
              <LanguageStatusBadges status={tag.languageStatus} />
              <span className="text-xs tabular-nums text-slate-300">{tag.modification_date.slice(0, 10)}</span>
              <span className="flex gap-1">{canEditTags && <IconButton icon="edit" label={t('tech.edit')} onClick={() => setEditingTag(tag)} />}{canEditTags && <IconButton icon="delete" label={t('tech.delete')} onClick={() => requestDelete({ kind: 'tag', id: tag.id, title: tagTitle(tag, language) })} />}</span>
            </div>;
          })}
        </div>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-700 pt-3">
          <div className="flex items-center gap-2"><span className="text-xs text-slate-400">{t('tech.pageSize')}</span><div aria-label={t('tech.pageSize')} className="inline-flex rounded-lg border border-slate-700 bg-panel p-1" role="group">{([10, 20, 'all'] as const).map((size) => <button aria-pressed={pageSize === size} className={`min-h-8 min-w-9 rounded-md px-2 text-sm font-medium ${pageSize === size ? 'bg-primary text-white' : 'text-slate-300 hover:bg-slate-700'}`} key={size} onClick={() => { setPageSize(size); setPage(0); }} type="button">{size === 'all' ? t('tech.all') : size}</button>)}</div></div>
          <div className="flex items-center gap-2"><span aria-live="polite" className="whitespace-nowrap text-sm tabular-nums text-slate-300">{t('tech.range', { from: filtered.length === 0 ? 0 : page * effectivePageSize + 1, to: Math.min((page + 1) * effectivePageSize, filtered.length), total: filtered.length })}</span><IconButton disabled={page === 0} icon="left" label={t('tech.previous')} onClick={() => setPage((current) => Math.max(0, current - 1))} /><IconButton disabled={page + 1 >= pageCount} icon="right" label={t('tech.next')} onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))} /></div>
        </div>
      </main>
      {canEdit && editingItem && <TechniqueEditor item={editingItem} tags={tags} canDelete={items.some((item) => item.id === editingItem.id)} onClose={() => setEditingItem(null)} onDelete={() => requestDelete({ kind: 'technique', id: editingItem.id, title: localize(editingItem, language).title })} onSave={saveTechnique} />}
      {canEditTags && editingTag && <TagEditor tag={editingTag} canDelete={tags.some((tag) => tag.id === editingTag.id)} onClose={() => setEditingTag(null)} onDelete={() => requestDelete({ kind: 'tag', id: editingTag.id, title: tagTitle(editingTag, language) })} onSave={saveTag} />}
      {deleteTarget && <DeleteConfirmDialog target={deleteTarget} usage={usageFor(deleteTarget)} onCancel={() => setDeleteTarget(null)} onConfirm={confirmDelete} />}
    </>
  );
}

function LanguageTabs({ selected, onSelect }: { selected: Language; onSelect: (language: Language) => void }) {
  const { t } = useI18n();
  return <div aria-label={t('language.select')} className="mb-4 flex gap-2 overflow-x-auto border-b border-slate-700 pb-2" role="tablist">{languages.map((language) => <button aria-selected={selected === language} className={`flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-sm ${selected === language ? 'bg-primary/15 text-primary' : 'text-slate-300 hover:bg-slate-700'}`} key={language} onClick={() => onSelect(language)} role="tab" type="button"><FlagIcon language={language} /><span className="uppercase">{language}</span></button>)}</div>;
}

function LanguageStatusBadges({ status }: { status?: LanguageStatusMap }) {
  const { t } = useI18n();
  return <span aria-label={t('tech.translationStatus')} className="inline-flex items-center gap-1.5">{languages.map((language) => {
    const state = status?.[language];
    const date = state?.updatedAt ? new Date(state.updatedAt).toLocaleDateString() : t('tech.notUpdated');
    return <span className={`inline-flex h-7 min-w-7 items-center justify-center gap-0.5 rounded-md border px-1 text-[10px] ${state?.needsUpdate ? 'border-amber-700 text-amber-200' : 'border-slate-700 text-slate-400'}`} key={language} title={`${language.toUpperCase()} · ${date}${state?.needsUpdate ? ` · ${t('tech.translationNeedsUpdate')}` : ''}`}><FlagIcon language={language} />{state?.needsUpdate && <span aria-hidden="true">!</span>}</span>;
  })}</span>;
}

function LanguageStatusDetails({ status, language }: { status?: LanguageStatusMap; language: Language }) {
  const { t } = useI18n();
  const current = status?.[language];
  return <div className="mb-4 flex flex-wrap items-center gap-2 text-sm"><span className="text-slate-400">{t('tech.lastUpdated', { date: current?.updatedAt ? new Date(current.updatedAt).toLocaleString() : t('tech.notUpdated') })}</span>{current?.needsUpdate && <span className="text-amber-200">{t('tech.translationNeedsUpdate')}</span>}</div>;
}

function LanguageUpdateDialog({ edited, onCancel, onConfirm }: { edited: readonly Language[]; onCancel: () => void; onConfirm: (selected: Language[]) => void }) {
  const { t } = useI18n();
  const available = languages.filter((language) => !edited.includes(language));
  const [selected, setSelected] = useState<Language[]>(() => {
    const preferences = loadUpdatePreferences();
    return available.filter((language) => preferences[language] === true);
  });

  function toggle(language: Language) {
    setSelected((current) => {
      const next = current.includes(language) ? current.filter((item) => item !== language) : [...current, language];
      const preferences = loadUpdatePreferences();
      preferences[language] = next.includes(language);
      try {
        localStorage.setItem(preferenceKey, JSON.stringify(preferences));
      } catch {
        // Continue with the in-memory selection if browser storage is unavailable.
      }
      return next;
    });
  }

  return <Modal actions={<><IconButton icon="close" label={t('exam.cancel')} onClick={onCancel} /><IconButton className="border-primary bg-primary text-white hover:bg-primary-hover" icon="check" label={t('tech.confirmLanguageUpdates')} onClick={() => onConfirm(selected)} /></>} onClose={onCancel} title={t('tech.languageUpdateTitle')}>
    <p className="mb-3 text-sm text-slate-400">{t('tech.languageUpdateHint')}</p>
    <div className="space-y-2">{available.map((language) => <div className="flex items-center justify-between rounded-md border border-slate-700 px-3 py-2.5" key={language}><span className="flex items-center gap-3"><FlagIcon language={language} /><span className="uppercase text-sm text-slate-200">{language}</span></span><Switch checked={selected.includes(language)} label={t('tech.markLanguageForUpdate', { language: language.toUpperCase() })} onChange={() => toggle(language)} /></div>)}</div>
  </Modal>;
}

function DeleteConfirmDialog({ target, usage, onCancel, onConfirm }: { target: DeleteTarget; usage: ItemUsage; onCancel: () => void; onConfirm: () => void }) {
  const { t } = useI18n();
  return <Modal actions={<><IconButton icon="close" label={t('exam.cancel')} onClick={onCancel} /><IconButton className="border-red-800 bg-red-950/30 text-red-200 hover:bg-red-950/60" icon="delete" label={t('tech.confirmDelete')} onClick={onConfirm} /></>} onClose={onCancel} title={t('tech.deleteTitle')}>
    <p>{t('tech.deleteConfirm', { name: target.title, exams: usage.exams, candidates: usage.candidates, techniques: usage.techniques })}</p>
  </Modal>;
}

function TechniqueEditor({ item, tags, canDelete, onClose, onDelete, onSave }: { item: Technique; tags: Tag[]; canDelete: boolean; onClose: () => void; onDelete: () => void; onSave: (item: Technique) => void }) {
  const { language, t } = useI18n();
  const [draft, setDraft] = useState(item);
  const [editLanguage, setEditLanguage] = useState<Language>(language);
  const [edited, setEdited] = useState<Language[]>([]);
  const [showUpdates, setShowUpdates] = useState(false);
  const current = localizedText(draft, editLanguage);

  function changeLocalized(values: { title: string; teaser: string; details: string }) {
    const changed = current.title !== values.title || current.teaser !== values.teaser || current.details !== values.details;
    if (!changed) return;
    setEdited((previous) => previous.includes(editLanguage) ? previous : [...previous, editLanguage]);
    if (editLanguage === 'de') {
      setDraft((currentDraft) => ({ ...currentDraft, title: values.title, teaser: values.teaser, details: values.details || undefined, languageStatus: markLanguageEdited(currentDraft.languageStatus, editLanguage) }));
      return;
    }
    const key = editLanguage as TranslationLanguage;
    setDraft((currentDraft) => ({ ...currentDraft, languageStatus: markLanguageEdited(currentDraft.languageStatus, editLanguage), translations: { ...currentDraft.translations, [key]: { ...currentDraft.translations?.[key], title: values.title, teaser: values.teaser || undefined, details: values.details || undefined } } }));
  }

  function toggleTag(id: string) {
    setDraft((currentDraft) => ({ ...currentDraft, tags: currentDraft.tags.includes(id) ? currentDraft.tags.filter((tagId) => tagId !== id) : [...currentDraft.tags, id] }));
  }

  function requestSave() {
    const changedLanguages = edited.filter((language) => JSON.stringify(localizedText(draft, language)) !== JSON.stringify(localizedText(item, language)));
    if (changedLanguages.length && languages.some((language) => !changedLanguages.includes(language))) {
      setEdited(changedLanguages);
      setShowUpdates(true);
    }
    else onSave(draft);
  }

  return <Modal onClose={onClose} size="large" title={t('tech.edit')}>
    <LanguageTabs onSelect={setEditLanguage} selected={editLanguage} />
    <LanguageStatusDetails language={editLanguage} status={draft.languageStatus} />
    <div className="grid gap-4 lg:grid-cols-2"><div className="space-y-4">
      <label className="block text-sm font-medium text-slate-300">{t('tech.name')}<input className="mt-1 min-h-11 w-full rounded-md border border-slate-600 bg-field px-3 text-white outline-none focus:border-primary" onChange={(event) => changeLocalized({ ...current, title: event.target.value })} value={current.title} /></label>
      <label className="block text-sm font-medium text-slate-300">{t('tech.teaser')}<textarea className="mt-1 min-h-20 w-full resize-y rounded-md border border-slate-600 bg-field px-3 py-2 text-white outline-none focus:border-primary" maxLength={200} onChange={(event) => changeLocalized({ ...current, teaser: event.target.value })} value={current.teaser} /><span className="text-xs text-slate-500">{t('tech.characters', { count: current.teaser.length })}</span></label>
      <div className="text-sm font-medium text-slate-300">{t('tech.details')}<div className="mt-1"><RichTextEditor onChange={(details) => changeLocalized({ ...current, details })} value={current.details} /></div></div>
    </div><div>
      <fieldset><legend className="mb-2 text-sm font-semibold text-slate-300">{t('tech.tags')}</legend><div className="flex max-h-80 flex-wrap gap-2 overflow-y-auto">{tags.map((tag) => {
        const active = draft.tags.includes(tag.id);
        return <button aria-pressed={active} className={`rounded-full border px-3 py-1.5 text-sm ${active ? 'border-primary bg-primary/15 text-primary' : 'border-slate-600 text-slate-300 hover:bg-slate-700'}`} key={tag.id} onClick={() => toggleTag(tag.id)} type="button">{tagTitle(tag, language)}</button>;
      })}{tags.length === 0 && <span className="text-sm text-slate-400">{t('tech.noTags')}</span>}</div></fieldset>
    </div></div>
    <div className="mt-5 flex justify-end gap-2 border-t border-slate-700 pt-4">{canDelete && <IconButton icon="delete" label={t('tech.delete')} onClick={onDelete} />}<IconButton icon="close" label={t('exam.cancel')} onClick={onClose} /><IconButton className="border-primary bg-primary text-white hover:bg-primary-hover" disabled={!draft.title.trim()} icon="save" label={t('tech.save')} onClick={requestSave} /></div>
    {showUpdates && <LanguageUpdateDialog edited={edited} onCancel={() => setShowUpdates(false)} onConfirm={(selected) => { onSave(withNeedsUpdate(draft, selected)); setShowUpdates(false); }} />}
  </Modal>;
}

function TagEditor({ tag, canDelete, onClose, onDelete, onSave }: { tag: Tag; canDelete: boolean; onClose: () => void; onDelete: () => void; onSave: (tag: Tag) => void }) {
  const { language, t } = useI18n();
  const [draft, setDraft] = useState(tag);
  const [editLanguage, setEditLanguage] = useState<Language>(language);
  const [edited, setEdited] = useState<Language[]>([]);
  const [showUpdates, setShowUpdates] = useState(false);
  const title = localizedTagText(draft, editLanguage);

  function changeText(value: string) {
    if (title === value) return;
    setEdited((previous) => previous.includes(editLanguage) ? previous : [...previous, editLanguage]);
    if (editLanguage === 'de') setDraft((current) => ({ ...current, title: value, languageStatus: markLanguageEdited(current.languageStatus, editLanguage) }));
    else {
      const key = editLanguage as TranslationLanguage;
      setDraft((current) => ({ ...current, languageStatus: markLanguageEdited(current.languageStatus, editLanguage), translations: { ...current.translations, [key]: { ...current.translations?.[key], title: value } } }));
    }
  }

  function requestSave() {
    const changedLanguages = edited.filter((language) => localizedTagText(draft, language) !== localizedTagText(tag, language));
    if (changedLanguages.length && languages.some((language) => !changedLanguages.includes(language))) {
      setEdited(changedLanguages);
      setShowUpdates(true);
    }
    else onSave(draft);
  }

  return <Modal onClose={onClose} size="large" title={t('tech.edit')}>
    <LanguageTabs onSelect={setEditLanguage} selected={editLanguage} />
    <LanguageStatusDetails language={editLanguage} status={draft.languageStatus} />
    <label className="block text-sm font-medium text-slate-300">{t('tech.name')}<input autoFocus className="mt-1 min-h-11 w-full rounded-md border border-slate-600 bg-field px-3 text-white outline-none focus:border-primary" onChange={(event) => changeText(event.target.value)} value={title} /></label>
    <div className="mt-5 space-y-3 rounded-lg border border-slate-700 p-3">
      <label className="flex min-h-10 items-center gap-3 text-sm text-slate-200"><input checked={draft.isExamLevel} className="h-4 w-4 accent-primary" onChange={(event) => setDraft((current) => ({ ...current, isExamLevel: event.target.checked }))} type="checkbox" />{t('tech.examLevel')}</label>
      <label className="flex min-h-10 items-center gap-3 text-sm text-slate-200"><input checked={draft.isGeneralTask} className="h-4 w-4 accent-primary" onChange={(event) => setDraft((current) => ({ ...current, isGeneralTask: event.target.checked }))} type="checkbox" />{t('tech.generalTask')}</label>
    </div>
    <div className="mt-5 flex justify-end gap-2 border-t border-slate-700 pt-4">{canDelete && <IconButton icon="delete" label={t('tech.delete')} onClick={onDelete} />}<IconButton icon="close" label={t('exam.cancel')} onClick={onClose} /><IconButton className="border-primary bg-primary text-white hover:bg-primary-hover" disabled={!draft.title.trim()} icon="save" label={t('tech.save')} onClick={requestSave} /></div>
    {showUpdates && <LanguageUpdateDialog edited={edited} onCancel={() => setShowUpdates(false)} onConfirm={(selected) => { onSave(withNeedsUpdate(draft, selected)); setShowUpdates(false); }} />}
  </Modal>;
}
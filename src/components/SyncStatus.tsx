import { useI18n } from '../i18n/I18nProvider';
import type { SyncState } from '../lib/sync/useSync';

export function SyncStatus({ state }: { state: SyncState }) {
  const { t } = useI18n();
  if (state.online && state.pending === 0 && !state.failed) return null;
  const label = !state.online
    ? t('sync.offline', { count: state.pending })
    : state.syncing
      ? t('sync.syncing')
      : state.failed
        ? t('sync.failed', { count: state.pending })
        : t('sync.pending', { count: state.pending });
  return (
    <div aria-live="polite" className="fixed bottom-3 left-3 z-30 rounded-full border border-amber-700 bg-panel px-3 py-1.5 text-xs font-medium text-amber-200 print:hidden" role="status">
      {label}
    </div>
  );
}

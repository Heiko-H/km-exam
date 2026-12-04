import type { MessageKey } from '../i18n/messages';
import { useI18n } from '../i18n/I18nProvider';

export const PERMISSION_GROUPS: readonly (readonly string[])[] = [
  ['is_admin'],
  ['read_techniques', 'write_techniques'],
  ['participate_exams', 'create_exams'],
  ['read_news', 'write_news'],
  ['read_events', 'write_events'],
  ['edit_users'],
  ['write_tags'],
  ['experimental_features'],
];

export function PermissionChips({ permissions }: { permissions: readonly string[] }) {
  const { t } = useI18n();
  const selected = PERMISSION_GROUPS.flat().filter((code) => permissions.includes(code));

  return <span className="flex flex-wrap gap-1.5">
    {selected.length > 0
      ? selected.map((code) => <span className="rounded-full border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs text-slate-200" key={code}>{t(`perm.${code}` as MessageKey)}</span>)
      : <span className="rounded-full border border-slate-700 px-2.5 py-1 text-xs text-slate-400">{t('users.noPermissions')}</span>}
  </span>;
}

interface PermissionGridProps {
  selected: readonly string[];
  effective?: readonly string[];
  disabled?: boolean;
  hideAdmin?: boolean;
  canToggle?: (code: string) => boolean;
  onToggle?: (code: string, checked: boolean) => void;
}

export function PermissionGrid({ selected, effective = selected, disabled = false, hideAdmin = false, canToggle, onToggle }: PermissionGridProps) {
  const { t } = useI18n();
  const groups = PERMISSION_GROUPS.map((group) => group.filter((code) => !(hideAdmin && code === 'is_admin'))).filter((group) => group.length > 0);

  return <div className="space-y-2">
    {groups.map((group) => <div className={`grid gap-2 ${group.length > 1 ? 'sm:grid-cols-2' : ''}`} key={group.join('-')}>
      {group.map((code) => {
        const isSelected = selected.includes(code);
        const isEffective = effective.includes(code);
        return <label className="flex min-h-11 items-center gap-2 rounded-md border border-slate-700 px-3 text-sm text-slate-200" key={code}>
          {onToggle && <input checked={isSelected} className="accent-primary" disabled={disabled || (canToggle ? !canToggle(code) : false)} onChange={(event) => onToggle(code, event.target.checked)} type="checkbox" />}
          <span className="min-w-0 flex-1">{t(`perm.${code}` as MessageKey)}</span>
          {!isSelected && isEffective && <span className="shrink-0 text-xs text-slate-400">{t('users.permissionInherited')}</span>}
        </label>;
      })}
    </div>)}
  </div>;
}
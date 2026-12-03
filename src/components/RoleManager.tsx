import { useEffect, useState, type FormEvent } from 'react';
import type { Profile, Role } from '../lib/types';
import type { AppRoute } from './NavigationMenu';
import { PageHeader } from './PageHeader';
import { Modal } from './Modal';
import { ConfirmModal } from './ConfirmModal';
import { useI18n } from '../i18n/I18nProvider';
import { supabase } from '../lib/supabase';
import { deleteRole, loadUserAdminData, saveRole, type UserAdminData } from '../lib/db/repository';
import { PermissionGrid, PERMISSION_GROUPS } from './PermissionGrid';
import { IconButton } from './Icons';
import type { MessageKey } from '../i18n/messages';

interface RoleManagerProps {
  currentUser: Profile;
  onNavigate: (route: AppRoute) => void;
  onLock: () => void;
  embedded?: boolean;
  onChanged?: () => void;
}

const fieldClass = 'mt-1.5 min-h-11 w-full rounded-md border border-slate-600 bg-field px-3 text-white disabled:opacity-60';

function newRole(): Role {
  return { id: crypto.randomUUID(), name: '', description: '', is_default: false, permissions: [], modification_date: new Date().toISOString() };
}

export function RoleManager({ currentUser, onNavigate, onLock, embedded = false, onChanged }: RoleManagerProps) {
  const { t } = useI18n();
  const [data, setData] = useState<UserAdminData | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [editing, setEditing] = useState<{ role: Role; previous: string[]; isNew: boolean } | null>(null);
  const [deleting, setDeleting] = useState<Role | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function reload() {
    try {
      setData(await loadUserAdminData(supabase));
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }

  useEffect(() => { void reload(); }, []);

  async function run(action: () => Promise<void>, message: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
      setStatus(message);
      setEditing(null);
      await reload();
      await onChanged?.();
    } catch (reason) {
      setError(t('users.error.server', { message: reason instanceof Error ? reason.message : String(reason) }));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    if (!editing.role.name.trim()) {
      setError(t('roles.nameRequired'));
      return;
    }
    const role = { ...editing.role, name: editing.role.name.trim(), modification_date: new Date().toISOString() };
    void run(() => saveRole(supabase, role, editing.previous), t('roles.saved'));
  }

  function update(patch: Partial<Role>) {
    setEditing((current) => current ? { ...current, role: { ...current.role, ...patch } } : current);
  }

  return (
    <>
      {!embedded && <PageHeader activeRoute="users" examinerShortcode={currentUser.shortcode} onLock={onLock} onNavigate={onNavigate} title={t('roles.title')} />}
      <div className={embedded ? 'space-y-5' : 'app-container space-y-5 py-5 sm:py-8'}>
        {error && !editing && <p aria-live="polite" className="rounded-md border border-red-800 bg-red-950/30 p-3 text-sm text-red-200">{error}</p>}
        {status && <p aria-live="polite" className="rounded-md border border-emerald-800 bg-emerald-950/30 p-3 text-sm text-emerald-200">{status}</p>}
        {loadFailed && <p className="rounded-xl border border-amber-800 bg-panel p-4 text-amber-200">{t('access.loadError')}</p>}
        <IconButton className="border-primary bg-primary text-white hover:bg-primary-hover" icon="plus" label={t('roles.new')} onClick={() => { setError(''); setEditing({ role: newRole(), previous: [], isNew: true }); }} />
        {data && (data.roles.length === 0 ? <p className="rounded-xl border border-slate-700 bg-panel p-6 text-slate-400">{t('roles.empty')}</p> : (
          <ul className="divide-y divide-slate-700/80 overflow-hidden rounded-xl border border-slate-700 bg-panel">
            {data.roles.map((role) => {
              const userCount = Object.values(data.roleIds).filter((ids) => ids.includes(role.id)).length;
              return (
                <li className="flex flex-wrap items-center gap-3 px-4 py-3" key={role.id}>
                  <button className="min-w-0 flex-1 text-left" onClick={() => { setError(''); setEditing({ role, previous: role.permissions, isNew: false }); }} type="button">
                    <span className="block font-semibold text-white">{role.name}{role.is_default && <span className="ml-2 rounded-full border border-primary/60 px-2 py-0.5 text-xs text-primary">{t('roles.defaultBadge')}</span>}</span>
                    {role.description && <span className="block text-sm text-slate-400">{role.description}</span>}
                    <span className="mt-2 flex flex-wrap gap-1.5">{PERMISSION_GROUPS.flat().filter((code) => role.permissions.includes(code)).map((code) => <span className="rounded-full border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs text-slate-200" key={code}>{t(`perm.${code}` as MessageKey)}</span>)}</span>
                  </button>
                  <span className="text-xs text-slate-400">{t('roles.userCount', { count: userCount })}</span>
                  <IconButton className="border-red-900 text-red-300 hover:bg-red-950/40" icon="delete" label={t('roles.delete')} onClick={() => setDeleting(role)} />
                </li>
              );
            })}
          </ul>
        ))}
      </div>
      {editing && (
        <Modal actions={<>
          <IconButton icon="close" label={t('events.cancel')} onClick={() => setEditing(null)} />
          <IconButton className="border-primary bg-primary text-white hover:bg-primary-hover" disabled={busy} form="role-editor" icon="save" label={t('events.save')} type="submit" />
        </>} onClose={() => setEditing(null)} title={editing.isNew ? t('roles.new') : t('roles.edit')}>
          <form className="space-y-4" id="role-editor" onSubmit={submit}>
            {error && <p aria-live="polite" className="rounded-md border border-red-800 bg-red-950/30 p-3 text-sm text-red-200">{error}</p>}
            <label className="block text-sm text-slate-300">{t('roles.name')}<input className={fieldClass} disabled={busy} onChange={(e) => update({ name: e.target.value })} required value={editing.role.name} /></label>
            <label className="block text-sm text-slate-300">{t('roles.description')}<input className={fieldClass} disabled={busy} onChange={(e) => update({ description: e.target.value })} value={editing.role.description} /></label>
            <label className="inline-flex min-h-10 items-center gap-2 text-sm text-slate-200">
              <input checked={editing.role.is_default} className="accent-primary" disabled={busy} onChange={(e) => update({ is_default: e.target.checked })} type="checkbox" />
              {t('roles.default')}
            </label>
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-slate-300">{t('roles.permissions')}</legend>
              <PermissionGrid
                disabled={busy}
                hideAdmin
                onToggle={(code, checked) => update({ permissions: checked ? [...editing.role.permissions, code] : editing.role.permissions.filter((item) => item !== code) })}
                selected={editing.role.permissions}
              />
              <p className="mt-2 text-xs text-slate-500">{t('roles.adminHint')}</p>
            </fieldset>
          </form>
        </Modal>
      )}
      {deleting && (
        <ConfirmModal
          cancelLabel={t('events.cancel')}
          confirmLabel={t('roles.delete')}
          message={t('roles.confirmDelete', { name: deleting.name })}
          onCancel={() => setDeleting(null)}
          onConfirm={() => { const role = deleting; setDeleting(null); void run(() => deleteRole(supabase, role.id), t('roles.deleted')); }}
          title={t('roles.delete')}
        />
      )}
    </>
  );
}

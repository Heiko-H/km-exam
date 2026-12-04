import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Profile } from '../lib/types';
import type { AppRoute } from './NavigationMenu';
import { PageHeader } from './PageHeader';
import { Modal } from './Modal';
import { ConfirmModal } from './ConfirmModal';
import { CountryCombobox } from './CountryCombobox';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/messages';
import { supabase } from '../lib/supabase';
import { AdminUsersError, callAdminUsers, loadUserAdminData, saveProfile, saveUserAccess, type UserAdminData } from '../lib/db/repository';
import { canAssignPermission, canManageUser, expandPermissions, MIN_PASSWORD_LENGTH, usePermissions } from '../lib/permissions';
import { IconButton } from './Icons';
import { PermissionChips, PermissionGrid } from './PermissionGrid';
import { RoleManager } from './RoleManager';

interface UserManagerProps {
  currentUser: Profile;
  onNavigate: (route: AppRoute) => void;
  onLock: () => void;
  onProfilesChange: (profiles: Profile[]) => void;
}

const fieldClass = 'mt-1.5 min-h-11 w-full rounded-md border border-slate-600 bg-field px-3 text-white disabled:opacity-60';
const errorCodes = ['forbidden', 'admin_only', 'last_admin', 'self_delete', 'self_block', 'invalid_input', 'outdated'];

export function permissionLabel(t: (key: MessageKey) => string, code: string): string {
  return t(`perm.${code}` as MessageKey);
}

export function UserManager({ currentUser, onNavigate, onLock, onProfilesChange }: UserManagerProps) {
  const { t, language } = useI18n();
  const { permissions } = usePermissions();
  const [data, setData] = useState<UserAdminData | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'users' | 'roles'>('users');
  const [creating, setCreating] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  const describeError = useCallback((reason: unknown) => {
    if (reason instanceof AdminUsersError && errorCodes.includes(reason.code)) return t(`users.error.${reason.code}` as MessageKey);
    const message = reason instanceof Error ? reason.message : String(reason);
    if (/last administrator/i.test(message)) return t('users.error.last_admin');
    return t('users.error.server', { message });
  }, [t]);

  const reload = useCallback(async () => {
    try {
      const next = await loadUserAdminData(supabase);
      setData(next);
      setLoadFailed(false);
      onProfilesChange(next.profiles);
    } catch {
      setLoadFailed(true);
    }
  }, [onProfilesChange]);

  useEffect(() => { void reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const collator = useMemo(() => new Intl.Collator(language, { sensitivity: 'base' }), [language]);
  const visibleProfiles = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(language);
    return (data?.profiles ?? [])
      .filter((item) => !needle || [item.name, item.shortcode, item.email].some((value) => value.toLocaleLowerCase(language).includes(needle)))
      .sort((left, right) => collator.compare(left.name, right.name));
  }, [collator, data, language, query]);

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !newUserEmail.trim() || !newUserName.trim()) return;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const { userId } = await callAdminUsers(supabase, { action: 'create', email: newUserEmail.trim(), name: newUserName.trim() });
      setStatus(t('users.created'));
      setNewUserEmail('');
      setNewUserName('');
      setCreating(false);
      await reload();
      if (userId) setEditingId(userId);
    } catch (reason) {
      setError(describeError(reason));
    } finally {
      setBusy(false);
    }
  }

  const editing = data?.profiles.find((item) => item.id === editingId);

  return (
    <>
      <PageHeader activeRoute="users" examinerShortcode={currentUser.shortcode} onLock={onLock} onNavigate={onNavigate} title={t('users.title')} />
      <main className="app-container space-y-5 py-5 sm:py-8">
        {error && <p aria-live="polite" className="rounded-md border border-red-800 bg-red-950/30 p-3 text-sm text-red-200">{error}</p>}
        {status && <p aria-live="polite" className="rounded-md border border-emerald-800 bg-emerald-950/30 p-3 text-sm text-emerald-200">{status}</p>}
        {loadFailed && <p className="rounded-xl border border-amber-800 bg-panel p-4 text-amber-200">{t('access.loadError')}</p>}
        <div className="inline-flex rounded-lg border border-slate-700 bg-panel p-1" role="tablist">
          <button aria-selected={tab === 'users'} className={`rounded-md px-4 py-2 text-sm font-medium ${tab === 'users' ? 'bg-primary text-white' : 'text-slate-300'}`} onClick={() => setTab('users')} role="tab" type="button">{t('users.tabUsers')}</button>
          <button aria-selected={tab === 'roles'} className={`rounded-md px-4 py-2 text-sm font-medium ${tab === 'roles' ? 'bg-primary text-white' : 'text-slate-300'}`} onClick={() => setTab('roles')} role="tab" type="button">{t('users.tabRoles')}</button>
        </div>
        {tab === 'users' ? <>
          <div className="flex items-end gap-3">
            <label className="block flex-1 text-sm text-slate-300">{t('users.search')}
              <input className={fieldClass} onChange={(e) => setQuery(e.target.value)} value={query} />
            </label>
            <IconButton icon="plus" label={t('users.new')} onClick={() => setCreating(true)} />
          </div>
          {data && (visibleProfiles.length === 0 ? <p className="rounded-xl border border-slate-700 bg-panel p-6 text-slate-400">{t('users.empty')}</p> : (
          <ul className="divide-y divide-slate-700/80 overflow-hidden rounded-xl border border-slate-700 bg-panel">
            {visibleProfiles.map((profile) => {
              const isAdmin = (data.direct[profile.id] ?? []).includes('is_admin');
              const roleNames = (data.roleIds[profile.id] ?? []).map((id) => data.roles.find((role) => role.id === id)?.name).filter(Boolean);
              return (
                <li key={profile.id}>
                  <button className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-slate-800/70" onClick={() => setEditingId(profile.id)} type="button">
                    <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-bold text-primary">{profile.shortcode}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-white">{profile.name}</span>
                      <span className="block truncate text-xs text-slate-400">{profile.email}</span>
                    </span>
                    {isAdmin && <span className="rounded-full border border-amber-700 px-2 py-0.5 text-xs text-amber-200">{t('users.admin')}</span>}
                    {profile.id === currentUser.id && <span className="rounded-full border border-slate-600 px-2 py-0.5 text-xs text-slate-300">{t('users.you')}</span>}
                    {profile.blocked && <span className="rounded-full border border-red-800 px-2 py-0.5 text-xs text-red-300">{t('users.blocked')}</span>}
                    {roleNames.map((name) => <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-300" key={name}>{name}</span>)}
                    <PermissionChips permissions={profile.permissions} />
                  </button>
                </li>
              );
            })}
          </ul>
          ))}
        </> : <RoleManager currentUser={currentUser} embedded onChanged={reload} onLock={onLock} onNavigate={onNavigate} />}
      </main>
      {creating && <Modal actions={<>
        <button className="min-h-10 rounded-md border border-slate-600 px-4 text-slate-200" disabled={busy} onClick={() => setCreating(false)} type="button">{t('events.cancel')}</button>
        <button className="min-h-10 rounded-md bg-primary px-4 font-semibold text-white disabled:opacity-50" disabled={busy} form="new-user-form" type="submit">{t('users.create')}</button>
      </>} onClose={() => setCreating(false)} title={t('users.new')}>
        <form className="space-y-4" id="new-user-form" onSubmit={createUser}>
          {error && <p aria-live="polite" className="rounded-md border border-red-800 bg-red-950/30 p-3 text-sm text-red-200">{error}</p>}
          <label className="block text-sm text-slate-300">{t('profile.name')}<input autoFocus className={fieldClass} disabled={busy} onChange={(event) => setNewUserName(event.target.value)} required value={newUserName} /></label>
          <label className="block text-sm text-slate-300">{t('profile.email')}<input className={fieldClass} disabled={busy} onChange={(event) => setNewUserEmail(event.target.value)} required type="email" value={newUserEmail} /></label>
        </form>
      </Modal>}
      {editing && data && (
        <UserEditor
          callerId={currentUser.id}
          callerPermissions={permissions}
          data={data}
          describeError={describeError}
          key={editing.id}
          onClose={() => setEditingId(null)}
          onSaved={async (message) => { setStatus(message); setError(''); await reload(); }}
          profile={editing}
        />
      )}
    </>
  );
}

interface UserEditorProps {
  profile: Profile;
  data: UserAdminData;
  callerId: string;
  callerPermissions: readonly string[];
  describeError: (reason: unknown) => string;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}

function UserEditor({ profile, data, callerId, callerPermissions, describeError, onClose, onSaved }: UserEditorProps) {
  const { t, language } = useI18n();
  const initialDirect = data.direct[profile.id] ?? [];
  const initialRoles = data.roleIds[profile.id] ?? [];
  const targetIsAdmin = initialDirect.includes('is_admin');
  const context = { callerId, callerPermissions, targetId: profile.id, targetIsAdmin };
  const canEdit = canManageUser(context);
  const canAdminister = canEdit && canManageUser({ ...context, targetId: undefined });
  const canBlock = canAdminister && profile.id !== callerId;
  const [name, setName] = useState(profile.name);
  const [shortcode, setShortcode] = useState(profile.shortcode);
  const [country, setCountry] = useState(profile.country);
  const [details, setDetails] = useState(profile.details);
  const [direct, setDirect] = useState<string[]>(initialDirect);
  const [roleIds, setRoleIds] = useState<string[]>(initialRoles);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const effective = useMemo(() => expandPermissions([
    ...direct,
    ...data.roles.filter((role) => roleIds.includes(role.id)).flatMap((role) => role.permissions),
  ]), [data.roles, direct, roleIds]);

  function toggle(list: string[], value: string, checked: boolean) {
    return checked ? [...new Set([...list, value])] : list.filter((item) => item !== value);
  }

  async function run(action: () => Promise<void>, message: string, close = true) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
      await onSaved(message);
      if (close) onClose();
    } catch (reason) {
      setError(describeError(reason));
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !shortcode.trim()) return;
    void run(async () => {
      await saveProfile(supabase, { ...profile, name: name.trim(), shortcode: shortcode.trim().toUpperCase(), country, details, modification_date: new Date().toISOString() });
      if (canAdminister) await saveUserAccess(supabase, profile.id, { direct: initialDirect, roleIds: initialRoles }, { direct, roleIds });
    }, t('users.saved'));
  }

  const title = canEdit ? t('users.edit') : t('users.view');
  const isSelf = profile.id === callerId;

  return (
    <>
      <Modal onClose={onClose} size="large" title={`${title}: ${profile.name}`}>
        <form className="space-y-5" id="user-editor" onSubmit={save}>
          {error && <p aria-live="polite" className="rounded-md border border-red-800 bg-red-950/30 p-3 text-sm text-red-200">{error}</p>}
          {!canEdit && <p className="rounded-md border border-amber-800 bg-amber-950/30 p-3 text-sm text-amber-200">{t('users.adminReadOnly')}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm text-slate-300">{t('profile.name')}<input className={fieldClass} disabled={!canEdit || busy} onChange={(e) => setName(e.target.value)} required value={name} /></label>
            <label className="text-sm text-slate-300">{t('profile.email')}<input className={fieldClass} disabled value={profile.email} /></label>
            <label className="text-sm text-slate-300">{t('profile.shortcode')}<input className={`${fieldClass} uppercase`} disabled={!canEdit || busy} maxLength={6} onChange={(e) => setShortcode(e.target.value)} required value={shortcode} /></label>
            {canEdit
              ? <CountryCombobox label={t('profile.country')} language={language} noResultsLabel={t('profile.countryNoResults')} onChange={setCountry} value={country} />
              : <label className="text-sm text-slate-300">{t('profile.country')}<input className={fieldClass} disabled value={country} /></label>}
          </div>
          <label className="block text-sm text-slate-300">{t('profile.details')}<textarea className="mt-1.5 min-h-20 w-full rounded-md border border-slate-600 bg-field px-3 py-2 text-white disabled:opacity-60" disabled={!canEdit || busy} onChange={(e) => setDetails(e.target.value)} value={details} /></label>
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-300">{t('users.roles')}</legend>
            {data.roles.length === 0 ? <p className="text-sm text-slate-400">{t('users.noRoles')}</p> : (
              <div className="grid gap-2 sm:grid-cols-2">
                {data.roles.map((role) => (
                  <label className="inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-700 px-3 text-sm text-slate-200" key={role.id}>
                    <input checked={roleIds.includes(role.id)} className="accent-primary" disabled={!canAdminister || busy} onChange={(e) => setRoleIds((current) => toggle(current, role.id, e.target.checked))} type="checkbox" />
                    {role.name}
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-300">{t('users.directPermissions')}</legend>
            <PermissionGrid
              disabled={!canAdminister || busy}
              effective={effective}
              canToggle={(code) => canAssignPermission(code, context)}
              onToggle={(code, checked) => setDirect((current) => toggle(current, code, checked))}
              selected={direct}
            />
          </fieldset>
          {canEdit && <div className="flex justify-end"><IconButton className="border-primary bg-primary text-white hover:bg-primary-hover" disabled={busy} icon="save" label={t('events.save')} type="submit" /></div>}
        </form>
        {canAdminister && (
          <div className="mt-6 grid gap-4 border-t border-slate-700 pt-5 sm:grid-cols-2">
            {!isSelf && <div className="sm:col-span-2"><IconButton disabled={busy || profile.blocked} icon="send" label={t('users.inviteSend')} onClick={() => void run(() => callAdminUsers(supabase, { action: 'invite', userId: profile.id }).then(() => undefined), t('users.inviteSent', { email: profile.email }), false)} /></div>}
            {canBlock && <div className="sm:col-span-2"><IconButton className={profile.blocked ? '' : 'border-red-900 text-red-300 hover:bg-red-950/40'} disabled={busy} icon={profile.blocked ? 'unlock' : 'lock'} label={profile.blocked ? t('users.unblock') : t('users.block')} onClick={() => void run(() => callAdminUsers(supabase, { action: profile.blocked ? 'unblock' : 'block' as const, userId: profile.id }).then(() => undefined), profile.blocked ? t('users.unblockedSuccess') : t('users.blockedSuccess'), false)} /></div>}
            <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void run(() => callAdminUsers(supabase, { action: 'setEmail', userId: profile.id, email: email.trim() }).then(() => undefined), t('users.emailSet'), false).then(() => setEmail('')); }}>
              <label className="block text-sm text-slate-300">{t('users.newEmail')}<input className={fieldClass} disabled={busy} onChange={(e) => setEmail(e.target.value)} required type="email" value={email} /></label>
              <IconButton disabled={busy} icon="mail" label={t('users.setEmail')} type="submit" />
            </form>
            <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void run(() => callAdminUsers(supabase, { action: 'setPassword', userId: profile.id, password }).then(() => undefined), t('users.passwordSet'), false).then(() => setPassword('')); }}>
              <label className="block text-sm text-slate-300">{t('users.newPassword')}<input autoComplete="new-password" className={fieldClass} disabled={busy} minLength={MIN_PASSWORD_LENGTH} onChange={(e) => setPassword(e.target.value)} required type="password" value={password} /></label>
              <IconButton disabled={busy} icon="save" label={t('users.setPassword')} type="submit" />
            </form>
            {!isSelf && <div className="sm:col-span-2"><IconButton className="border-red-900 text-red-300 hover:bg-red-950/40" disabled={busy} icon="delete" label={t('users.delete')} onClick={() => setConfirmDelete(true)} /></div>}
          </div>
        )}
      </Modal>
      {confirmDelete && (
        <ConfirmModal
          cancelLabel={t('events.cancel')}
          confirmLabel={t('users.delete')}
          message={t('users.confirmDelete', { name: profile.name })}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => { setConfirmDelete(false); void run(() => callAdminUsers(supabase, { action: 'delete', userId: profile.id }).then(() => undefined), t('users.deleted')); }}
          title={t('users.delete')}
        />
      )}
    </>
  );
}

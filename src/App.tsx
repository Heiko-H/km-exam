import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useI18n } from './i18n/I18nProvider';
import { Login } from './components/Login';
import { ResetPassword } from './components/ResetPassword';
import { Home } from './components/Home';
import { ExamsPage } from './components/ExamsPage';
import { TechniqueManager } from './components/TechniqueManager';
import { Placeholder } from './components/Placeholder';
import { Profile } from './components/Profile';
import { UserManager } from './components/UserManager';
import type { AppRoute } from './components/NavigationMenu';
import type { ExamData, ExamEvent, Profile as UserProfile, Tag, Technique } from './lib/types';
import { localDateString } from './lib/random';
import { isPasswordRecoveryLink } from './lib/authRedirect';
import { supabase } from './lib/supabase';
import { mergeByModificationDate } from './lib/dataStore';
import { createExecutor, loadMasterData, loadOwnProfile, pullEvents, saveProfile } from './lib/db/repository';
import { createPermissions, PermissionsProvider } from './lib/permissions';
import { clearAllCaches, loadSnapshot, saveSnapshot } from './lib/sync/localCache';
import { diffEvents } from './lib/sync/syncQueue';
import { useSync } from './lib/sync/useSync';
import { SyncStatus } from './components/SyncStatus';
import { normalizeEventLevels, removeTagFromEvents, removeTagFromTechniques, removeTechniqueFromEvents } from './lib/tags';
function mergeData(base: ExamData, incoming: ExamData): ExamData {
  return {
    techniques: mergeByModificationDate(base.techniques, incoming.techniques),
    tags: mergeByModificationDate(base.tags, incoming.tags),
    examiners: mergeByModificationDate(base.examiners, incoming.examiners),
    generalTasks: [],
  };
}

export default function App() {
  const { t } = useI18n();
  const [data, setData] = useState<ExamData | null>(null);
  const [events, setEvents] = useState<ExamEvent[]>([]);
  const [examiner, setExaminer] = useState<UserProfile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [route, setRoute] = useState<AppRoute>('home');
  const [checkingSession, setCheckingSession] = useState(true);
  const [checkingProfile, setCheckingProfile] = useState(false);
  const [loginError, setLoginError] = useState<'login.noExaminer' | 'login.sessionError' | 'login.blocked' | null>(null);
  const [passwordRecovery, setPasswordRecovery] = useState(() => isPasswordRecoveryLink(window.location.hash));

  const lockApp = useCallback((error?: 'login.blocked') => {
    setLoginError(error ?? null);
    setSession(null);
    setData(null);
    setEvents([]);
    setExaminer(null);
    setRoute('home');
    clearAllCaches();
    void supabase.auth.signOut();
  }, []);

  useEffect(() => {
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (event === 'SIGNED_IN') setLoginError(null);
      if (event === 'PASSWORD_RECOVERY' || isPasswordRecoveryLink(window.location.hash)) setPasswordRecovery(true);
      if (event === 'SIGNED_OUT') {
        setData(null);
        setEvents([]);
        setExaminer(null);
        setRoute('home');
      }
    });

    void supabase.auth.getSession().then(({ data: sessionData, error }) => {
      if (!active) return;
      if (error) setLoginError('login.sessionError');
      setSession(sessionData.session);
      setCheckingSession(false);
    }).catch(() => {
      if (!active) return;
      setLoginError('login.sessionError');
      setCheckingSession(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) {
      setCheckingProfile(false);
      setData(null);
      setExaminer(null);
      return;
    }

    let active = true;
    const userId = session.user.id;
    setCheckingProfile(true);
    async function loadExaminer() {
      try {
        const cached = loadSnapshot(userId);
        const cachedData = { techniques: [], tags: [], examiners: [], generalTasks: [], ...cached?.data };
        let currentExaminer: UserProfile | null;
        try {
          currentExaminer = await loadOwnProfile(supabase, userId);
        } catch (error) {
          // Offline: fall back to the cached profile including its permissions.
          currentExaminer = cachedData.examiners.find((item) => item.id === userId && Array.isArray(item.permissions)) ?? null;
          if (!currentExaminer) throw error;
        }
        if (!active) return;
        if (!currentExaminer) {
          lockApp('login.blocked');
          return;
        }
        if (currentExaminer.blocked) {
          lockApp('login.blocked');
          return;
        }
        setExaminer(currentExaminer);
        const ownProfile = currentExaminer;
        setData({
          ...cachedData,
          generalTasks: [],
          examiners: [...cachedData.examiners.filter((item) => item.id !== ownProfile.id), ownProfile],
        });
        setEvents((cached?.events ?? []).map(normalizeEventLevels));
        setRoute('home');
        setLoginError(null);
        setCheckingProfile(false);
      } catch {
        if (!active) return;
        setLoginError('login.sessionError');
        await supabase.auth.signOut();
      } finally {
        if (active) setCheckingProfile(false);
      }
    }
    void loadExaminer();

    return () => { active = false; };
  }, [session?.user.id, lockApp]);

  useEffect(() => {
    if (!session) return;
    let active = true;
    let checking = false;
    const checkBlocked = async () => {
      if (checking) return;
      checking = true;
      try {
        const profile = await loadOwnProfile(supabase, session.user.id);
        if (active && (!profile || profile.blocked)) lockApp('login.blocked');
      } catch {
        // Ignore network errors to avoid logging out while offline.
      } finally {
        checking = false;
      }
    };
    const onFocus = () => { void checkBlocked(); };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void checkBlocked();
    };
    const interval = window.setInterval(() => { void checkBlocked(); }, 60_000);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [session?.user.id, lockApp]);

  useEffect(() => {
    if (!session) return;
    const expectedDate = localDateString();
    let timeout = 0;
    const checkDate = () => {
      if (localDateString() !== expectedDate) lockApp();
    };
    timeout = window.setTimeout(checkDate, Math.max(1000, new Date().setHours(24, 0, 0, 0) - Date.now()));
    window.addEventListener('focus', checkDate);
    document.addEventListener('visibilitychange', checkDate);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener('focus', checkDate);
      document.removeEventListener('visibilitychange', checkDate);
    };
  }, [session, lockApp]);

  useEffect(() => {
    if (!session || !data) return;
    saveSnapshot(session.user.id, { data, events });
  }, [session, data, events]);

  const execute = useMemo(() => createExecutor(supabase), []);
  const pull = useCallback(() => pullEvents(supabase), []);
  const onPulled = useCallback((merge: (local: ExamEvent[]) => ExamEvent[]) => setEvents((current) => merge(current)), []);
  const { state: syncState, push, sync } = useSync({ userId: examiner && session ? session.user.id : null, execute, pull, onPulled });

  useEffect(() => {
    if (!session || !data) return;
    let active = true;
    void sync();
    void loadMasterData(supabase).then((remote) => {
      if (!active) return;
      setData((current) => ({ ...mergeData(current ?? remote, remote), examiners: remote.examiners }));
    }).catch(() => {
      // Offline: keep working with the cached snapshot.
    });
    return () => { active = false; };
  }, [route, session?.user.id, Boolean(data), sync]);

  if (checkingSession || (session && checkingProfile && !passwordRecovery)) {
    return <main className="p-8 text-center text-slate-300">{t('app.loading')}</main>;
  }
  if (passwordRecovery) {
    return <ResetPassword onComplete={() => {
      setPasswordRecovery(false);
      window.history.replaceState({}, document.title, new URL(import.meta.env.BASE_URL, window.location.origin).toString());
    }} />;
  }
  if (!session || !data || !examiner) return <Login externalError={loginError ? t(loginError) : undefined} />;

  const navigate = (nextRoute: AppRoute) => setRoute(nextRoute);
  const saveItem = (item: Technique) => {
    setData((current) => current ? ({ ...current, techniques: current.techniques.some((existing) => existing.id === item.id) ? current.techniques.map((existing) => existing.id === item.id ? item : existing) : [...current.techniques, item] }) : current);
    push([{ kind: 'saveTechnique', item }]);
  };
  const saveTag = (tag: Tag) => {
    setData((current) => current ? ({ ...current, tags: current.tags.some((existing) => existing.id === tag.id) ? current.tags.map((existing) => existing.id === tag.id ? tag : existing) : [...current.tags, tag] }) : current);
    push([{ kind: 'saveTag', tag }]);
  };
  const deleteItem = (id: string) => {
    setData((current) => current ? ({ ...current, techniques: current.techniques.filter((item) => item.id !== id) }) : current);
    setEvents((current) => removeTechniqueFromEvents(current, id));
    push([{ kind: 'deleteTechnique', id }]);
  };
  const deleteTag = (id: string) => {
    setData((current) => current ? ({
      ...current,
      tags: current.tags.filter((tag) => tag.id !== id),
      techniques: removeTagFromTechniques(current.techniques, id),
    }) : current);
    setEvents((current) => removeTagFromEvents(current, id));
    push([{ kind: 'deleteTag', id }]);
  };
  const saveExaminer = async (updated: UserProfile) => {
    await saveProfile(supabase, updated);

    const savedExaminer = { ...updated, email: examiner.email };
    setExaminer(savedExaminer);
    setData((current) => current ? ({ ...current, examiners: current.examiners.map((item) => item.id === savedExaminer.id ? savedExaminer : item) }) : current);
  };

  const changeEvents = (next: ExamEvent[]) => {
    const normalized = next.map(normalizeEventLevels);
    push(diffEvents(events, normalized, examiner.id));
    setEvents(normalized);
  };

  const updateProfiles = (profiles: UserProfile[]) => {
    setData((current) => current ? ({ ...current, examiners: profiles }) : current);
    const own = profiles.find((item) => item.id === examiner.id);
    if (own) setExaminer(own);
  };

  const { can } = createPermissions(examiner.permissions);
  let page: ReactNode;
  if (route === 'exams' && can('participate_exams')) page = <ExamsPage tags={data.tags} events={events} examiners={data.examiners} techniques={data.techniques} examiner={examiner} onEventsChange={changeEvents} onLock={lockApp} onNavigate={navigate} />;
  else if (route === 'techniques' && can('read_techniques')) page = <TechniqueManager activeRoute="techniques" canEdit={can('write_techniques')} canEditTags={can('write_tags')} events={events} items={data.techniques} tags={data.tags} onDeleteItem={deleteItem} onDeleteTag={deleteTag} onLock={lockApp} onNavigate={navigate} onSaveItem={saveItem} onSaveTag={saveTag} />;
  else if (route === 'profile') page = <Profile examiner={examiner} examiners={data.examiners} onLock={lockApp} onNavigate={navigate} onSave={saveExaminer} />;
  else if (route === 'users' && can('edit_users')) page = <UserManager currentUser={examiner} onLock={lockApp} onNavigate={navigate} onProfilesChange={updateProfiles} />;
  else if (route === 'training' || route === 'news' && can('read_news') || route === 'events' && can('read_events')) page = <Placeholder route={route} onLock={lockApp} onNavigate={navigate} />;
  else page = <Home activeRoute="home" examinerShortcode={examiner.shortcode} onLock={lockApp} onNavigate={navigate} />;
  return <PermissionsProvider permissions={examiner.permissions}>{page}<SyncStatus state={syncState} /></PermissionsProvider>;
}
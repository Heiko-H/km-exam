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
import type { AppRoute } from './components/NavigationMenu';
import type { ExamData, ExamEvent, Examiner, Tag, Technique } from './lib/types';
import { localDateString } from './lib/random';
import { isPasswordRecoveryLink } from './lib/authRedirect';
import { supabase } from './lib/supabase';
import { mergeByModificationDate } from './lib/dataStore';
import { examinerFromRow, type ExaminerRow } from './lib/db/mappers';
import { createExecutor, loadMasterData, pullEvents, saveExaminerProfile } from './lib/db/repository';
import { clearAllCaches, loadSnapshot, saveSnapshot } from './lib/sync/localCache';
import { diffEvents } from './lib/sync/syncQueue';
import { useSync } from './lib/sync/useSync';
import { SyncStatus } from './components/SyncStatus';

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
  const [examiner, setExaminer] = useState<Examiner | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [route, setRoute] = useState<AppRoute>('home');
  const [checkingSession, setCheckingSession] = useState(true);
  const [checkingProfile, setCheckingProfile] = useState(false);
  const [loginError, setLoginError] = useState<'login.noExaminer' | 'login.sessionError' | null>(null);
  const [passwordRecovery, setPasswordRecovery] = useState(() => isPasswordRecoveryLink(window.location.hash));

  const lockApp = useCallback(() => {
    setLoginError(null);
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
        const { data: row, error } = await supabase.from('examiners').select('*').eq('user_id', userId).maybeSingle();
        if (!active) return;
        if (error || !row) {
          setLoginError(error ? 'login.sessionError' : 'login.noExaminer');
          await supabase.auth.signOut();
          return;
        }

        const currentExaminer = examinerFromRow(row as ExaminerRow);
        const cached = loadSnapshot(userId);
        const cachedData = cached?.data ?? { techniques: [], tags: [], examiners: [], generalTasks: [] };
        setExaminer(currentExaminer);
        setData(mergeData(cachedData, { techniques: [], tags: [], examiners: [currentExaminer], generalTasks: [] }));
        setEvents(cached?.events ?? []);
        setRoute('home');
        setLoginError(null);
        setCheckingProfile(false);
        try {
          const remote = await loadMasterData(supabase);
          if (active) setData((current) => mergeData(current ?? cachedData, remote));
        } catch {
          // Offline: keep working with the cached snapshot.
        }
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
  }, [session?.user.id]);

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
  const { state: syncState, push } = useSync({ userId: examiner && session ? session.user.id : null, execute, pull, onPulled });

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
  const saveExaminer = async (updated: Examiner) => {
    await saveExaminerProfile(supabase, updated);

    const savedExaminer = { ...updated, email: examiner.email };
    setExaminer(savedExaminer);
    setData((current) => current ? ({ ...current, examiners: current.examiners.map((item) => item.id === savedExaminer.id ? savedExaminer : item) }) : current);
  };

  const changeEvents = (next: ExamEvent[]) => {
    push(diffEvents(events, next, examiner.id));
    setEvents(next);
  };

  let page: ReactNode;
  if (route === 'home') page = <Home activeRoute="home" examinerShortcode={examiner.shortcode} onLock={lockApp} onNavigate={navigate} />;
  else if (route === 'exams') page = <ExamsPage events={events} examiners={data.examiners} techniques={data.techniques} examiner={examiner} onEventsChange={changeEvents} onLock={lockApp} onNavigate={navigate} />;
  else if (route === 'techniques') page = <TechniqueManager activeRoute="techniques" canEdit={examiner.is_admin === true} items={data.techniques} tags={data.tags} onLock={lockApp} onNavigate={navigate} onSaveItem={saveItem} onSaveTag={saveTag} />;
  else if (route === 'profile') page = <Profile data={data} events={events} examiner={examiner} examiners={data.examiners} onLock={lockApp} onNavigate={navigate} onSave={saveExaminer} />;
  else page = <Placeholder route={route} onLock={lockApp} onNavigate={navigate} />;
  return <>{page}<SyncStatus state={syncState} /></>;
}
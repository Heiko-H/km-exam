import { useState, type FormEvent } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { supabase } from '../lib/supabase';
import { ForgotPassword } from './ForgotPassword';
import { LanguageSelect } from './LanguageSelect';

interface LoginProps {
  externalError?: string;
}

export function Login({ externalError }: LoginProps) {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<'login.error' | 'login.blocked' | null>(null);
  const [busy, setBusy] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (signInError) throw signInError;
      setPassword('');
    } catch (reason) {
      const authError = reason as { code?: string; message?: string };
      const blocked = authError.code === 'user_banned' || /banned|ban_duration/i.test(authError.message ?? '');
      setError(blocked ? 'login.blocked' : 'login.error');
      setPassword('');
    } finally {
      setBusy(false);
    }
  }

  if (showForgotPassword) return <ForgotPassword onBack={() => setShowForgotPassword(false)} />;

  return (
    <main className="app-container flex min-h-screen items-center py-10">
      <div className="fixed right-4 top-4 z-20">
        <LanguageSelect />
      </div>
      <section className="mx-auto w-full max-w-lg rounded-xl border border-slate-700 bg-panel p-6 sm:p-8">
        <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-primary">{t('login.brand')}</p>
        <h1 className="mb-2 text-2xl font-bold text-white">{t('login.title')}</h1>
        <p className="mb-6 text-slate-300">{t('login.description')}</p>
        <form className="space-y-4" onSubmit={submit}>
          <label className="block text-sm font-medium text-slate-200" htmlFor="examiner-email">
            {t('login.email')}
            <input
              autoComplete="email"
              className="mt-2 w-full rounded-md border border-slate-600 bg-field px-3 py-3 text-base text-white outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              disabled={busy}
              id="examiner-email"
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>
          <label className="block text-sm font-medium text-slate-200" htmlFor="login-password">
            {t('login.password')}
            <input
              autoComplete="current-password"
              className="mt-2 w-full rounded-md border border-slate-600 bg-field px-3 py-3 text-base text-white outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              disabled={busy}
              id="login-password"
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
          {(error || externalError) && <p aria-live="polite" className="text-sm text-red-300">{externalError || t(error ?? 'login.error')}</p>}
          <button
            className="w-full rounded-md bg-primary px-4 py-3 font-semibold text-white hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
            disabled={busy || !email || !password}
            type="submit"
          >
            {busy ? t('login.checking') : t('login.signIn')}
          </button>
        </form>
        <button className="mt-4 text-sm font-medium text-primary underline" onClick={() => setShowForgotPassword(true)} type="button">{t('auth.forgotPassword')}</button>
      </section>
    </main>
  );
}
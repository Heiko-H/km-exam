import { useState, type FormEvent } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { supabase } from '../lib/supabase';
import { LanguageSelect } from './LanguageSelect';

interface ResetPasswordProps {
  onComplete: () => void;
}

export function ResetPassword({ onComplete }: ResetPasswordProps) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (password.length < 12) {
      setError(t('auth.passwordTooShort'));
      return;
    }
    if (password !== repeatPassword) {
      setError(t('profile.passwordMismatch'));
      return;
    }

    setBusy(true);
    setError('');
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setSaved(true);
      setPassword('');
      setRepeatPassword('');
    } catch {
      setError(t('auth.genericError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-container flex min-h-screen items-center py-10">
      <div className="fixed right-4 top-4 z-20"><LanguageSelect /></div>
      <section className="mx-auto w-full max-w-lg rounded-xl border border-slate-700 bg-panel p-6 sm:p-8">
        <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-primary">{t('login.brand')}</p>
        <h1 className="mb-2 text-2xl font-bold text-white">{t('auth.resetTitle')}</h1>
        <p className="mb-6 text-slate-300">{t('auth.resetDescription')}</p>
        {saved ? (
          <div className="space-y-4">
            <p aria-live="polite" className="rounded-md border border-emerald-800 bg-emerald-950/30 p-3 text-sm text-emerald-200">{t('auth.passwordUpdated')}</p>
            <button className="w-full rounded-md bg-primary px-4 py-3 font-semibold text-white" onClick={onComplete} type="button">{t('auth.continue')}</button>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit}>
            <label className="block text-sm font-medium text-slate-200" htmlFor="new-password">
              {t('auth.newPassword')}
              <input
                autoComplete="new-password"
                className="mt-2 w-full rounded-md border border-slate-600 bg-field px-3 py-3 text-base text-white outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                disabled={busy}
                id="new-password"
                minLength={12}
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </label>
            <label className="block text-sm font-medium text-slate-200" htmlFor="repeat-new-password">
              {t('auth.repeatPassword')}
              <input
                autoComplete="new-password"
                className="mt-2 w-full rounded-md border border-slate-600 bg-field px-3 py-3 text-base text-white outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                disabled={busy}
                id="repeat-new-password"
                minLength={12}
                onChange={(event) => setRepeatPassword(event.target.value)}
                required
                type="password"
                value={repeatPassword}
              />
            </label>
            {error && <p aria-live="polite" className="text-sm text-red-300">{error}</p>}
            <button
              className="w-full rounded-md bg-primary px-4 py-3 font-semibold text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
              disabled={busy || !password || !repeatPassword}
              type="submit"
            >
              {busy ? t('auth.savingPassword') : t('auth.updatePassword')}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
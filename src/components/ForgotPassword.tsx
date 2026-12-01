import { useState, type FormEvent } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { getAuthRedirectUrl } from '../lib/authRedirect';
import { supabase } from '../lib/supabase';
import { LanguageSelect } from './LanguageSelect';

interface ForgotPasswordProps {
  onBack: () => void;
}

export function ForgotPassword({ onBack }: ForgotPasswordProps) {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      const { error: requestError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: getAuthRedirectUrl(window.location.origin, import.meta.env.BASE_URL),
      });
      if (requestError) throw requestError;
      setSubmitted(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-container flex min-h-screen items-center py-10">
      <div className="fixed right-4 top-4 z-20"><LanguageSelect /></div>
      <section className="mx-auto w-full max-w-lg rounded-xl border border-slate-700 bg-panel p-6 sm:p-8">
        <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-primary">{t('login.brand')}</p>
        <h1 className="mb-2 text-2xl font-bold text-white">{t('auth.forgotTitle')}</h1>
        <p className="mb-6 text-slate-300">{t('auth.forgotDescription')}</p>
        {submitted ? (
          <p aria-live="polite" className="mb-6 rounded-md border border-emerald-800 bg-emerald-950/30 p-3 text-sm text-emerald-200">{t('auth.checkEmail')}</p>
        ) : (
          <form className="space-y-4" onSubmit={submit}>
            <label className="block text-sm font-medium text-slate-200" htmlFor="recovery-email">
              {t('login.email')}
              <input
                autoComplete="email"
                className="mt-2 w-full rounded-md border border-slate-600 bg-field px-3 py-3 text-base text-white outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                disabled={busy}
                id="recovery-email"
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
            </label>
            {error && <p aria-live="polite" className="text-sm text-red-300">{t('auth.genericError')}</p>}
            <button
              className="w-full rounded-md bg-primary px-4 py-3 font-semibold text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
              disabled={busy || !email}
              type="submit"
            >
              {busy ? t('login.checking') : t('auth.sendReset')}
            </button>
          </form>
        )}
        <button className="mt-5 text-sm font-medium text-primary underline" onClick={onBack} type="button">{t('auth.backToLogin')}</button>
      </section>
    </main>
  );
}
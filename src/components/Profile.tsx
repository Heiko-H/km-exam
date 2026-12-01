import { useState } from 'react';
import type { FormEvent } from 'react';
import type { ExamData, ExamEvent, Examiner } from '../lib/types';
import { PageHeader } from './PageHeader';
import type { AppRoute } from './NavigationMenu';
import { useI18n } from '../i18n/I18nProvider';
import { CountryCombobox } from './CountryCombobox';
import { createLegacyExport } from '../lib/legacyExport';
import { supabase } from '../lib/supabase';

interface ProfileProps {
  examiner: Examiner;
  examiners: Examiner[];
  data: ExamData;
  events: ExamEvent[];
  onNavigate: (route: AppRoute) => void;
  onLock: () => void;
  onSave: (examiner: Examiner) => Promise<void>;
}

export function Profile({ examiner, examiners, data, events, onNavigate, onLock, onSave }: ProfileProps) {
  const { t, language } = useI18n();
  const [name, setName] = useState(examiner.name);
  const [email, setEmail] = useState(examiner.email);
  const [shortcode, setShortcode] = useState(examiner.shortcode);
  const [country, setCountry] = useState(examiner.country);
  const [details, setDetails] = useState(examiner.details);
  const [password, setPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(eventForm: FormEvent<HTMLFormElement>) {
    eventForm.preventDefault();
    if (saving) return;
    if (!name.trim() || !email.trim() || !shortcode.trim()) return;
    if (password && password.length < 12) {
      setError(t('auth.passwordTooShort'));
      return;
    }
    if (password !== repeatPassword) {
      setError(t('profile.passwordMismatch'));
      return;
    }
    if (examiners.some((item) => item.id !== examiner.id && item.shortcode.toLocaleLowerCase() === shortcode.trim().toLocaleLowerCase())) {
      setError(t('profile.shortcodeTaken'));
      return;
    }
    if (examiners.some((item) => item.id !== examiner.id && item.email.toLocaleLowerCase() === email.trim().toLocaleLowerCase())) {
      setError(t('profile.emailTaken'));
      return;
    }
    setError('');
    setStatus('');
    setSaving(true);
    const emailChanged = email.trim().toLocaleLowerCase() !== examiner.email.toLocaleLowerCase();
    try {
      if (password) {
        const { error: passwordError } = await supabase.auth.updateUser({ password });
        if (passwordError) throw passwordError;
      }
      if (emailChanged) {
        const { error: emailError } = await supabase.auth.updateUser({ email: email.trim() });
        if (emailError) throw emailError;
      }
      await onSave({
        ...examiner,
        name: name.trim(),
        shortcode: shortcode.trim().toUpperCase(),
        country,
        details,
        modification_date: new Date().toISOString(),
      });
      setStatus(emailChanged ? t('profile.emailConfirmation') : t('profile.saved'));
      setPassword('');
      setRepeatPassword('');
    } catch {
      setError(t('auth.genericError'));
    } finally {
      setSaving(false);
    }
  }

  function exportLocalData() {
    const blob = new Blob([JSON.stringify(createLegacyExport(data, events), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `km-exam-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <>
      <PageHeader activeRoute="profile" examinerShortcode={examiner.shortcode} onLock={onLock} onNavigate={onNavigate} title={t('profile.title')} />
      <main className="app-container py-5 sm:py-8">
        <form className="space-y-4 rounded-xl border border-slate-700 bg-panel p-4 sm:p-6" onSubmit={submit}>
          {error && <p aria-live="polite" className="rounded-md border border-red-800 bg-red-950/30 p-3 text-sm text-red-200">{error}</p>}
          {status && <p aria-live="polite" className="rounded-md border border-emerald-800 bg-emerald-950/30 p-3 text-sm text-emerald-200">{status}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm text-slate-300">{t('profile.name')}<input className="mt-1.5 min-h-11 w-full rounded-md border border-slate-600 bg-field px-3 text-white" disabled={saving} onChange={(e) => setName(e.target.value)} required value={name} /></label>
            <label className="text-sm text-slate-300">{t('profile.email')}<input className="mt-1.5 min-h-11 w-full rounded-md border border-slate-600 bg-field px-3 text-white" disabled={saving} onChange={(e) => setEmail(e.target.value)} required type="email" value={email} /></label>
            <label className="text-sm text-slate-300">{t('profile.shortcode')}<input className="mt-1.5 min-h-11 w-full rounded-md border border-slate-600 bg-field px-3 uppercase text-white" disabled={saving} maxLength={6} onChange={(e) => setShortcode(e.target.value)} required value={shortcode} /></label>
            <CountryCombobox label={t('profile.country')} language={language} noResultsLabel={t('profile.countryNoResults')} onChange={setCountry} value={country} />
            <label className="text-sm text-slate-300">{t('profile.password')}<input autoComplete="new-password" className="mt-1.5 min-h-11 w-full rounded-md border border-slate-600 bg-field px-3 text-white" disabled={saving} minLength={12} onChange={(e) => setPassword(e.target.value)} type="password" value={password} /></label>
            <label className="text-sm text-slate-300">{t('profile.repeatPassword')}<input autoComplete="new-password" className="mt-1.5 min-h-11 w-full rounded-md border border-slate-600 bg-field px-3 text-white" disabled={saving} onChange={(e) => setRepeatPassword(e.target.value)} type="password" value={repeatPassword} /></label>
          </div>
          <p className="text-xs text-slate-500">{t('profile.passwordNotice')}</p>
          <label className="block text-sm text-slate-300">{t('profile.details')}<textarea className="mt-1.5 min-h-32 w-full rounded-md border border-slate-600 bg-field px-3 py-2 text-white" disabled={saving} onChange={(e) => setDetails(e.target.value)} value={details} /></label>
          <div className="flex justify-end"><button className="rounded-md bg-primary px-5 py-2.5 font-semibold text-white disabled:opacity-50" disabled={saving} type="submit">{saving ? t('auth.savingPassword') : t('events.save')}</button></div>
        </form>
        <section className="mt-5 rounded-xl border border-slate-700 bg-panel p-4 sm:p-6">
          <button className="rounded-md border border-slate-600 px-4 py-2.5 font-semibold text-white" onClick={exportLocalData} type="button">{t('profile.exportLocalData')}</button>
        </section>
      </main>
    </>
  );
}
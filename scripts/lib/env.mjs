import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'dotenv';

export const ROOT = resolve(import.meta.dirname, '..', '..');

export const SECRET_KEYS = new Set(['SUPABASE_DB_PASSWORD', 'SUPABASE_SECRET_KEY', 'SUPABASE_ACCESS_TOKEN', 'RESEND_API_KEY']);

/** Reads `.env` without touching process.env; explicit environment variables win (CI). */
export function loadEnv(file = resolve(ROOT, '.env'), environment = process.env) {
  const fromFile = existsSync(file) ? parse(readFileSync(file)) : {};
  const keys = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_PROJECT_REF', 'SUPABASE_DB_PASSWORD', 'SUPABASE_SECRET_KEY',
    'SUPABASE_ACCESS_TOKEN', 'APP_SITE_URL', 'ADMIN_EMAILS', 'RESEND_API_KEY', 'SMTP_SENDER_EMAIL', 'SMTP_SENDER_NAME'];
  const env = {};
  for (const key of keys) env[key] = (environment[key] ?? fromFile[key] ?? '').trim();
  return env;
}

export function mask(value) {
  if (!value) return '(leer)';
  if (value.length <= 8) return '****';
  return `${value.slice(0, 6)}…${value.slice(-2)} (${value.length} Zeichen)`;
}

export function display(key, value) {
  return SECRET_KEYS.has(key) ? mask(value) : (value || '(leer)');
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PLACEHOLDER = /<[^>]+>|xxx$/;

export function adminEmails(env) {
  return env.ADMIN_EMAILS.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean);
}

/** Format checks only (no network). Returns a list of { variable, message }. */
export function validateEnv(env, { required = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_PROJECT_REF', 'SUPABASE_DB_PASSWORD', 'SUPABASE_SECRET_KEY', 'SUPABASE_ACCESS_TOKEN', 'APP_SITE_URL', 'ADMIN_EMAILS'] } = {}) {
  const errors = [];
  const fail = (variable, message) => errors.push({ variable, message });

  for (const key of required) {
    if (!env[key]) fail(key, 'fehlt in .env');
    else if (PLACEHOLDER.test(env[key])) fail(key, 'enthält noch den Platzhalter aus .env.example');
  }

  if (env.SUPABASE_PROJECT_REF && !/^[a-z]{20}$/.test(env.SUPABASE_PROJECT_REF)) {
    fail('SUPABASE_PROJECT_REF', 'muss aus genau 20 Kleinbuchstaben bestehen (Teil vor .supabase.co)');
  }
  if (env.VITE_SUPABASE_URL) {
    const match = /^https:\/\/([a-z]{20})\.supabase\.co\/?$/.exec(env.VITE_SUPABASE_URL);
    if (!match) fail('VITE_SUPABASE_URL', 'muss die Form https://<ref>.supabase.co haben');
    else if (env.SUPABASE_PROJECT_REF && match[1] !== env.SUPABASE_PROJECT_REF) {
      fail('SUPABASE_PROJECT_REF', `passt nicht zu VITE_SUPABASE_URL (dort: ${match[1]})`);
    }
  }
  if (env.VITE_SUPABASE_PUBLISHABLE_KEY && !/^(sb_publishable_|eyJ)/.test(env.VITE_SUPABASE_PUBLISHABLE_KEY)) {
    fail('VITE_SUPABASE_PUBLISHABLE_KEY', 'muss mit sb_publishable_ beginnen (oder der Legacy-anon-Key eyJ… sein)');
  }
  if (env.VITE_SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_secret_')) {
    fail('VITE_SUPABASE_PUBLISHABLE_KEY', 'enthält den Secret Key – dieser darf niemals ins Frontend');
  }
  if (env.SUPABASE_SECRET_KEY && !/^(sb_secret_|eyJ)/.test(env.SUPABASE_SECRET_KEY)) {
    fail('SUPABASE_SECRET_KEY', 'muss mit sb_secret_ beginnen (oder der Legacy-service_role-Key eyJ… sein)');
  }
  if (env.SUPABASE_ACCESS_TOKEN && !env.SUPABASE_ACCESS_TOKEN.startsWith('sbp_')) {
    fail('SUPABASE_ACCESS_TOKEN', 'muss mit sbp_ beginnen (Account → Access Tokens)');
  }
  if (env.APP_SITE_URL) {
    try {
      const url = new URL(env.APP_SITE_URL);
      if (url.protocol !== 'https:' && url.hostname !== 'localhost') fail('APP_SITE_URL', 'muss mit https:// beginnen');
      if (!url.pathname.endsWith('/')) fail('APP_SITE_URL', 'muss mit / enden, z. B. https://<user>.github.io/km-exam/');
    } catch {
      fail('APP_SITE_URL', 'ist keine gültige URL');
    }
  }
  if (env.ADMIN_EMAILS) {
    const invalid = adminEmails(env).filter((email) => !EMAIL.test(email));
    if (invalid.length) fail('ADMIN_EMAILS', `ungültige E-Mail-Adresse(n): ${invalid.join(', ')}`);
  }
  if (env.RESEND_API_KEY) {
    if (!env.RESEND_API_KEY.startsWith('re_')) fail('RESEND_API_KEY', 'muss mit re_ beginnen');
    if (!EMAIL.test(env.SMTP_SENDER_EMAIL)) fail('SMTP_SENDER_EMAIL', 'wird zusammen mit RESEND_API_KEY benötigt und muss eine E-Mail-Adresse sein');
  }
  return errors;
}

import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { ROOT } from './env.mjs';

const CLI = resolve(ROOT, 'node_modules', 'supabase', 'dist', 'supabase.js');

/** Runs the Supabase CLI without a shell, so passwords with special characters are passed verbatim. */
export function runCli(args, env, { capture = false } = {}) {
  const result = spawnSync(process.execPath, [CLI, ...args, '--yes'], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, SUPABASE_ACCESS_TOKEN: env.SUPABASE_ACCESS_TOKEN, SUPABASE_YES: '1' },
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : ['ignore', 'inherit', 'pipe'],
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const error = new Error(`supabase ${args[0]} fehlgeschlagen (Exit-Code ${result.status})`);
    error.output = `${result.stderr ?? ''}${capture ? result.stdout ?? '' : ''}`;
    throw error;
  }
  return result.stdout ?? '';
}

export function adminClient(env) {
  return createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function managementApi(env, path, { method = 'GET', body, fetchImpl = fetch } = {}) {
  const response = await fetchImpl(`https://api.supabase.com/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  if (!response.ok) {
    const error = new Error(`Management API ${method} ${path}: HTTP ${response.status} ${text.slice(0, 300)}`);
    error.status = response.status;
    throw error;
  }
  return text ? JSON.parse(text) : null;
}

/** Lists all auth users (paginated). */
export async function listAllUsers(client) {
  const users = [];
  for (let page = 1; ; page += 1) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...data.users);
    if (data.users.length < 1000) return users;
  }
}

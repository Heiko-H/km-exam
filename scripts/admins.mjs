import { resolve } from 'node:path';
import { adminEmails, loadEnv, validateEnv } from './lib/env.mjs';
import { adminClient } from './lib/supabase.mjs';

/**
 * Sets is_admin for ADMIN_EMAILS and removes it from everyone else.
 * Users are managed in Supabase Auth; their examiner profiles are created by a database trigger.
 * This script never creates users and never sends e-mails.
 */
export async function syncAdmins(env, { client = adminClient(env), dryRun = false, log = console.log } = {}) {
  const wanted = new Set(adminEmails(env));
  const { data: examiners, error } = await client.from('examiners').select('id, email, is_admin');
  if (error) throw error;
  const missing = [...wanted].filter((email) => !examiners.some((item) => item.email.toLowerCase() === email));
  if (missing.length) {
    throw new Error(`ADMIN_EMAILS enthält E-Mails ohne Supabase-User: ${missing.join(', ')}. User zuerst im Dashboard unter Authentication → Users anlegen oder einladen.`);
  }
  const changes = examiners.filter((item) => item.is_admin !== wanted.has(item.email.toLowerCase()));
  for (const item of changes) {
    const isAdmin = wanted.has(item.email.toLowerCase());
    log(`  ${isAdmin ? '+' : '−'} Admin ${item.email}`);
    if (!dryRun) {
      const { error: updateError } = await client.from('examiners').update({ is_admin: isAdmin }).eq('id', item.id);
      if (updateError) throw updateError;
    }
  }
  return changes.length;
}

async function main() {
  const env = loadEnv();
  const required = ['VITE_SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'ADMIN_EMAILS'];
  const errors = validateEnv(env, { required }).filter((item) => required.includes(item.variable));
  if (errors.length) throw new Error(errors.map((item) => `${item.variable}: ${item.message}`).join('\n'));
  const changes = await syncAdmins(env, { dryRun: process.argv.includes('--dry-run') });
  console.log(changes ? `${changes} Admin-Änderung(en)` : 'Admins bereits aktuell');
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  main().catch((error) => {
    console.error(`✖ ${error.message}`);
    process.exit(1);
  });
}

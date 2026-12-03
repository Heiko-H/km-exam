import { resolve } from 'node:path';
import { adminEmails, loadEnv, validateEnv } from './lib/env.mjs';
import { adminClient } from './lib/supabase.mjs';

/**
 * Bootstrap: grants is_admin to the users listed in ADMIN_EMAILS. It never revokes anything –
 * afterwards admins manage permissions in the app. Profiles are created from Supabase Auth users
 * by a database trigger; this script never creates users and never sends e-mails.
 */
export async function syncAdmins(env, { client = adminClient(env), dryRun = false, log = console.log } = {}) {
  const wanted = new Set(adminEmails(env));
  const { data: profiles, error } = await client.from('profiles').select('id, email');
  if (error) throw error;
  const missing = [...wanted].filter((email) => !profiles.some((item) => item.email.toLowerCase() === email));
  if (missing.length) {
    throw new Error(`ADMIN_EMAILS enthält E-Mails ohne Supabase-User: ${missing.join(', ')}. User zuerst im Dashboard unter Authentication → Users anlegen oder in der App einladen.`);
  }
  const { data: admins, error: adminError } = await client.from('user_permissions').select('user_id').eq('permission', 'is_admin');
  if (adminError) throw adminError;
  const adminIds = new Set(admins.map((item) => item.user_id));
  const changes = profiles.filter((item) => wanted.has(item.email.toLowerCase()) && !adminIds.has(item.id));
  for (const item of changes) {
    log(`  + Admin ${item.email}`);
    if (!dryRun) {
      const { error: insertError } = await client.from('user_permissions').upsert(
        { user_id: item.id, permission: 'is_admin' },
        { onConflict: 'user_id,permission', ignoreDuplicates: true },
      );
      if (insertError) throw insertError;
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
  console.log(changes ? `${changes} Admin(s) ergänzt` : 'Admins bereits aktuell');
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  main().catch((error) => {
    console.error(`✖ ${error.message}`);
    process.exit(1);
  });
}

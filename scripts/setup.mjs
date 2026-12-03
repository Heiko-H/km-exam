import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { display, loadEnv, mask, ROOT, SECRET_KEYS, validateEnv } from './lib/env.mjs';
import { hashInputs, loadState, planSteps, saveState } from './lib/state.mjs';
import { adminClient, managementApi, runCli } from './lib/supabase.mjs';
import { syncAdmins } from './admins.mjs';
import { writeSeed } from '../build/generate-seed.mjs';

export const STATE_FILE = resolve(ROOT, '.supabase-setup-state.json');
const TYPES_FILE = resolve(ROOT, 'src', 'lib', 'db', 'database.types.ts');

class StepError extends Error {
  constructor(message, variables = [], output = '') {
    super(message);
    this.variables = variables;
    this.output = output;
  }
}

function filesContent(directory, filter = () => true) {
  try {
    return readdirSync(directory).filter(filter).sort().map((name) => readFileSync(resolve(directory, name), 'utf8')).join('\n');
  } catch {
    return '';
  }
}

export function desiredAuthConfig(env) {
  const site = env.APP_SITE_URL;
  const config = {
    site_url: site,
    uri_allow_list: [`${site}**`, 'http://localhost:5173/km-exam/**'].join(','),
    disable_signup: true,
    external_email_enabled: true,
    mailer_autoconfirm: false,
    mailer_secure_email_change_enabled: true,
    password_min_length: 12,
  };
  if (env.RESEND_API_KEY) {
    Object.assign(config, {
      smtp_host: 'smtp.resend.com',
      smtp_port: '465',
      smtp_user: 'resend',
      smtp_pass: env.RESEND_API_KEY,
      smtp_admin_email: env.SMTP_SENDER_EMAIL,
      smtp_sender_name: env.SMTP_SENDER_NAME || 'IKMI Prüfung',
      rate_limit_email_sent: 30,
    });
  }
  return config;
}

/** Returns only the fields whose current value differs (smtp_pass is write-only and always sent with SMTP). */
export function authConfigDiff(current, desired) {
  const diff = {};
  for (const [key, value] of Object.entries(desired)) {
    if (key === 'smtp_pass') continue;
    if (String(current?.[key] ?? '') !== String(value)) diff[key] = value;
  }
  if (Object.keys(diff).length && desired.smtp_pass) diff.smtp_pass = desired.smtp_pass;
  return diff;
}

export async function liveCheck(env, { fetchImpl = fetch, client } = {}) {
  let response;
  try {
    response = await fetchImpl(`${env.VITE_SUPABASE_URL.replace(/\/$/, '')}/auth/v1/settings`, { headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY } });
  } catch (error) {
    throw new StepError(`Supabase nicht erreichbar: ${error.message}`, ['VITE_SUPABASE_URL']);
  }
  if (response.status === 401 || response.status === 403) throw new StepError('Publishable Key wird abgelehnt.', ['VITE_SUPABASE_PUBLISHABLE_KEY']);
  if (!response.ok) throw new StepError(`Auth-Endpunkt antwortet mit HTTP ${response.status}.`, ['VITE_SUPABASE_URL']);

  const { error } = await (client ?? adminClient(env)).auth.admin.listUsers({ page: 1, perPage: 1 });
  if (error) throw new StepError(`Secret Key wird abgelehnt: ${error.message}`, ['SUPABASE_SECRET_KEY']);

  try {
    await managementApi(env, `/projects/${env.SUPABASE_PROJECT_REF}`, { fetchImpl });
  } catch (apiError) {
    if (apiError.status === 404) throw new StepError('Projekt nicht gefunden.', ['SUPABASE_PROJECT_REF']);
    throw new StepError(`Access Token wird abgelehnt: ${apiError.message}`, ['SUPABASE_ACCESS_TOKEN']);
  }
}

export function createSteps() {
  return [
    {
      name: 'env-check',
      always: true,
      inputs: [],
      async run(ctx) {
        const errors = validateEnv(ctx.env);
        if (errors.length) {
          throw new StepError(errors.map((item) => `${item.variable}: ${item.message} – aktueller Wert ${display(item.variable, ctx.env[item.variable])}`).join('\n  '),
            [...new Set(errors.map((item) => item.variable))]);
        }
        if (ctx.dryRun) return 'Formate ok (Live-Prüfung im Dry-Run übersprungen)';
        await liveCheck(ctx.env);
        return 'Formate und Zugangsdaten ok';
      },
    },
    {
      name: 'auth-config',
      inputs: ['SUPABASE_PROJECT_REF', 'SUPABASE_ACCESS_TOKEN', 'APP_SITE_URL', 'RESEND_API_KEY', 'SMTP_SENDER_EMAIL', 'SMTP_SENDER_NAME'],
      hint: ['SUPABASE_ACCESS_TOKEN', 'APP_SITE_URL', 'RESEND_API_KEY', 'SMTP_SENDER_EMAIL'],
      async run(ctx) {
        const desired = desiredAuthConfig(ctx.env);
        if (ctx.dryRun) return `würde setzen: ${Object.keys(desired).join(', ')}`;
        const path = `/projects/${ctx.env.SUPABASE_PROJECT_REF}/config/auth`;
        const current = await managementApi(ctx.env, path);
        const diff = authConfigDiff(current, desired);
        if (!Object.keys(diff).length) return 'Auth-Konfiguration bereits aktuell';
        try {
          await managementApi(ctx.env, path, { method: 'PATCH', body: diff });
        } catch (error) {
          throw new StepError(`${error.message}\n  Falls ein Feld unbekannt ist: Einstellung im Dashboard unter Authentication manuell setzen.`, this.hint);
        }
        return `aktualisiert: ${Object.keys(diff).filter((key) => key !== 'smtp_pass').join(', ')}`;
      },
    },
    {
      name: 'link',
      inputs: ['SUPABASE_PROJECT_REF', 'SUPABASE_ACCESS_TOKEN'],
      hint: ['SUPABASE_PROJECT_REF', 'SUPABASE_ACCESS_TOKEN'],
      async run(ctx) {
        if (ctx.dryRun) return `würde ausführen: supabase link --project-ref ${ctx.env.SUPABASE_PROJECT_REF}`;
        runCli(['link', '--project-ref', ctx.env.SUPABASE_PROJECT_REF], ctx.env);
        return 'Projekt verknüpft';
      },
    },
    {
      name: 'seed',
      inputs: [],
      extra: () => filesContent(resolve(ROOT, 'data'), (name) => name.endsWith('.json')) + readFileSync(resolve(ROOT, 'build', 'generate-seed.mjs'), 'utf8'),
      async run(ctx) {
        if (ctx.dryRun) return 'würde supabase/seed.sql aus data/*.json erzeugen';
        writeSeed();
        return 'supabase/seed.sql erzeugt';
      },
    },
    {
      name: 'push',
      inputs: ['SUPABASE_PROJECT_REF', 'SUPABASE_DB_PASSWORD'],
      hint: ['SUPABASE_DB_PASSWORD'],
      extra: () => filesContent(resolve(ROOT, 'supabase', 'migrations')) + filesContent(resolve(ROOT, 'supabase'), (name) => name === 'seed.sql'),
      async run(ctx) {
        if (ctx.dryRun) return 'würde ausführen: supabase db push --remote --include-seed';
        runCli(['db', 'push', '--remote', '--include-seed', '--password', ctx.env.SUPABASE_DB_PASSWORD], ctx.env);
        return 'Migrationen und Seed angewendet';
      },
    },
    {
      name: 'functions',
      inputs: ['SUPABASE_PROJECT_REF', 'SUPABASE_ACCESS_TOKEN', 'APP_SITE_URL'],
      hint: ['SUPABASE_ACCESS_TOKEN', 'APP_SITE_URL'],
      extra: () => filesContent(resolve(ROOT, 'supabase', 'functions', 'admin-users')),
      async run(ctx) {
        if (ctx.dryRun) return 'würde Secret APP_SITE_URL setzen und Edge Function admin-users deployen';
        runCli(['secrets', 'set', `APP_SITE_URL=${ctx.env.APP_SITE_URL}`], ctx.env);
        runCli(['functions', 'deploy', 'admin-users', '--use-api', '--no-verify-jwt'], ctx.env);
        return 'Edge Function admin-users deployt';
      },
    },
    {
      name: 'types',
      inputs: ['SUPABASE_PROJECT_REF'],
      hint: ['SUPABASE_ACCESS_TOKEN'],
      extra: () => filesContent(resolve(ROOT, 'supabase', 'migrations')),
      async run(ctx) {
        if (ctx.dryRun) return `würde ${TYPES_FILE} erzeugen`;
        const types = runCli(['gen', 'types', '--lang=typescript', '--remote', '--schema', 'public'], ctx.env, { capture: true });
        mkdirSync(dirname(TYPES_FILE), { recursive: true });
        writeFileSync(TYPES_FILE, types, 'utf8');
        return 'Typen erzeugt';
      },
    },
    {
      name: 'admins',
      inputs: ['ADMIN_EMAILS', 'SUPABASE_SECRET_KEY'],
      hint: ['ADMIN_EMAILS'],
      async run(ctx) {
        if (ctx.dryRun) return `würde is_admin vergeben an: ${ctx.env.ADMIN_EMAILS} (entzieht nichts)`;
        const changes = await syncAdmins(ctx.env, { log: ctx.log });
        return changes ? `${changes} Admin(s) ergänzt` : 'Admins bereits aktuell';
      },
    },
  ];
}

export function parseArgs(argv) {
  const options = { force: false, dryRun: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--force') options.force = true;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--only' || arg === '--from') options[arg.slice(2)] = argv[++index];
    else if (arg.startsWith('--only=') || arg.startsWith('--from=')) options[arg.slice(2, 6)] = arg.slice(7);
    else throw new Error(`Unbekannte Option ${arg}. Erlaubt: --only <schritt>, --from <schritt>, --force, --dry-run`);
  }
  return options;
}

function redact(text, env) {
  let result = text;
  for (const key of SECRET_KEYS) if (env[key]) result = result.split(env[key]).join(mask(env[key]));
  return result;
}

export async function runSetup({ argv = [], env = loadEnv(), steps = createSteps(), stateFile = STATE_FILE, log = console.log } = {}) {
  const options = parseArgs(argv);
  const state = loadState(stateFile);
  state.steps ??= {};
  const hashes = Object.fromEntries(steps.map((step) => [step.name, hashInputs(env, step.inputs ?? [], step.extra ? step.extra() : '')]));
  const plan = planSteps(steps, state, hashes, options);
  const ctx = { env, dryRun: options.dryRun, log };

  for (const [index, step] of steps.entries()) {
    const entry = plan[index];
    const label = `[${index + 1}/${steps.length}] ${step.name}`;
    if (!entry.run) {
      log(`${label} – übersprungen (${entry.reason})`);
      continue;
    }
    log(`${label} – ${entry.reason} …`);
    try {
      const message = await step.run.call(step, ctx);
      log(`  ✔ ${message}`);
      if (!options.dryRun && !step.always) {
        // Re-hash after the run: e.g. `seed` rewrites supabase/seed.sql, which is an input of `push`.
        const hash = hashInputs(env, step.inputs ?? [], step.extra ? step.extra() : '');
        state.steps[step.name] = { status: 'ok', hash, at: new Date().toISOString() };
        saveState(stateFile, state);
      }
    } catch (error) {
      const variables = error.variables?.length ? error.variables : (step.hint ?? []);
      if (!options.dryRun && !step.always) {
        state.steps[step.name] = { status: 'failed', hash: hashes[step.name], at: new Date().toISOString() };
        saveState(stateFile, state);
      }
      log(`  ✖ ${redact(error.message, env)}`);
      const output = redact(String(error.output ?? '').trim(), env);
      if (output) log(`  Ausgabe:\n    ${output.split('\n').slice(-15).join('\n    ')}`);
      if (variables.length) {
        log(`  Vermutlich falsch: ${variables.map((key) => `${key} = ${display(key, env[key])}`).join(', ')}`);
        log(`  → ${variables.join(' / ')} in .env korrigieren und \`pnpm db:setup\` erneut starten.`);
      } else {
        log('  → Ursache beheben und `pnpm db:setup` erneut starten.');
      }
      return 1;
    }
  }
  log(options.dryRun ? 'Dry-Run beendet – nichts wurde verändert.' : 'Setup abgeschlossen.');
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  runSetup({ argv: process.argv.slice(2) }).then((code) => process.exit(code), (error) => {
    console.error(`✖ ${error.message}`);
    process.exit(1);
  });
}

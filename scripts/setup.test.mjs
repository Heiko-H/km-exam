import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { mask, validateEnv } from './lib/env.mjs';
import { loadState, planSteps } from './lib/state.mjs';
import { authConfigDiff, createSteps, desiredAuthConfig, parseArgs, runSetup } from './setup.mjs';
import { syncAdmins } from './admins.mjs';
import { eventRows, mergeExports } from './import-legacy.mjs';

const validEnv = {
  VITE_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_123456789',
  SUPABASE_PROJECT_REF: 'abcdefghijklmnopqrst',
  SUPABASE_DB_PASSWORD: 'very-secret-password',
  SUPABASE_SECRET_KEY: 'sb_secret_123456789',
  SUPABASE_ACCESS_TOKEN: 'sbp_123456789',
  APP_SITE_URL: 'https://heiko.github.io/km-exam/',
  ADMIN_EMAILS: 'admin@example.com',
  RESEND_API_KEY: '',
  SMTP_SENDER_EMAIL: '',
  SMTP_SENDER_NAME: '',
};

const directories = [];
function stateFile() {
  const directory = mkdtempSync(join(tmpdir(), 'km-setup-'));
  directories.push(directory);
  return join(directory, 'state.json');
}
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }); });

function fakeSteps(calls, failing = new Set()) {
  return ['env-check', 'a', 'b', 'c'].map((name) => ({
    name,
    always: name === 'env-check',
    inputs: name === 'b' ? ['SUPABASE_DB_PASSWORD'] : [],
    hint: name === 'b' ? ['SUPABASE_DB_PASSWORD'] : [],
    async run() {
      calls.push(name);
      if (failing.has(name)) throw new Error(`${name} kaputt`);
      return 'ok';
    },
  }));
}

describe('env validation', () => {
  it('accepts a complete configuration', () => {
    expect(validateEnv(validEnv)).toEqual([]);
  });

  it('reports missing values, wrong key prefixes and a ref that does not match the URL', () => {
    const errors = validateEnv({ ...validEnv, SUPABASE_DB_PASSWORD: '', SUPABASE_SECRET_KEY: 'sb_publishable_x1234567', SUPABASE_PROJECT_REF: 'zzzzzzzzzzzzzzzzzzzz' });
    expect(errors.map((item) => item.variable)).toEqual(expect.arrayContaining(['SUPABASE_DB_PASSWORD', 'SUPABASE_SECRET_KEY', 'SUPABASE_PROJECT_REF']));
  });

  it('rejects placeholders from .env.example and masks secrets', () => {
    expect(validateEnv({ ...validEnv, SUPABASE_SECRET_KEY: 'sb_secret_xxx' })[0].variable).toBe('SUPABASE_SECRET_KEY');
    expect(mask('very-secret-password')).not.toContain('secret-pass');
  });
});

describe('step planning', () => {
  const steps = [{ name: 'env-check', always: true }, { name: 'a' }, { name: 'b' }, { name: 'c' }];

  it('skips successful steps with unchanged inputs', () => {
    const state = { steps: { a: { status: 'ok', hash: '1' }, b: { status: 'ok', hash: '2' }, c: { status: 'ok', hash: '3' } } };
    expect(planSteps(steps, state, { a: '1', b: '2', c: '3' }).map((step) => step.run)).toEqual([true, false, false, false]);
  });

  it('reruns a changed or failed step and all following steps', () => {
    const changed = { steps: { a: { status: 'ok', hash: '1' }, b: { status: 'ok', hash: 'old' }, c: { status: 'ok', hash: '3' } } };
    expect(planSteps(steps, changed, { a: '1', b: '2', c: '3' }).map((step) => step.run)).toEqual([true, false, true, true]);
    const failed = { steps: { a: { status: 'failed', hash: '1' }, b: { status: 'ok', hash: '2' }, c: { status: 'ok', hash: '3' } } };
    expect(planSteps(steps, failed, { a: '1', b: '2', c: '3' }).map((step) => step.run)).toEqual([true, true, true, true]);
  });

  it('supports --only, --from and --force', () => {
    const done = { steps: { a: { status: 'ok', hash: '1' }, b: { status: 'ok', hash: '2' }, c: { status: 'ok', hash: '3' } } };
    const hashes = { a: '1', b: '2', c: '3' };
    expect(planSteps(steps, done, hashes, { only: 'b' }).map((step) => step.run)).toEqual([true, false, true, false]);
    expect(planSteps(steps, done, hashes, { from: 'b' }).map((step) => step.run)).toEqual([true, false, true, true]);
    expect(planSteps(steps, done, hashes, { force: true }).every((step) => step.run)).toBe(true);
    expect(() => planSteps(steps, done, hashes, { only: 'nope' })).toThrow(/Unbekannter Schritt/);
    expect(parseArgs(['--only', 'admins', '--dry-run'])).toEqual({ force: false, dryRun: true, only: 'admins' });
  });
});

describe('setup steps', () => {
  it('never invites users or sends e-mails – users are managed in Supabase Auth', () => {
    expect(createSteps().map((step) => step.name)).toEqual(['env-check', 'auth-config', 'link', 'seed', 'push', 'functions', 'types', 'admins']);
  });

  function fakeClient(profiles, adminIds) {
    const upserts = [];
    const client = {
      upserts,
      from(table) {
        if (table === 'profiles') return { select: async () => ({ data: profiles, error: null }) };
        return {
          select: () => ({ eq: async () => ({ data: adminIds.map((user_id) => ({ user_id })), error: null }) }),
          upsert: async (row) => { upserts.push(row); return { error: null }; },
          delete: () => { throw new Error('must never revoke'); },
        };
      },
    };
    return client;
  }

  it('reports admin e-mails without a Supabase user instead of creating one', async () => {
    const client = fakeClient([{ id: 'x1', email: 'admin@example.com' }], []);
    await expect(syncAdmins({ ADMIN_EMAILS: 'unknown@example.com' }, { client, log: () => {} })).rejects.toThrow(/ohne Supabase-User/);
  });

  it('only grants is_admin to ADMIN_EMAILS and never revokes it from others', async () => {
    const client = fakeClient([{ id: 'x1', email: 'Admin@example.com' }, { id: 'x2', email: 'other@example.com' }], ['x2']);
    expect(await syncAdmins({ ADMIN_EMAILS: 'admin@example.com' }, { client, log: () => {} })).toBe(1);
    expect(client.upserts).toEqual([{ user_id: 'x1', permission: 'is_admin' }]);
  });
});

describe('runSetup', () => {
  it('stops with exit code 1 and names the variable, then repeats only the failed and following steps', async () => {
    const file = stateFile();
    const output = [];
    const calls = [];
    const code = await runSetup({ argv: [], env: validEnv, steps: fakeSteps(calls, new Set(['b'])), stateFile: file, log: (line) => output.push(line) });
    expect(code).toBe(1);
    expect(calls).toEqual(['env-check', 'a', 'b']);
    expect(output.join('\n')).toContain('SUPABASE_DB_PASSWORD in .env korrigieren');
    expect(output.join('\n')).not.toContain(validEnv.SUPABASE_DB_PASSWORD);
    expect(loadState(file).steps.b.status).toBe('failed');

    const retry = [];
    const fixedEnv = { ...validEnv, SUPABASE_DB_PASSWORD: 'corrected-password' };
    expect(await runSetup({ argv: [], env: fixedEnv, steps: fakeSteps(retry), stateFile: file, log: () => {} })).toBe(0);
    expect(retry).toEqual(['env-check', 'b', 'c']);

    const again = [];
    expect(await runSetup({ argv: [], env: fixedEnv, steps: fakeSteps(again), stateFile: file, log: () => {} })).toBe(0);
    expect(again).toEqual(['env-check']);
  });

  it('does not record state during a dry run', async () => {
    const file = stateFile();
    expect(await runSetup({ argv: ['--dry-run'], env: validEnv, steps: fakeSteps([]), stateFile: file, log: () => {} })).toBe(0);
    expect(loadState(file).steps).toEqual({});
  });
});

describe('auth config', () => {
  it('only patches fields that differ and adds SMTP only with a Resend key', () => {
    const desired = desiredAuthConfig(validEnv);
    expect(desired).not.toHaveProperty('smtp_host');
    expect(authConfigDiff(desired, desired)).toEqual({});
    expect(authConfigDiff({ ...desired, disable_signup: false }, desired)).toEqual({ disable_signup: true });
    const withSmtp = desiredAuthConfig({ ...validEnv, RESEND_API_KEY: 're_123', SMTP_SENDER_EMAIL: 'pruefung@example.com' });
    expect(withSmtp).toMatchObject({ smtp_host: 'smtp.resend.com', smtp_pass: 're_123', rate_limit_email_sent: 30 });
  });
});

describe('legacy import', () => {
  it('keeps the newer entry per id across several exports', () => {
    const older = { version: 1, events: [{ id: 'e1', modification_date: '2026-01-01', location: 'alt' }], techniques: [], tags: [], examiners: [] };
    const newer = { version: 1, events: [{ id: 'e1', modification_date: '2026-02-01T10:00:00.000Z', location: 'neu' }], techniques: [], tags: [], examiners: [] };
    expect(mergeExports([newer, older]).events[0].location).toBe('neu');
    expect(() => mergeExports([{ version: 2 }])).toThrow(/Exportformat/);
  });

  it('maps a legacy container including evaluations to table rows', () => {
    const rows = eventRows({
      id: 'e1', location: 'Halle', date: '2026-12-01', startTime: '09:00', archived: false, examinerIds: ['x1'], details: '', createdBy: 'x1',
      exams: [{ id: 'ex1', name: 'A', level: 1, kind: 'general', techniqueIds: ['t1', 't2'], modification_date: '2026-12-01' }],
      candidates: [{ id: 'c1', name: 'Max', email: '', levels: [1], examinerIds: ['x1'], cancelled: false }],
      results: { ex1: { c1: { x1: { generalNote: 'gut', passed: true, tasks: { t1: { passed: true, repeated: false, note: '', ratings: { technique: 8 } } } } } } },
      modification_date: '2026-12-01T08:00:00.000Z',
    });
    expect(rows.exam_techniques.map((row) => row.order_index)).toEqual([0, 1]);
    expect(rows.evaluations).toHaveLength(1);
    expect(rows.task_evaluations[0]).toMatchObject({ technique_id: 't1', rating_technique: 8 });
  });
});

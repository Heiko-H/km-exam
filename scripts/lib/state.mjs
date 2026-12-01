import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

export function loadState(file) {
  try {
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { steps: {} };
  } catch {
    return { steps: {} };
  }
}

export function saveState(file, state) {
  writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

/** Hash of the env values (and optional extra inputs such as file contents) a step depends on. */
export function hashInputs(env, keys, extra = '') {
  const hash = createHash('sha256');
  for (const key of keys) hash.update(`${key}=${env[key] ?? ''}\n`);
  hash.update(extra);
  return hash.digest('hex');
}

/**
 * Decides which steps run. A step runs when forced, when it never succeeded, when its input hash
 * changed, or when an earlier step of this run executed (dependent steps are repeated).
 * Steps with `always: true` run every time without forcing their successors.
 */
export function planSteps(steps, state, hashes, { only, from, force = false } = {}) {
  const names = steps.map((step) => step.name);
  if (only && !names.includes(only)) throw new Error(`Unbekannter Schritt "${only}". Verfügbar: ${names.join(', ')}`);
  if (from && !names.includes(from)) throw new Error(`Unbekannter Schritt "${from}". Verfügbar: ${names.join(', ')}`);

  const fromIndex = from ? names.indexOf(from) : 0;
  let cascade = false;
  return steps.map((step, index) => {
    const previous = state.steps?.[step.name];
    let run = false;
    let reason = 'unverändert erfolgreich';
    if (only) {
      run = step.name === only || step.always === true;
      reason = run ? (step.name === only ? '--only' : 'immer') : 'übersprungen (--only)';
    } else if (index < fromIndex && !step.always) {
      reason = 'übersprungen (--from)';
    } else if (step.always) {
      run = true;
      reason = 'immer';
    } else if (force || (from && index === fromIndex)) {
      run = true;
      reason = force ? '--force' : '--from';
    } else if (!previous || previous.status !== 'ok') {
      run = true;
      reason = previous ? 'zuletzt fehlgeschlagen' : 'noch nie ausgeführt';
    } else if (previous.hash !== hashes[step.name]) {
      run = true;
      reason = 'Eingaben geändert';
    } else if (cascade) {
      run = true;
      reason = 'vorheriger Schritt wurde ausgeführt';
    }
    if (run && !step.always) cascade = true;
    return { name: step.name, run, reason };
  });
}

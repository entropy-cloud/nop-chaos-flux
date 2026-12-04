#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Performance ratchet gate for the flux CLI perf baseline (plan 2026-12-03-fcb13,
// roadmap 横切 8, modeled on check-bundle-size.mjs). Offline mode (pnpm check)
// validates the baseline shape and refuses a baseline that regressed more than
// tolerance vs the previous registered generation; --compare <results.json>
// checks fresh harness output against the registered maxAllowedMs. The baseline
// is only ever written by the measured harness via --write-baseline
// (mergeBaselineUpdate) — never by hand.

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const rootDir = path.join(__dirname, '..');
const DEFAULT_BASELINE_PATH = path.join(rootDir, 'scripts', 'baselines', 'flux-cli-perf.json');
const DEFAULT_SAMPLES_PATH = path.join(
  rootDir,
  'scripts',
  'baselines',
  'flux-cli-perf-samples.json',
);
export const DEFAULT_WRITE_BASELINE_PATH = DEFAULT_BASELINE_PATH;

const MIRROR_SCENARIOS = ['crud-demo', 'kanban-demo', 'input-suggest'];
const MIRROR_ENGINES = ['flux', 'playwright', 'cypress'];
const FULL_SUITE_CONTROLLED = ['flux249WallMs', 'fluxMatchedWallMs', 'fluxBatch3WallMs'];
const FULL_SUITE_REFERENCE = ['playwright203WallMs', 'cypressBatch3WallMs'];

export const CONTROLLED_METRIC_KEYS = [
  ...MIRROR_SCENARIOS.flatMap((scenario) => [
    `mirror.${scenario}.flux.wallMedianMs`,
    `mirror.${scenario}.flux.durMedianMs`,
  ]),
  ...FULL_SUITE_CONTROLLED.map((key) => `fullSuite.${key}`),
];

const TOLERANCE_LIMIT = 0.05;
const MAX_ALLOWED_EPSILON = 0.02;

function isPosFinite(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function expectedMaxAllowed(baselineMs, tolerance) {
  return Number((baselineMs * (1 + tolerance)).toFixed(2));
}

function validateEngineSlot(slot, label, errors) {
  if (!slot || typeof slot !== 'object') {
    errors.push(`${label}: missing engine slot`);
    return;
  }
  for (const metric of ['wallMs', 'durationMs']) {
    const group = slot[metric];
    if (!group || typeof group !== 'object') {
      errors.push(`${label}.${metric}: missing percentile group`);
      continue;
    }
    for (const stat of ['median', 'p95']) {
      if (!isPosFinite(group[stat])) {
        errors.push(
          `${label}.${metric}.${stat}: must be a positive finite number (got ${JSON.stringify(group[stat])})`,
        );
      }
    }
  }
}

function validateMirrorScenarios(baseline, errors) {
  const mirrors = baseline.mirrorScenarios;
  if (!mirrors || typeof mirrors !== 'object' || Array.isArray(mirrors)) {
    errors.push('mirrorScenarios: missing or not an object');
    return;
  }
  for (const name of MIRROR_SCENARIOS) {
    const scenario = mirrors[name];
    if (!scenario || typeof scenario !== 'object') {
      errors.push(`mirrorScenarios.${name}: missing scenario entry`);
      continue;
    }
    if (!isPosFinite(scenario.flux?.wallMs?.median)) {
      // validateEngineSlot below already reports the details for flux slots.
    }
    for (const engine of MIRROR_ENGINES) {
      if (scenario[engine] !== undefined) {
        validateEngineSlot(scenario[engine], `mirrorScenarios.${name}.${engine}`, errors);
      } else if (engine === 'flux') {
        errors.push(`mirrorScenarios.${name}: missing required flux slot`);
      }
    }
  }
  for (const name of Object.keys(mirrors)) {
    if (!MIRROR_SCENARIOS.includes(name)) {
      errors.push(
        `mirrorScenarios.${name}: unknown scenario (registered set is ${MIRROR_SCENARIOS.join(', ')})`,
      );
    }
  }
}

function validateFullSuite(baseline, errors) {
  const full = baseline.fullSuite;
  if (!full || typeof full !== 'object') {
    errors.push('fullSuite: missing or not an object');
    return;
  }
  for (const key of [...FULL_SUITE_CONTROLLED, ...FULL_SUITE_REFERENCE]) {
    if (full[key] !== undefined && !isPosFinite(full[key])) {
      errors.push(
        `fullSuite.${key}: must be a positive finite number (got ${JSON.stringify(full[key])})`,
      );
    }
  }
  for (const key of FULL_SUITE_CONTROLLED) {
    if (full[key] === undefined) {
      errors.push(`fullSuite.${key}: missing required controlled metric`);
    }
  }
}

export function validatePerfBaseline(baseline, { samplesOk = true } = {}) {
  const errors = [];
  const hints = [];
  if (!baseline || typeof baseline !== 'object' || Array.isArray(baseline)) {
    return { ok: false, errors: ['baseline: not an object'], hints };
  }
  if (baseline.schemaVersion !== 1) {
    errors.push(`schemaVersion: must be 1 (got ${JSON.stringify(baseline.schemaVersion)})`);
  }
  if (
    typeof baseline.measuredAt !== 'string' ||
    !baseline.measuredAt.trim() ||
    Number.isNaN(Date.parse(baseline.measuredAt))
  ) {
    errors.push('measuredAt: must be an ISO-parsable timestamp string');
  }
  if (typeof baseline.commit !== 'string' || !baseline.commit.trim()) {
    errors.push('commit: must be a non-empty string');
  }
  const tolerance = baseline.tolerance;
  if (!isPosFinite(tolerance) || tolerance > TOLERANCE_LIMIT) {
    errors.push(
      `tolerance: must satisfy 0 < tolerance <= ${TOLERANCE_LIMIT} (got ${JSON.stringify(tolerance)})`,
    );
  }
  if (!baseline.env || typeof baseline.env !== 'object' || Array.isArray(baseline.env)) {
    errors.push('env: missing or not an object');
  }
  validateMirrorScenarios(baseline, errors);
  validateFullSuite(baseline, errors);

  const bounds = baseline.ratchetBounds;
  if (!bounds || typeof bounds !== 'object' || Array.isArray(bounds)) {
    errors.push('ratchetBounds: missing or not an object');
  } else {
    for (const key of Object.keys(bounds)) {
      if (!CONTROLLED_METRIC_KEYS.includes(key)) {
        errors.push(`ratchetBounds.${key}: not a registered controlled metric key`);
      }
    }
    for (const key of CONTROLLED_METRIC_KEYS) {
      const bound = bounds[key];
      if (!bound || typeof bound !== 'object') {
        errors.push(`ratchetBounds.${key}: missing bound entry`);
        continue;
      }
      if (!isPosFinite(bound.baselineMs)) {
        errors.push(
          `ratchetBounds.${key}.baselineMs: must be a positive finite number (got ${JSON.stringify(bound.baselineMs)})`,
        );
      }
      if (
        bound.previousMs !== null &&
        bound.previousMs !== undefined &&
        !isPosFinite(bound.previousMs)
      ) {
        errors.push(
          `ratchetBounds.${key}.previousMs: must be null or a positive finite number (got ${JSON.stringify(bound.previousMs)})`,
        );
      }
      if (isPosFinite(bound.baselineMs) && isPosFinite(tolerance)) {
        const expected = expectedMaxAllowed(bound.baselineMs, tolerance);
        if (
          !isPosFinite(bound.maxAllowedMs) ||
          Math.abs(bound.maxAllowedMs - expected) > MAX_ALLOWED_EPSILON
        ) {
          errors.push(
            `ratchetBounds.${key}.maxAllowedMs: ${JSON.stringify(bound.maxAllowedMs)} must equal baselineMs * (1 + tolerance) = ${expected} within ${MAX_ALLOWED_EPSILON}ms`,
          );
        }
        if (isPosFinite(bound.previousMs)) {
          if (bound.baselineMs > bound.previousMs * (1 + tolerance)) {
            errors.push(
              `ratchetBounds.${key}: baselineMs ${bound.baselineMs} regressed more than ${Math.round(tolerance * 100)}% vs previousMs ${bound.previousMs} (limit ${expectedMaxAllowed(bound.previousMs, tolerance)})`,
            );
          } else if (bound.baselineMs < bound.previousMs * (1 - tolerance)) {
            hints.push(
              `ratchetBounds.${key}: baselineMs ${bound.baselineMs} < previousMs ${bound.previousMs} by more than the tolerance — baseline can be tightened (previousMs ${bound.previousMs})`,
            );
          }
        }
      }
    }
  }

  if (!samplesOk) {
    errors.push('scripts/baselines/flux-cli-perf-samples.json: missing or not valid JSON');
  }
  return { ok: errors.length === 0, errors, hints };
}

function resolveCandidate(results, key) {
  const mirrorMatch = key.match(/^mirror\.([\w-]+)\.flux\.(\w+)$/);
  if (mirrorMatch) {
    const summary = results?.scenarios?.[mirrorMatch[1]]?.summary?.flux;
    if (!summary) return null;
    if (mirrorMatch[2] === 'wallMedianMs') return summary.wallMs?.median ?? null;
    if (mirrorMatch[2] === 'durMedianMs') return summary.durationMs?.median ?? null;
    return null;
  }
  if (key.startsWith('fullSuite.')) {
    return results?.fullSuite?.[key.slice('fullSuite.'.length)] ?? null;
  }
  return null;
}

export function comparePerfResults(baseline, results) {
  const errors = [];
  const hints = [];
  const checked = [];
  if (
    !baseline ||
    typeof baseline !== 'object' ||
    !baseline.ratchetBounds ||
    !isPosFinite(baseline.tolerance)
  ) {
    return { ok: false, errors: ['baseline: invalid shape for comparison'], hints, checked };
  }
  if (!results || typeof results !== 'object') {
    return { ok: false, errors: ['results: not an object'], hints, checked };
  }
  const tolerance = baseline.tolerance;
  for (const key of CONTROLLED_METRIC_KEYS) {
    const candidate = resolveCandidate(results, key);
    if (candidate === null || candidate === undefined) continue;
    if (!isPosFinite(candidate)) {
      errors.push(
        `${key}: measured candidate must be a positive finite number (got ${JSON.stringify(candidate)})`,
      );
      continue;
    }
    checked.push(key);
    const bound = baseline.ratchetBounds[key];
    if (!bound || !isPosFinite(bound.baselineMs) || !isPosFinite(bound.maxAllowedMs)) {
      errors.push(`${key}: baseline has no usable ratchet bound`);
      continue;
    }
    if (candidate > bound.maxAllowedMs) {
      errors.push(
        `${key}: measured ${candidate}ms exceeds maxAllowedMs ${bound.maxAllowedMs}ms (baseline ${bound.baselineMs}ms + ${Math.round(tolerance * 100)}%)`,
      );
    } else if (candidate < bound.baselineMs * (1 - tolerance)) {
      hints.push(
        `${key}: measured ${candidate}ms is more than ${Math.round(tolerance * 100)}% below baseline ${bound.baselineMs}ms — rerun with --write-baseline to tighten the baseline`,
      );
    }
  }
  if (checked.length === 0 && errors.length === 0) {
    errors.push(
      'results: no controlled metric measured (expected at least one of the 9 controlled keys)',
    );
  }
  return { ok: errors.length === 0, errors, hints, checked };
}

export function mergeBaselineUpdate(existingBaseline, harnessResults, envMeta = {}) {
  if (!harnessResults || typeof harnessResults !== 'object') {
    throw new Error('harnessResults: not an object');
  }
  if ((harnessResults.infraFailures ?? 0) > 0) {
    throw new Error(
      `refusing to write baseline: infraFailures=${harnessResults.infraFailures} > 0 (results are not trustworthy)`,
    );
  }
  if (harnessResults.loadGated === true) {
    throw new Error('refusing to write baseline: loadGated === true (measurement was load-gated)');
  }
  if (!existingBaseline || typeof existingBaseline !== 'object') {
    throw new Error('existingBaseline: not an object');
  }
  const tolerance = existingBaseline.tolerance;
  if (!isPosFinite(tolerance)) {
    throw new Error(`existingBaseline.tolerance invalid: ${JSON.stringify(tolerance)}`);
  }

  const merged = JSON.parse(JSON.stringify(existingBaseline));
  merged.mirrorScenarios ??= {};
  merged.ratchetBounds ??= {};

  const rolledKeys = [];
  for (const [scenarioName, scenario] of Object.entries(harnessResults.scenarios ?? {})) {
    const summary = scenario?.summary;
    if (!summary || typeof summary !== 'object') continue;
    if (!merged.mirrorScenarios[scenarioName]) {
      merged.mirrorScenarios[scenarioName] = {};
    }
    const slot = merged.mirrorScenarios[scenarioName];
    if (summary.flux) {
      slot.flux = {
        wallMs: { median: summary.flux.wallMs.median, p95: summary.flux.wallMs.p95 },
        durationMs: { median: summary.flux.durationMs.median, p95: summary.flux.durationMs.p95 },
      };
      rolledKeys.push(
        `mirror.${scenarioName}.flux.wallMedianMs`,
        `mirror.${scenarioName}.flux.durMedianMs`,
      );
    }
    // reference engines are read-only baselines: refresh only when measured, never ratcheted
    for (const engine of ['playwright', 'cypress']) {
      if (summary[engine]) {
        slot[engine] = {
          wallMs: { median: summary[engine].wallMs.median, p95: summary[engine].wallMs.p95 },
          durationMs: {
            median: summary[engine].durationMs.median,
            p95: summary[engine].durationMs.p95,
          },
        };
      }
    }
  }

  if (harnessResults.fullSuite && typeof harnessResults.fullSuite === 'object') {
    merged.fullSuite = { ...merged.fullSuite, ...harnessResults.fullSuite };
    for (const key of FULL_SUITE_CONTROLLED) {
      if (harnessResults.fullSuite[key] !== undefined) {
        rolledKeys.push(`fullSuite.${key}`);
      }
    }
  }

  const pendingUpdates = [];
  const regressions = [];
  for (const key of rolledKeys) {
    const bound = merged.ratchetBounds[key];
    const source = key.startsWith('mirror.')
      ? resolveCandidate({ scenarios: harnessResults.scenarios }, key)
      : harnessResults.fullSuite?.[key.slice('fullSuite.'.length)];
    if (!bound || !isPosFinite(source)) continue;
    const allowedMax = expectedMaxAllowed(bound.baselineMs, tolerance);
    if (source > allowedMax) {
      regressions.push(
        `${key}: candidate ${source}ms exceeds maxAllowedMs ${allowedMax}ms (baseline ${bound.baselineMs}ms, tolerance +${(tolerance * 100).toFixed(1)}%)`,
      );
    }
    pendingUpdates.push({ bound, source });
  }
  if (regressions.length > 0 && !envMeta.allowRegression) {
    throw new Error(
      `Refusing to merge regressed performance baseline (${regressions.length} key(s) exceed maxAllowedMs):\n  ${regressions.join('\n  ')}`,
    );
  }
  for (const { bound, source } of pendingUpdates) {
    bound.previousMs = bound.baselineMs;
    bound.baselineMs = source;
    bound.maxAllowedMs = expectedMaxAllowed(source, tolerance);
  }

  merged.measuredAt = envMeta.measuredAt ?? harnessResults.finishedAt ?? new Date().toISOString();
  merged.commit = envMeta.commit ?? merged.commit;
  merged.env = {
    ...merged.env,
    ...(envMeta.machine !== undefined ? { machine: envMeta.machine } : {}),
    ...(envMeta.os !== undefined ? { os: envMeta.os } : {}),
    ...(envMeta.chrome !== undefined ? { chrome: envMeta.chrome } : {}),
    ...(envMeta.concurrency !== undefined ? { concurrency: envMeta.concurrency } : {}),
    ...(envMeta.loadGateOverride !== undefined
      ? { loadGateOverride: envMeta.loadGateOverride }
      : {}),
  };
  return merged;
}

function parseArgs(argv) {
  const get = (flag) => {
    const index = argv.indexOf(flag);
    return index >= 0 ? argv[index + 1] : undefined;
  };
  return { baseline: get('--baseline') ?? DEFAULT_BASELINE_PATH, compare: get('--compare') };
}

function main() {
  const { baseline: baselinePath, compare: comparePath } = parseArgs(process.argv.slice(2));

  let baseline;
  try {
    baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
  } catch {
    console.error(
      `[check:flux-cli-perf-baseline] baseline file missing or unreadable: ${baselinePath}`,
    );
    process.exit(1);
  }

  let samplesOk = true;
  try {
    JSON.parse(readFileSync(DEFAULT_SAMPLES_PATH, 'utf8'));
  } catch {
    samplesOk = false;
  }

  const validation = validatePerfBaseline(baseline, { samplesOk });
  let comparison = null;
  if (comparePath) {
    let results;
    try {
      results = JSON.parse(readFileSync(comparePath, 'utf8'));
    } catch {
      console.error(
        `[check:flux-cli-perf-baseline] results file missing or unreadable: ${comparePath}`,
      );
      process.exit(1);
    }
    comparison = comparePerfResults(baseline, results);
  }

  console.log(
    `[check:flux-cli-perf-baseline] ${path.basename(baselinePath)} (tolerance +${Math.round(baseline.tolerance * 100)}%, ${CONTROLLED_METRIC_KEYS.length} controlled metrics)`,
  );
  const errors = [...validation.errors, ...(comparison?.errors ?? [])];
  const hints = [...validation.hints, ...(comparison?.hints ?? [])];

  if (errors.length === 0) {
    console.log(
      comparison
        ? `  compared ${comparison.checked.length} measured controlled metrics: within ratchet bounds`
        : '  baseline shape and ratchet bounds valid',
    );
  } else {
    console.error('[check:flux-cli-perf-baseline] RATCHET VIOLATION:');
    for (const error of errors) console.error(`  ${error}`);
  }
  if (hints.length > 0) {
    console.log('[check:flux-cli-perf-baseline] tightening opportunities:');
    for (const hint of hints) console.log(`  ${hint}`);
  }

  if (errors.length > 0) process.exit(1);
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
) {
  main();
}

import path from 'node:path';
import {
  DEFAULT_MANIFEST_PATH,
  DEFAULT_MIRROR_SCENARIOS,
  REPO_ROOT,
} from './flux-cli-perf-samples.mjs';
export { parseCypressReport, parseFluxReport, parsePlaywrightReport } from './harness-reports.mjs';

const DEFAULT_LOAD_THRESHOLD_PER_CORE = 0.7;
const DEFAULT_PORT = 4175;
const DEFAULT_XLANG_PORT = 4180;
const DEFAULT_PW_WORKTREE_REL = '../nop-chaos-flux-pw-baseline';
const DEFAULT_CYPRESS_HARNESS_REL = '../nop-chaos-flux-cypress-harness';

const VALID_ENGINES = new Set(['flux', 'playwright', 'cypress', 'both', 'all']);

function formatDateStamp(date = new Date()) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatHelpText() {
  return [
    'Usage: node scripts/bench/flux-cli-perf-harness.mjs [options]',
    '',
    'Options:',
    '  --engine <flux|playwright|cypress|both|all>',
    '                                    Engine(s) to benchmark (default: both; both=flux+playwright, all=three-way)',
    '  --scenarios <name,...|all>        Comma-separated logical scenario names or "all"',
    `                                    (default: ${DEFAULT_MIRROR_SCENARIOS.join(',')})`,
    '  --rounds <N>                      Formal measurement rounds per scenario (default: 3)',
    '  --warmup <N>                      Warmup rounds per scenario, excluded from stats (default: 1)',
    '  --out <dir>                       Output directory (default: _tmp/flux-cli-perf/<YYYY-MM-DD>/)',
    '  --playwright-worktree <path>      Old Playwright baseline worktree (default: ../nop-chaos-flux-pw-baseline)',
    '  --cypress-harness <path>          Off-repo Cypress harness dir (default: ../nop-chaos-flux-cypress-harness)',
    '  --flux-root <path>                Flux repo/worktree root for CLI + dev servers (default: repo root)',
    '  --dev-server-root <path>          Override cwd for Vite dev server (default: same as --flux-root)',
    '  --manifest <path>                 Frozen samples manifest JSON (default: scripts/baselines/flux-cli-perf-samples.json)',
    '  --port <N>                        Dev server port (default: 4175)',
    '  --xlang-port <N>                  xlang mock server port (default: 4180)',
    `  --load-threshold <float>          Per-core 1m loadavg gate threshold (default: ${DEFAULT_LOAD_THRESHOLD_PER_CORE})`,
    '  --allow-loaded                    Allow running when machine load exceeds gate (annotated in output)',
    '  --write-baseline [path]           Merge measured results into the perf ratchet baseline (default: scripts/baselines/flux-cli-perf.json); rejected on infraFailures/loadGated',
    '  --help, -h                        Show this help message',
  ].join('\n');
}

function parsePositiveInt(raw, flag) {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`${flag} requires a positive integer (got "${raw}")`);
  }
  return n;
}

function parseNonNegativeInt(raw, flag) {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) {
    throw new Error(`${flag} requires a non-negative integer (got "${raw}")`);
  }
  return n;
}

function parsePositiveFloat(raw, flag) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error(`${flag} requires a positive number (got "${raw}")`);
  }
  return n;
}

export function parseHarnessArgs(argv, { today = formatDateStamp(), repoRoot = REPO_ROOT } = {}) {
  const resolvedRoot = path.resolve(repoRoot);
  const opts = {
    help: false,
    engine: 'both',
    engines: ['flux', 'playwright'],
    scenariosRaw: 'default',
    rounds: 3,
    warmup: 1,
    outDir: path.resolve(resolvedRoot, '_tmp', 'flux-cli-perf', today),
    playwrightWorktree: path.resolve(resolvedRoot, DEFAULT_PW_WORKTREE_REL),
    cypressHarness: path.resolve(resolvedRoot, DEFAULT_CYPRESS_HARNESS_REL),
    fluxRoot: resolvedRoot,
    devServerRoot: null,
    manifestPath: DEFAULT_MANIFEST_PATH,
    port: DEFAULT_PORT,
    xlangPort: DEFAULT_XLANG_PORT,
    loadThreshold: DEFAULT_LOAD_THRESHOLD_PER_CORE,
    allowLoaded: false,
    writeBaseline: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`${arg} requires a value`);
      return argv[++i];
    };
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--engine') {
      const val = next();
      if (!VALID_ENGINES.has(val)) {
        throw new Error(`--engine must be one of flux|playwright|cypress|both|all (got "${val}")`);
      }
      opts.engine = val;
      opts.engines =
        val === 'both'
          ? ['flux', 'playwright']
          : val === 'all'
            ? ['flux', 'playwright', 'cypress']
            : [val];
    } else if (arg === '--scenarios') {
      opts.scenariosRaw = next();
    } else if (arg === '--rounds') {
      opts.rounds = parsePositiveInt(next(), '--rounds');
    } else if (arg === '--warmup') {
      opts.warmup = parseNonNegativeInt(next(), '--warmup');
    } else if (arg === '--out') {
      opts.outDir = path.resolve(next());
    } else if (arg === '--playwright-worktree') {
      opts.playwrightWorktree = path.resolve(next());
    } else if (arg === '--cypress-harness') {
      opts.cypressHarness = path.resolve(next());
    } else if (arg === '--flux-root') {
      opts.fluxRoot = path.resolve(next());
    } else if (arg === '--dev-server-root') {
      opts.devServerRoot = path.resolve(next());
    } else if (arg === '--manifest') {
      opts.manifestPath = path.resolve(next());
    } else if (arg === '--port') {
      opts.port = parsePositiveInt(next(), '--port');
    } else if (arg === '--xlang-port') {
      opts.xlangPort = parsePositiveInt(next(), '--xlang-port');
    } else if (arg === '--load-threshold') {
      opts.loadThreshold = parsePositiveFloat(next(), '--load-threshold');
    } else if (arg === '--allow-loaded') {
      opts.allowLoaded = true;
    } else if (arg === '--write-baseline') {
      const peek = argv[i + 1];
      opts.writeBaseline =
        peek && !peek.startsWith('--')
          ? path.resolve(next())
          : path.resolve(resolvedRoot, 'scripts', 'baselines', 'flux-cli-perf.json');
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!opts.devServerRoot) {
    opts.devServerRoot = opts.fluxRoot;
  }

  return opts;
}

/**
 * ABBA alternation order formula:
 * For formal round i in [1, N]:
 *   dual engines [A, B]:   i odd -> [A, B]; i even -> [B, A]
 *   three engines [A,B,C]: i odd -> [A, B, C]; i even -> [C, B, A]
 *   other engine counts:   declaration order repeated every round.
 * Dual yields N=1: AB; N=2: AB BA; N=3: AB BA AB.
 * Three-way (flux, playwright, cypress) yields N=1: F P C; N=2: F P C C P F;
 * N=3: F P C C P F F P C.
 */
export function buildAbbaOrder(rounds, engines) {
  const schedule = [];
  for (let round = 1; round <= rounds; round += 1) {
    if (engines.length === 2 || engines.length === 3) {
      schedule.push(round % 2 === 1 ? [...engines] : [...engines].reverse());
    } else {
      schedule.push([...engines]);
    }
  }
  return schedule;
}

function fluxStemFromPath(relPath) {
  return relPath.replace(/^tests\/e2e\/flux\//, '').replace(/\.flux-spec\.ts$/, '');
}

function pwStemFromPath(relPath) {
  return relPath.replace(/^tests\/e2e\//, '').replace(/\.spec\.ts$/, '');
}

function cyStemFromPath(relPath) {
  return relPath.replace(/^cypress\/e2e\//, '').replace(/\.cy\.js$/, '');
}

export function resolveScenarioList(scenariosRaw, manifest, engines) {
  const wantFlux = engines.includes('flux');
  const wantPw = engines.includes('playwright');
  const wantCy = engines.includes('cypress');
  const scenarioMap = manifest.scenarioMap ?? {};

  if (scenariosRaw === 'all') {
    const byName = new Map();
    if (wantFlux) {
      for (const entry of manifest.samples?.new ?? []) {
        const name = fluxStemFromPath(entry.path);
        const rec = byName.get(name) ?? { name };
        rec.flux = entry.path;
        byName.set(name, rec);
      }
    }
    if (wantPw) {
      for (const entry of manifest.samples?.old ?? []) {
        const name = pwStemFromPath(entry.path);
        const rec = byName.get(name) ?? { name };
        rec.playwright = entry.path;
        byName.set(name, rec);
      }
    }
    if (wantCy) {
      for (const entry of manifest.samples?.cypress ?? []) {
        const name = cyStemFromPath(entry.path);
        const rec = byName.get(name) ?? { name };
        rec.cypress = entry.path;
        byName.set(name, rec);
      }
    }
    return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  const names =
    scenariosRaw === 'default'
      ? (manifest.defaultMirrorScenarios ?? DEFAULT_MIRROR_SCENARIOS)
      : scenariosRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

  if (names.length === 0) {
    throw new Error('--scenarios resolved to an empty scenario list');
  }

  const fluxByStem = new Map(
    (manifest.samples?.new ?? []).map((e) => [fluxStemFromPath(e.path), e.path]),
  );
  const pwByStem = new Map(
    (manifest.samples?.old ?? []).map((e) => [pwStemFromPath(e.path), e.path]),
  );
  const cyByStem = new Map(
    (manifest.samples?.cypress ?? []).map((e) => [cyStemFromPath(e.path), e.path]),
  );

  return names.map((name) => {
    const mapped = scenarioMap[name];
    const fluxPath = mapped?.flux ?? fluxByStem.get(name);
    const pwPath = mapped?.playwright ?? pwByStem.get(name);
    const cyPath = mapped?.cypress ?? cyByStem.get(name);
    if (wantFlux && !fluxPath) {
      throw new Error(`Scenario "${name}" has no flux spec mapping in manifest`);
    }
    if (wantPw && !pwPath) {
      throw new Error(`Scenario "${name}" has no playwright spec mapping in manifest`);
    }
    if (wantCy && !cyPath) {
      throw new Error(`Scenario "${name}" has no cypress spec mapping in manifest`);
    }
    return {
      name,
      ...(fluxPath ? { flux: fluxPath } : {}),
      ...(pwPath ? { playwright: pwPath } : {}),
      ...(cyPath ? { cypress: cyPath } : {}),
    };
  });
}

export function computePercentile(values, percentile) {
  const clean = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (clean.length === 0) return null;
  const sorted = [...clean].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const idx = (percentile / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return sorted[lo] + frac * (sorted[hi] - sorted[lo]);
}

export function computeMedian(values) {
  return computePercentile(values, 50);
}

export function evaluateLoadGate({
  loadAvg1m,
  cpuCount,
  threshold = DEFAULT_LOAD_THRESHOLD_PER_CORE,
  allowLoaded = false,
}) {
  const safeCpus = Math.max(1, cpuCount || 1);
  const perCoreLoad = Number((loadAvg1m / safeCpus).toFixed(4));
  const exceeded = perCoreLoad > threshold;
  return {
    loadAvg1m: Number(loadAvg1m.toFixed(4)),
    cpuCount: safeCpus,
    perCoreLoad,
    threshold,
    exceeded,
    loadGated: exceeded && !allowLoaded,
    overridden: exceeded && allowLoaded,
  };
}

function summarizeEngineSamples(formalSamples) {
  const valid = formalSamples.filter((s) => !s.infraFailure);
  const wallValues = valid.map((s) => s.wallMs);
  const durationValues = valid.map((s) => s.durationMs).filter((v) => typeof v === 'number');
  return {
    formalRounds: formalSamples.length,
    validRounds: valid.length,
    infraFailures: formalSamples.length - valid.length,
    passedTotal: valid.reduce((acc, s) => acc + s.passed, 0),
    failedTotal: valid.reduce((acc, s) => acc + s.failed, 0),
    wallMs: {
      values: wallValues,
      median: computeMedian(wallValues),
      p95: computePercentile(wallValues, 95),
    },
    durationMs: {
      values: durationValues,
      median: computeMedian(durationValues),
      p95: computePercentile(durationValues, 95),
    },
  };
}

function ratio(baseline, candidate) {
  if (typeof baseline !== 'number' || typeof candidate !== 'number' || candidate <= 0) return null;
  return Number((baseline / candidate).toFixed(4));
}

export async function executeBenchmarkPlan(options, deps) {
  const {
    manifest,
    runEngine,
    sampleLoad,
    envMetaBase = {},
    now = () => new Date().toISOString(),
  } = deps;
  const scenarios = resolveScenarioList(options.scenariosRaw, manifest, options.engines);
  const formalOrder = buildAbbaOrder(options.rounds, options.engines);
  const loadSamples = [];
  let anyLoadExceeded = false;
  let loadGated = false;
  let loadGateOverride = false;
  let infraFailures = 0;

  const checkLoad = (stage) => {
    const raw = sampleLoad();
    const verdict = evaluateLoadGate({
      loadAvg1m: raw.loadAvg1m,
      cpuCount: raw.cpuCount,
      threshold: options.loadThreshold,
      allowLoaded: options.allowLoaded,
    });
    loadSamples.push({ stage, at: now(), ...verdict });
    if (verdict.exceeded) anyLoadExceeded = true;
    if (verdict.overridden) loadGateOverride = true;
    if (verdict.loadGated) loadGated = true;
    return verdict;
  };

  const scenarioResults = {};
  const startedAt = now();

  // Pre-flight load gate check before launching formal/warmup runs
  const preflightLoad = checkLoad('preflight');
  if (!preflightLoad.loadGated) {
    for (const scenario of scenarios) {
      const warmupRuns = [];
      const formalRuns = [];

      // Warmup rounds (excluded from statistics)
      for (let w = 1; w <= options.warmup; w += 1) {
        for (const engine of options.engines) {
          const specRelPath = scenario[engine];
          if (!specRelPath) continue;
          const res = await runEngine({ engine, scenario, specRelPath, phase: 'warmup', round: w });
          warmupRuns.push({
            engine,
            round: w,
            spec: specRelPath,
            wallMs: Number(res.wallMs.toFixed(2)),
            ...res.parsed,
          });
          if (res.parsed.infraFailure) infraFailures += 1;
        }
      }

      // Formal ABBA rounds
      for (let rIdx = 0; rIdx < formalOrder.length; rIdx += 1) {
        const roundNum = rIdx + 1;
        const roundLoad = checkLoad(`${scenario.name}:formal:${roundNum}`);
        if (roundLoad.loadGated) break;
        const enginePair = formalOrder[rIdx];
        for (const engine of enginePair) {
          const specRelPath = scenario[engine];
          if (!specRelPath) continue;
          const res = await runEngine({
            engine,
            scenario,
            specRelPath,
            phase: 'formal',
            round: roundNum,
          });
          formalRuns.push({
            engine,
            round: roundNum,
            orderInRound: enginePair,
            spec: specRelPath,
            wallMs: Number(res.wallMs.toFixed(2)),
            ...res.parsed,
          });
          if (res.parsed.infraFailure) infraFailures += 1;
        }
      }

      const fluxFormal = formalRuns.filter((r) => r.engine === 'flux');
      const pwFormal = formalRuns.filter((r) => r.engine === 'playwright');
      const cyFormal = formalRuns.filter((r) => r.engine === 'cypress');
      const fluxSummary = options.engines.includes('flux')
        ? summarizeEngineSamples(fluxFormal)
        : null;
      const pwSummary = options.engines.includes('playwright')
        ? summarizeEngineSamples(pwFormal)
        : null;
      const cySummary = options.engines.includes('cypress')
        ? summarizeEngineSamples(cyFormal)
        : null;

      scenarioResults[scenario.name] = {
        paths: {
          ...(scenario.flux ? { flux: scenario.flux } : {}),
          ...(scenario.playwright ? { playwright: scenario.playwright } : {}),
          ...(scenario.cypress ? { cypress: scenario.cypress } : {}),
        },
        warmupRuns,
        formalRuns,
        summary: {
          ...(fluxSummary ? { flux: fluxSummary } : {}),
          ...(pwSummary ? { playwright: pwSummary } : {}),
          ...(cySummary ? { cypress: cySummary } : {}),
          ...(fluxSummary && pwSummary
            ? {
                speedup: {
                  wallMedian: ratio(pwSummary.wallMs.median, fluxSummary.wallMs.median),
                  wallP95: ratio(pwSummary.wallMs.p95, fluxSummary.wallMs.p95),
                  durationMedian: ratio(pwSummary.durationMs.median, fluxSummary.durationMs.median),
                  durationP95: ratio(pwSummary.durationMs.p95, fluxSummary.durationMs.p95),
                },
              }
            : {}),
          ...(fluxSummary && cySummary
            ? {
                speedupCypress: {
                  wallMedian: ratio(cySummary.wallMs.median, fluxSummary.wallMs.median),
                  wallP95: ratio(cySummary.wallMs.p95, fluxSummary.wallMs.p95),
                  durationMedian: ratio(cySummary.durationMs.median, fluxSummary.durationMs.median),
                  durationP95: ratio(cySummary.durationMs.p95, fluxSummary.durationMs.p95),
                },
              }
            : {}),
        },
      };

      if (loadGated) break;
    }
  }

  const finishedAt = now();
  const env = {
    schemaVersion: 1,
    timestamp: startedAt,
    finishedAt,
    machine: envMetaBase.machine ?? 'unknown',
    os: envMetaBase.os ?? 'unknown',
    browsers: envMetaBase.browsers ?? {},
    concurrency: envMetaBase.concurrency ?? {},
    newCommit: manifest.meta?.newCommit ?? null,
    oldCommit: manifest.meta?.oldCommit ?? null,
    fluxRoot: options.fluxRoot,
    devServerRoot: options.devServerRoot ?? options.fluxRoot,
    playwrightWorktree: options.playwrightWorktree,
    cypressHarness: options.cypressHarness ?? null,
    devServerPort: options.port,
    xlangMockPort: options.xlangPort,
    protocol: {
      engines: options.engines,
      rounds: options.rounds,
      warmup: options.warmup,
      abbaFormula:
        options.engines.length === 3
          ? 'round i in [1..N]: odd -> [flux, playwright, cypress], even -> [cypress, playwright, flux]'
          : 'round i in [1..N]: odd -> [flux, playwright], even -> [playwright, flux]',
      percentileFormula: 'R-7 linear interpolation',
      loadThresholdPerCore: options.loadThreshold,
    },
    fairnessNotes: envMetaBase.fairnessNotes ?? [],
    loadExceeded: anyLoadExceeded,
    loadGated,
    loadGateOverride,
    loadSamples,
  };

  const results = {
    schemaVersion: 1,
    startedAt,
    finishedAt,
    engines: options.engines,
    rounds: options.rounds,
    warmup: options.warmup,
    loadExceeded: anyLoadExceeded,
    loadGated,
    loadGateOverride,
    infraFailures,
    scenarios: scenarioResults,
  };

  let exitCode = 0;
  if (loadGated) exitCode = 3;
  else if (infraFailures > 0) exitCode = 1;

  return { exitCode, env, results };
}

/** Final CLI exit code: a refused `--write-baseline` (4) stays non-zero even on a passing run. */
export function resolveFinalExitCode(baselineRejected, outcomeExitCode) {
  if (baselineRejected) return 4;
  return outcomeExitCode;
}

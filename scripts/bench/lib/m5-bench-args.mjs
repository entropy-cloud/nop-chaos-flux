// FW-11 m5-bench CLI argument contracts (plan 2026-12-27-fw11-bench-toolchain-plan).
// Pure parsing + overwrite-protection logic; no process I/O except through the
// injected `exists` function (defaults to node:fs existsSync at call sites).

const DEFAULT_PORT = 4175;
const DEFAULT_RUNS = 3;
const DEFAULT_COOLDOWN_MS = 20000;
const DEFAULT_PROBES_PER_ARM = 3;
const DEFAULT_MIN_GAP_MS = 6000;
const DEFAULT_NOISE_BAND = 15;
const KNOWN_ARMS = ['stage-a', 'signal'];

function readFlag(argv, names) {
  for (let i = 0; i < argv.length; i += 1) {
    if (names.includes(argv[i])) return argv[i + 1];
  }
  return undefined;
}

function hasFlag(argv, name) {
  return argv.includes(name);
}

function parseNumber(value, name, errors) {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isFinite(n)) {
    errors.push(`${name} expects a number (got "${value}")`);
    return undefined;
  }
  return n;
}

function base(values, errors, help) {
  return { ok: errors.length === 0, errors, values, help };
}

const PROBE_HELP = `m5-bench-probe — single M5 bench probe over the playground performance-table page.

Usage: node scripts/bench/m5-bench-probe.mjs --out <path> [options]

Options:
  --out <path>      (required) output JSON path; refuses an existing file unless --force
  --force           overwrite existing output file explicitly
  --port <n>        playground dev server port (default ${DEFAULT_PORT})
  --label <s>       run label (default "unlabeled")
  --max-load <n>    contract-window threshold (default 40); load >= threshold: no browser
                    launch, exit code 3, record marked "not a contract number"
  --help            this text

Prerequisites: playground dev server (pnpm dev, default 127.0.0.1:4175) and
packages/flux-test-server/dist/launcher.js (pnpm --filter @nop-chaos/flux-test-server build).`;

const BATCH_HELP = `m5-bench-batch — multi-run M5 bench batch (3runs + quiet-window collector, productized).

Usage: node scripts/bench/m5-bench-batch.mjs --out-prefix <path> [options]

Options:
  --out-prefix <path>  (required) per-run outputs <prefix>-run<k>.json + <prefix>-summary.json;
                       refuses existing outputs unless --force
  --force              overwrite existing outputs explicitly
  --runs <n>           number of runs (default ${DEFAULT_RUNS})
  --quiet-load <n>     wait for a quiet window (load < n) before each run (default 25)
  --no-quiet-wait      disable quiet-window waiting (immediate sampling; runs over --max-load
                       are skipped, 3runs semantics)
  --cooldown-ms <n>    delay between runs (default ${DEFAULT_COOLDOWN_MS})
  --port <n>           playground dev server port (default ${DEFAULT_PORT})
  --label <s>          run label base (default "batch")
  --max-load <n>       contract-window threshold (default 40)
  --help               this text

Prerequisites: see m5-bench-probe --help.`;

const AB_HELP = `m5-bench-ab — A/B interleave driver over the kernel DEFAULT_BACKEND (stage-a vs signal).

Usage: node scripts/bench/m5-bench-ab.mjs --out <prefix> [options]

Options:
  --out <path>            (required) summary prefix; writes <out>-ab-summary.json and per-probe
                          <out>-<arm>-<k>.json; refuses existing outputs unless --force
  --force                 overwrite existing outputs explicitly
  --arms <a,b>            arm order = interleave order (default "stage-a,signal")
  --probes-per-arm <n>    probes per arm (default ${DEFAULT_PROBES_PER_ARM})
  --min-gap-ms <n>        minimum gap between probes (default ${DEFAULT_MIN_GAP_MS})
  --noise-band <pct>      within-noise band on per-bracket min delta, percent (default ${DEFAULT_NOISE_BAND};
                          judgment is descriptive only, never a pass claim)
  --port <n>              playground dev server port (default ${DEFAULT_PORT})
  --label <s>             run label (default "ab")
  --max-load <n>          contract-window threshold (default 40)
  --help                  this text

Mechanism: driver-side guarded source flip of DEFAULT_BACKEND in
packages/flux-runtime/src/state-kernel/kernel.ts plus a stage-A replica
registration patch on the playground entry, applied/reverted per probe with
byte-exact verify and git-clean restore. Interrupt-safe via SIGINT/exit hooks.

Prerequisites: see m5-bench-probe --help.`;

export function parseProbeArgs(argv) {
  const errors = [];
  const values = { force: hasFlag(argv, '--force'), help: hasFlag(argv, '--help') };
  if (values.help) return base(values, [], PROBE_HELP);
  values.out = readFlag(argv, ['--out']);
  if (!values.out) errors.push('--out is required (output JSON path)');
  values.port = parseNumber(readFlag(argv, ['--port']), '--port', errors) ?? DEFAULT_PORT;
  values.label = readFlag(argv, ['--label']) ?? 'unlabeled';
  values.maxLoad = parseNumber(readFlag(argv, ['--max-load']), '--max-load', errors) ?? 40;
  return base(values, errors, values.help ? PROBE_HELP : null);
}

export function parseBatchArgs(argv) {
  const errors = [];
  const values = { force: hasFlag(argv, '--force'), help: hasFlag(argv, '--help') };
  if (values.help) return base(values, [], BATCH_HELP);
  values.outPrefix = readFlag(argv, ['--out-prefix']);
  if (!values.outPrefix) errors.push('--out-prefix is required (output path prefix)');
  values.runs = parseNumber(readFlag(argv, ['--runs']), '--runs', errors) ?? DEFAULT_RUNS;
  const hasQuietLoad = argv.includes('--quiet-load');
  const hasNoQuietWait = argv.includes('--no-quiet-wait');
  if (hasQuietLoad && hasNoQuietWait) {
    errors.push('--quiet-load and --no-quiet-wait are mutually exclusive');
  }
  values.quietWait = !hasNoQuietWait;
  values.quietLoad = parseNumber(readFlag(argv, ['--quiet-load']), '--quiet-load', errors) ?? 25;
  values.cooldownMs =
    parseNumber(readFlag(argv, ['--cooldown-ms']), '--cooldown-ms', errors) ?? DEFAULT_COOLDOWN_MS;
  values.port = parseNumber(readFlag(argv, ['--port']), '--port', errors) ?? DEFAULT_PORT;
  values.label = readFlag(argv, ['--label']) ?? 'batch';
  values.maxLoad = parseNumber(readFlag(argv, ['--max-load']), '--max-load', errors) ?? 40;
  values.runPaths = [];
  for (let k = 1; k <= values.runs; k += 1) {
    values.runPaths.push(`${values.outPrefix}-run${k}.json`);
  }
  values.summaryPath = `${values.outPrefix}-summary.json`;
  return base(values, errors, values.help ? BATCH_HELP : null);
}

export function parseAbArgs(argv) {
  const errors = [];
  const values = { force: hasFlag(argv, '--force'), help: hasFlag(argv, '--help') };
  if (values.help) return base(values, [], AB_HELP);
  values.out = readFlag(argv, ['--out']);
  if (!values.out) errors.push('--out is required (summary path prefix)');
  const armsRaw = readFlag(argv, ['--arms']) ?? 'stage-a,signal';
  values.arms = String(armsRaw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const arm of values.arms) {
    if (!KNOWN_ARMS.includes(arm)) errors.push(`unknown arm "${arm}" (known: ${KNOWN_ARMS.join(', ')})`);
  }
  if (values.arms.length === 0) errors.push('--arms must name at least one arm');
  values.probesPerArm =
    parseNumber(readFlag(argv, ['--probes-per-arm']), '--probes-per-arm', errors) ??
    DEFAULT_PROBES_PER_ARM;
  values.minGapMs =
    parseNumber(readFlag(argv, ['--min-gap-ms']), '--min-gap-ms', errors) ?? DEFAULT_MIN_GAP_MS;
  values.noiseBand =
    parseNumber(readFlag(argv, ['--noise-band']), '--noise-band', errors) ?? DEFAULT_NOISE_BAND;
  values.port = parseNumber(readFlag(argv, ['--port']), '--port', errors) ?? DEFAULT_PORT;
  values.label = readFlag(argv, ['--label']) ?? 'ab';
  values.maxLoad = parseNumber(readFlag(argv, ['--max-load']), '--max-load', errors) ?? 40;
  values.summaryPath = `${values.out}-ab-summary.json`;
  values.probePaths = [];
  for (let k = 1; k <= values.probesPerArm; k += 1) {
    for (const arm of values.arms) {
      values.probePaths.push(`${values.out}-${arm}-${k}.json`);
    }
  }
  return base(values, errors, values.help ? AB_HELP : null);
}

export function checkOverwriteProtection(paths, force, exists) {
  const conflicts = paths.filter((p) => !force && exists(p));
  return {
    ok: conflicts.length === 0,
    conflicts,
    error: conflicts.length
      ? `refusing to overwrite existing output(s): ${conflicts.join(', ')} — pass --force to overwrite`
      : null,
  };
}

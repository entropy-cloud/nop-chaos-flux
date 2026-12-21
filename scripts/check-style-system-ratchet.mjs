import { execFileSync } from 'child_process';
import { readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { METRIC_KEYS, collectStyleMetrics } from './style-system-ratchet/collect.mjs';

export { collectStyleMetrics };

// M1-WI2 style-regression ratchet. Counts four style-debt families over the
// product surface (packages/ + apps/) and fails when any metric or duplicated
// token owner set grows beyond scripts/baselines/style-system-ratchet-baseline.json.
//
// The metrics are deliberately deterministic text/AST counters, not a styling
// linter: unlayered CSS rules, !important declarations, arbitrary-value utility
// tokens, literal color tokens, and duplicated global custom-property sources.

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const defaultRoot = path.join(__dirname, '..');
const defaultBaselineRel = 'scripts/baselines/style-system-ratchet-baseline.json';
const BASELINE_SCHEMA_VERSION = 1;
const BASELINE_DESCRIPTION =
  'Style-system regression ratchet (M1-WI2): unlayered CSS rules/files, !important declarations, arbitrary-value utility tokens, literal color tokens, and duplicate global custom-property sources. Any growth fails check:style-system-ratchet; shrink the baseline consciously via --update-baselines.';
const BASELINE_SCOPE =
  'packages/** + apps/** excluding node_modules/dist/.turbo/coverage/temp/test-results/.git and test paths (shared isTestFile substring match: .test., .spec., __tests__, test-support); duplicate-token scan excludes packages/flux-test-server/**.';

function validateBaselineShape(baseline) {
  const failures = [];
  if (!baseline || typeof baseline !== 'object' || Array.isArray(baseline)) {
    return ['baseline root must be a JSON object'];
  }
  if (baseline.schemaVersion !== BASELINE_SCHEMA_VERSION) {
    failures.push(`schemaVersion must be ${BASELINE_SCHEMA_VERSION}`);
  }
  const header = baseline._header;
  if (!header || typeof header !== 'object' || Array.isArray(header)) {
    failures.push('_header must be an object');
  } else {
    if (typeof header.description !== 'string' || !header.description.trim())
      failures.push('_header.description must be a string');
    if (typeof header.lastUpdated !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(header.lastUpdated)) {
      failures.push('_header.lastUpdated must be a YYYY-MM-DD string');
    }
    if (
      header.reRegistrationNotes !== undefined &&
      (!Array.isArray(header.reRegistrationNotes) ||
        header.reRegistrationNotes.some((note) => typeof note !== 'string'))
    ) {
      failures.push('_header.reRegistrationNotes must be an array of strings');
    }
  }
  if (
    typeof baseline.measuredAt !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(baseline.measuredAt) ||
    Number.isNaN(Date.parse(baseline.measuredAt))
  ) {
    failures.push('measuredAt must be an ISO 8601 UTC string');
  }
  if (
    !(
      baseline.sourceCommit === null ||
      (typeof baseline.sourceCommit === 'string' && /^[0-9a-f]{40}$/.test(baseline.sourceCommit))
    )
  ) {
    failures.push('sourceCommit must be a 40-char SHA or null');
  }
  const metrics = baseline.metrics;
  if (!metrics || typeof metrics !== 'object' || Array.isArray(metrics)) {
    failures.push('metrics must be an object');
  } else {
    const keys = Object.keys(metrics);
    for (const key of METRIC_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(metrics, key))
        failures.push(`metrics missing key ${key}`);
    }
    for (const key of keys) {
      if (!METRIC_KEYS.includes(key)) failures.push(`metrics has unexpected key ${key}`);
    }
    for (const key of METRIC_KEYS) {
      const value = metrics[key];
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
        failures.push(`metrics.${key} must be a finite non-negative number`);
      }
    }
  }
  const map = baseline.duplicateGlobalTokens;
  if (!map || typeof map !== 'object' || Array.isArray(map)) {
    failures.push('duplicateGlobalTokens must be an object');
  } else {
    let names = 0;
    let extras = 0;
    for (const [name, owners] of Object.entries(map)) {
      names++;
      if (
        !Array.isArray(owners) ||
        owners.length === 0 ||
        owners.some((owner) => typeof owner !== 'string' || !owner)
      ) {
        failures.push(`duplicateGlobalTokens.${name} must be a non-empty array of file paths`);
        continue;
      }
      extras += owners.length - 1;
      const sortedUnique = [...new Set(owners)].sort();
      if (sortedUnique.length !== owners.length)
        failures.push(`duplicateGlobalTokens.${name} has duplicate owners`);
      if (sortedUnique.some((owner, index) => owner !== owners[index])) {
        failures.push(`duplicateGlobalTokens.${name} owners must be sorted`);
      }
    }
    if (metrics && typeof metrics === 'object') {
      if (
        typeof metrics.duplicateGlobalTokenNames === 'number' &&
        names !== metrics.duplicateGlobalTokenNames
      ) {
        failures.push(
          `duplicateGlobalTokens has ${names} names but metrics.duplicateGlobalTokenNames is ${metrics.duplicateGlobalTokenNames}`,
        );
      }
      if (
        typeof metrics.duplicateGlobalTokenExtraDefinitions === 'number' &&
        extras !== metrics.duplicateGlobalTokenExtraDefinitions
      ) {
        failures.push(
          `duplicateGlobalTokens has ${extras} extra definitions but metrics.duplicateGlobalTokenExtraDefinitions is ${metrics.duplicateGlobalTokenExtraDefinitions}`,
        );
      }
    }
  }
  return failures;
}

export function evaluateStyleRatchet(current, baseline) {
  const failures = validateBaselineShape(baseline);
  const tightenings = [];
  if (!current || typeof current !== 'object') {
    failures.push('current metrics are missing');
    return { failures, tightenings, ok: false };
  }
  const baselineMetrics = (baseline && baseline.metrics) || {};
  const currentMetrics = current.metrics || {};
  if (baselineMetrics && typeof baselineMetrics === 'object') {
    for (const key of METRIC_KEYS) {
      const registered = baselineMetrics[key];
      const actual = currentMetrics[key];
      if (typeof registered !== 'number' || typeof actual !== 'number') continue;
      if (actual > registered) {
        failures.push(`${key}: ${actual} > baseline ${registered} (+${actual - registered})`);
      } else if (actual < registered) {
        tightenings.push(
          `${key}: ${actual} < baseline ${registered} — tighten via --update-baselines`,
        );
      }
    }
  }
  const currentMap = current.duplicateGlobalTokens || {};
  const baselineMap = (baseline && baseline.duplicateGlobalTokens) || {};
  if (baselineMap && typeof baselineMap === 'object' && !Array.isArray(baselineMap)) {
    for (const [name, baselineOwners] of Object.entries(baselineMap)) {
      if (!Array.isArray(baselineOwners)) continue;
      const currentOwners = currentMap[name];
      if (!Array.isArray(currentOwners)) {
        tightenings.push(
          `duplicateGlobalTokens ${name}: no longer duplicated — tighten via --update-baselines`,
        );
        continue;
      }
      for (const owner of currentOwners) {
        if (!baselineOwners.includes(owner)) {
          failures.push(`duplicateGlobalTokens ${name}: new owner file ${owner}`);
        }
      }
      for (const owner of baselineOwners) {
        if (!currentOwners.includes(owner)) {
          tightenings.push(
            `duplicateGlobalTokens ${name}: owner file ${owner} no longer declares it — tighten via --update-baselines`,
          );
        }
      }
    }
    for (const name of Object.keys(currentMap)) {
      if (!Object.prototype.hasOwnProperty.call(baselineMap, name)) {
        failures.push(
          `duplicateGlobalTokens: new duplicated token ${name} in ${(currentMap[name] || []).join(', ')}`,
        );
      }
    }
  }
  return { failures, tightenings, ok: failures.length === 0 };
}

export function formatSummary(metrics) {
  return METRIC_KEYS.map((key) => `${key}=${metrics[key]}`).join(' ');
}

// --- CLI -----------------------------------------------------------------------

function parseArgs(argv, root) {
  const get = (flag) => {
    const index = argv.indexOf(flag);
    return index === -1 ? undefined : argv[index + 1];
  };
  const rootArg = get('--root');
  const resolvedRoot = rootArg ? path.resolve(rootArg) : root;
  const baselineArg = get('--baseline');
  return {
    root: resolvedRoot,
    baseline: baselineArg ? path.resolve(baselineArg) : path.join(resolvedRoot, defaultBaselineRel),
    update: argv.includes('--update-baselines'),
    json: argv.includes('--json'),
    note: get('--note'),
  };
}

function currentSourceCommit(root) {
  try {
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return /^[0-9a-f]{40}$/.test(sha) ? sha : null;
  } catch {
    return null;
  }
}

function readExistingHeader(baselinePath) {
  try {
    const existing = JSON.parse(readFileSync(baselinePath, 'utf8'));
    if (
      existing &&
      typeof existing === 'object' &&
      existing._header &&
      typeof existing._header === 'object'
    ) {
      return existing._header;
    }
  } catch {
    // Missing/corrupt previous baseline: a fresh update starts a new header.
  }
  return {};
}

function emitJson(current) {
  process.stdout.write(
    `${JSON.stringify({ metrics: current.metrics, duplicateGlobalTokens: current.duplicateGlobalTokens }, null, 2)}\n`,
  );
}

export const TRANSIENT_VANISH_CAP = 3;

export function reportTransientVanish(current, { log = console.error } = {}) {
  const vanished = current.transientVanished ?? [];
  for (const rel of vanished) {
    log(`[check:style-system-ratchet] transient vanished file skipped: ${rel}`);
  }
  return vanished.length > TRANSIENT_VANISH_CAP;
}

function main() {
  const args = parseArgs(process.argv.slice(2), defaultRoot);
  let current;
  try {
    current = collectStyleMetrics({ root: args.root });
  } catch (error) {
    console.error(`[check:style-system-ratchet] scan failed: ${error?.message ?? error}`);
    process.exit(1);
  }
  if (reportTransientVanish(current)) {
    console.error(
      `[check:style-system-ratchet] FAIL: ${current.transientVanished.length} transient vanishings exceed cap ${TRANSIENT_VANISH_CAP} — rerun when concurrent edits settle`,
    );
    process.exit(1);
  }

  if (args.update) {
    const existingHeader = readExistingHeader(args.baseline);
    const now = new Date().toISOString();
    const notes = Array.isArray(existingHeader.reRegistrationNotes)
      ? [...existingHeader.reRegistrationNotes]
      : [];
    if (typeof args.note === 'string' && args.note.trim()) notes.push(args.note.trim());
    const baseline = {
      schemaVersion: BASELINE_SCHEMA_VERSION,
      _header: {
        description: BASELINE_DESCRIPTION,
        lastUpdated: now.slice(0, 10),
        scope: BASELINE_SCOPE,
        reRegistrationNotes: notes,
      },
      measuredAt: now,
      sourceCommit: currentSourceCommit(args.root),
      metrics: current.metrics,
      duplicateGlobalTokens: current.duplicateGlobalTokens,
    };
    try {
      writeFileSync(args.baseline, `${JSON.stringify(baseline, null, 2)}\n`, 'utf8');
    } catch (error) {
      console.error(
        `[check:style-system-ratchet] cannot write baseline ${args.baseline}: ${error?.message ?? error}`,
      );
      process.exit(1);
    }
    if (args.json) {
      emitJson(current);
      return;
    }
    console.log(`[check:style-system-ratchet] baseline written: ${args.baseline}`);
    console.log(`[check:style-system-ratchet] ${formatSummary(current.metrics)}`);
    return;
  }

  let baseline;
  try {
    baseline = JSON.parse(readFileSync(args.baseline, 'utf8'));
  } catch (error) {
    console.error(
      `[check:style-system-ratchet] cannot read baseline ${args.baseline}: ${error?.message ?? error}`,
    );
    process.exit(1);
  }
  const result = evaluateStyleRatchet(current, baseline);
  if (args.json) emitJson(current);
  if (result.tightenings.length > 0) {
    const write = args.json ? console.error : console.log;
    write('[check:style-system-ratchet] baseline can be tightened:');
    for (const line of result.tightenings) write(`  ${line}`);
  }
  if (!result.ok) {
    console.error('[check:style-system-ratchet] FAIL');
    for (const line of result.failures) console.error(`  ${line}`);
    process.exit(1);
  }
  if (args.json) return;
  console.log(`[check:style-system-ratchet] ok ${formatSummary(current.metrics)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

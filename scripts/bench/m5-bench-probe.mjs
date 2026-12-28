// FW-11 M5 bench probe (plan 2026-12-27-fw11-bench-toolchain-plan).
// Productized from _tmp/mmr-m5-bench-probe.mjs (2026-11-29, mmr M5 plan):
// programmatic fixed-interaction driver over the repo's CDP launcher
// (flux-test-server), driving window.__NOP_M5_BENCH__ installed by
// apps/playground/src/pages/performance-table/m5-bench.ts.
//
// Contract caliber: numbers are contract numbers ONLY when the recorded
// 1-minute load average is < 40 (M5-prereq benchmark contract, see
// docs/architecture/performance-design-requirements.md §M5-prereq).

import { writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import { parseProbeArgs, checkOverwriteProtection } from './lib/m5-bench-args.mjs';
import { readLoadAverage, isContractWindow } from './lib/load-window.mjs';
import { deriveCommitsPerKeystroke } from './lib/m5-bench-commits-per-keystroke.mjs';
import { deriveCommitsPerClick } from './lib/m5-bench-commits-per-click.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const LAUNCHER_PATH = resolve(SCRIPT_DIR, '../../packages/flux-test-server/dist/launcher.js');

export const PREREQ_HINT =
  'prerequisites missing: run `pnpm --filter @nop-chaos/flux-test-server build` (launcher dist) and `pnpm dev` (playground dev server, default 127.0.0.1:4175)';

function loadLauncher() {
  if (!existsSync(LAUNCHER_PATH)) {
    throw new Error(`m5-bench probe: ${PREREQ_HINT} (missing ${LAUNCHER_PATH})`);
  }
  const require = createRequire(import.meta.url);
  return require(LAUNCHER_PATH);
}

async function waitFor(page, expression, timeoutMs, message) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    try {
      last = await page.evaluate(expression, 5000);
      if (last === true) return;
    } catch (error) {
      last = String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`m5-bench probe: ${message} (last=${String(last)})`);
}

export function resolveProbeRun(argv, exists = existsSync) {
  const parsed = parseProbeArgs(argv);
  if (parsed.help) return { kind: 'help', text: parsed.help };
  if (!parsed.ok) return { kind: 'error', errors: parsed.errors };
  const guard = checkOverwriteProtection([parsed.values.out], parsed.values.force, exists);
  if (!guard.ok) return { kind: 'error', errors: [guard.error] };
  return { kind: 'run', values: parsed.values };
}

export async function runProbe(values, log = (m) => console.log(m)) {
  const base = `http://127.0.0.1:${values.port}`;
  const { launchBrowser } = loadLauncher();

  const load = await readLoadAverage();
  log(`[probe] load average: ${load}`);
  const contractWindow = isContractWindow(load, values.maxLoad);
  if (!contractWindow) {
    log(
      `[probe] WARNING: load ${load} >= ${values.maxLoad} — not a contract number (M5-prereq benchmark contract)`,
    );
  }
  if (!contractWindow) {
    // Over-threshold: no browser launch; record the skip and exit 3 (caller maps to exit code).
    writeFileSync(
      values.out,
      JSON.stringify(
        {
          label: values.label,
          startedAt: Date.now(),
          finishedAt: Date.now(),
          loadAverage: load,
          maxLoad: values.maxLoad,
          isContractWindow: false,
          skipped: true,
          reason: `load ${load} >= max-load ${values.maxLoad}: not a contract number`,
        },
        null,
        2,
      ),
    );
    log(`[probe] wrote ${values.out} (skipped, not a contract number)`);
    return { exitCode: 3, skipped: true };
  }

  const browser = await launchBrowser({ pageLoadTimeoutMs: 120000 });
  const startedAt = Date.now();
  try {
    let page = null;
    let navError = null;
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      try {
        page = await browser.newPage(`${base}/?diagnostics=1#/performance-table`, {
          width: 1280,
          height: 800,
        });
        navError = null;
        break;
      } catch (error) {
        navError = error;
        log(`[probe] navigation attempt ${attempt} failed (${String(error).slice(0, 80)}), retrying`);
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
    }
    if (!page) throw navError ?? new Error('navigation failed');

    await waitFor(
      page,
      `document.body.innerText.includes('Table Performance Playground')`,
      60000,
      'performance page did not mount',
    );
    await waitFor(
      page,
      `Boolean(window.__NOP_M5_BENCH__ && window.__NOP_M5_BENCH__.runInteractionScript)`,
      30000,
      'm5 bench channel absent',
    );
    await waitFor(
      page,
      `window.__NOP_M5_BENCH__.wakeStats().armed && window.__NOP_M5_BENCH__.wakeStats().armedAtLayoutPhase`,
      20000,
      'wake wrapper not armed at layout phase',
    );
    await waitFor(
      page,
      `!document.body.innerText.includes('Scenario B: Nested loop card list')`,
      20000,
      'page is not in table-only mode',
    );

    // Let the initial mount settle before sampling.
    await new Promise((resolve) => setTimeout(resolve, 1500));

    const scriptRaw = await page.evaluate(
      `window.__NOP_M5_BENCH__.runInteractionScript().then((r) => JSON.stringify(r))`,
      240000,
    );

    writeFileSync(
      values.out,
      JSON.stringify(
        {
          label: values.label,
          startedAt,
          finishedAt: Date.now(),
          loadAverage: load,
          maxLoad: values.maxLoad,
          isContractWindow: true,
          script: JSON.parse(scriptRaw),
        },
        null,
        2,
      ),
    );
    log(`[probe] wrote ${values.out}`);
    const parsed = JSON.parse(scriptRaw);
    for (const bracket of parsed.brackets) {
      const cpk = bracket.label === 'filter-input' ? ` commitsPerKeystroke=${deriveCommitsPerKeystroke(bracket)}` : '';
      const cpc = bracket.label === 'pagination-next' ? ` commitsPerClick=${deriveCommitsPerClick(bracket)}` : '';
      log(
        `[probe] ${bracket.label}: steps=${bracket.steps} commits=${bracket.commitsDelta}${cpk}${cpc} totalCommitMs=${bracket.totalCommitMs.toFixed(1)} p95CommitMs=${bracket.p95CommitMs.toFixed(1)} wakeMedian=${bracket.wakeMedian} wakeMax=${bracket.wakeMax}`,
      );
    }
    if (parsed.scroll) {
      log(
        `[probe] scroll: frames=${parsed.scroll.frames} avgFps=${parsed.scroll.avgFps.toFixed(1)} p95FrameDeltaMs=${parsed.scroll.p95FrameDeltaMs.toFixed(1)} maxFrameDeltaMs=${parsed.scroll.maxFrameDeltaMs.toFixed(1)} scrolledPx=${parsed.scroll.scrolledPx}`,
      );
    }
    log(`[probe] wake caliber: ${JSON.stringify(parsed.wake)}`);
    return { exitCode: 0, skipped: false, load, contractWindow: true };
  } finally {
    await browser.close();
  }
}

export async function main(argv = process.argv) {
  const run = resolveProbeRun(argv.slice(2));
  if (run.kind === 'help') {
    console.log(run.text);
    return 0;
  }
  if (run.kind === 'error') {
    for (const e of run.errors) console.error(`[probe] ${e}`);
    console.error(`[probe] ${PREREQ_HINT}`);
    return 2;
  }
  try {
    const r = await runProbe(run.values);
    return r.exitCode;
  } catch (error) {
    console.error(`[probe] failed: ${String(error).slice(0, 400)}`);
    return 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exit(await main());
}

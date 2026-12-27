// FW-11 A/B interleave driver (plan 2026-12-27-fw11-bench-toolchain-plan).
// Productizes the 2026-12-27 manual A/B craft (docs/logs/2026/12-27.md):
// driver-side guarded source flip of DEFAULT_BACKEND
// (packages/flux-runtime/src/state-kernel/kernel.ts, signal <-> stage-a) plus
// a stage-A replica registration patch on the playground entry, applied and
// reverted per probe with byte-exact verify and git-clean restore.
//
// Interrupt safety: startup verifies both files are git-clean, SIGINT/exit
// hooks restore via `git checkout -- <file>` so a killed driver cannot leave a
// flipped working tree.
//
// Judgment caliber: the summary's noise-band judgment is DESCRIPTIVE ONLY and
// never constitutes a pass/达标 claim.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import { parseAbArgs, checkOverwriteProtection } from './lib/m5-bench-args.mjs';
import { readLoadAverage, isContractWindow } from './lib/load-window.mjs';
import {
  expandArms,
  flipDefaultBackendSource,
  restoreDefaultBackendSource,
  applyEntryPatch,
  revertEntryPatch,
  ENTRY_PATCH_MARKER,
  summarizeArms,
} from './lib/m5-bench-ab-core.mjs';
import { runProbe, PREREQ_HINT } from './m5-bench-probe.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, '../..');
const KERNEL_PATH = resolve(REPO_ROOT, 'packages/flux-runtime/src/state-kernel/kernel.ts');
const ENTRY_PATH = resolve(REPO_ROOT, 'apps/playground/src/main.tsx');

function fail(message) {
  console.error(`[ab] ${message}`);
  process.exit(2);
}

function gitStatusPorcelain(relPath) {
  return execFileSync('git', ['status', '--porcelain', '--', relPath], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  }).trim();
}

function gitRestore(relPath) {
  execFileSync('git', ['checkout', '--', relPath], { cwd: REPO_ROOT });
}

function assertClean(relPath, absPath, what) {
  if (gitStatusPorcelain(relPath) !== '') {
    fail(`${what} is dirty (${absPath}) — restore it to git HEAD before running the A/B driver`);
  }
}

let restoreArmed = false;
function restoreAll() {
  if (!restoreArmed) return;
  restoreArmed = false;
  try {
    gitRestore('packages/flux-runtime/src/state-kernel/kernel.ts');
    gitRestore('apps/playground/src/main.tsx');
    const k = gitStatusPorcelain('packages/flux-runtime/src/state-kernel/kernel.ts');
    const e = gitStatusPorcelain('apps/playground/src/main.tsx');
    console.log(`[ab] exit-restore: kernel=${k === '' ? 'clean' : `DIRTY ${k}`} entry=${e === '' ? 'clean' : `DIRTY ${e}`}`);
  } catch (error) {
    console.error(`[ab] exit-restore failed: ${String(error).slice(0, 200)}`);
  }
}

process.on('SIGINT', () => {
  console.log('\n[ab] SIGINT — restoring sources before exit');
  restoreAll();
  process.exit(130);
});
process.on('exit', (code) => {
  if (restoreArmed) {
    console.log(`[ab] exit hook — restoring flipped sources (exit code ${code})`);
    restoreAll();
  }
});

async function isDevServerReachable(port, timeoutMs = 5000) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(timeoutMs) });
    return res.ok;
  } catch {
    return false;
  }
}

function readKernelSource() {
  return readFileSync(KERNEL_PATH, 'utf8');
}

function isEntryPatched() {
  return readFileSync(ENTRY_PATH, 'utf8').includes(ENTRY_PATCH_MARKER);
}

function setArmState(arm) {
  const stageA = arm === 'stage-a';
  let kernel = readKernelSource();
  let entry = readFileSync(ENTRY_PATH, 'utf8');
  const flipped = kernel.includes("DEFAULT_BACKEND: KernelBackendId = 'stage-a';");
  const patched = entry.includes(ENTRY_PATCH_MARKER);

  if (stageA) {
    if (!flipped) kernel = flipDefaultBackendSource(kernel); // throws unless exactly the signal default line
    if (!patched) entry = applyEntryPatch(entry);
  } else {
    if (flipped) kernel = restoreDefaultBackendSource(kernel);
    if (patched) entry = revertEntryPatch(entry);
  }
  writeFileSync(KERNEL_PATH, kernel);
  writeFileSync(ENTRY_PATH, entry);

  // Byte-exact verify at the apply/revert points.
  const flippedNow = readKernelSource().includes("DEFAULT_BACKEND: KernelBackendId = 'stage-a';");
  if (flippedNow !== stageA) {
    throw new Error(`ab driver: byte-exact verify failed after ${stageA ? 'flip' : 'restore'} (kernel.ts)`);
  }
  const patchedNow = isEntryPatched();
  if (patchedNow !== stageA) {
    throw new Error(`ab driver: byte-exact verify failed after ${stageA ? 'apply' : 'revert'} (entry patch)`);
  }
}

async function waitForHmrReady(port, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(4000) });
      if (res.ok) return;
      lastError = new Error(`HTTP ${res.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`ab driver: dev server not ready for fresh probe after flip (last=${String(lastError)})`);
}

export async function main(argv = process.argv) {
  const parsed = parseAbArgs(argv.slice(2));
  if (parsed.help) {
    console.log(parsed.help);
    return 0;
  }
  if (!parsed.ok) {
    for (const e of parsed.errors) console.error(`[ab] ${e}`);
    console.error(`[ab] ${PREREQ_HINT}`);
    return 2;
  }
  const v = parsed.values;
  const guard = checkOverwriteProtection([v.summaryPath, ...v.probePaths], v.force, existsSync);
  if (!guard.ok) return fail(guard.error);

  // Git-clean pre-checks (double insurance with the exit hooks).
  assertClean('packages/flux-runtime/src/state-kernel/kernel.ts', KERNEL_PATH, 'kernel.ts');
  assertClean('apps/playground/src/main.tsx', ENTRY_PATH, 'playground entry');
  const launcherPath = resolve(REPO_ROOT, 'packages/flux-test-server/dist/launcher.js');
  if (!existsSync(launcherPath)) {
    return fail(`${PREREQ_HINT} (missing packages/flux-test-server/dist/launcher.js)`);
  }
  if (!(await isDevServerReachable(v.port))) {
    return fail(`${PREREQ_HINT} (dev server not reachable on 127.0.0.1:${v.port})`);
  }

  const sequence = expandArms(v.arms, v.probesPerArm);
  const perArmBrackets = {};
  const perArmProbes = {};
  for (const arm of v.arms) {
    perArmBrackets[arm] = [];
    perArmProbes[arm] = [];
  }

  try {
    restoreArmed = true;
    for (const step of sequence) {
      const outPath = `${v.out}-${step.arm}-${step.probeIndex}.json`;
      const load = await readLoadAverage();
      if (!isContractWindow(load, v.maxLoad)) {
        console.log(
          `[ab] ${step.arm} #${step.probeIndex}: load ${load} >= ${v.maxLoad} — probe will be recorded as not a contract number`,
        );
      }
      setArmState(step.arm);
      console.log(
        `[ab] ${step.arm} #${step.probeIndex}: DEFAULT_BACKEND=${step.arm} applied, waiting for dev server / HMR`,
      );
      await waitForHmrReady(v.port);
      if (v.minGapMs > 0) {
        await new Promise((r) => setTimeout(r, v.minGapMs));
      }
      const r = await runProbe(
        {
          out: outPath,
          port: v.port,
          label: `${v.label}-${step.arm}-${step.probeIndex}`,
          maxLoad: v.maxLoad,
          force: true,
        },
        (m) => console.log(m.replace('[probe]', `[ab/${step.arm}#${step.probeIndex}]`)),
      );
      setArmState('signal'); // restore both files between probes
      const kernelClean = gitStatusPorcelain('packages/flux-runtime/src/state-kernel/kernel.ts') === '';
      const entryClean = gitStatusPorcelain('apps/playground/src/main.tsx') === '';
      if (!kernelClean || !entryClean) {
        throw new Error(
          `ab driver: git-clean restore verify failed (kernel=${kernelClean ? 'clean' : 'DIRTY'} entry=${entryClean ? 'clean' : 'DIRTY'})`,
        );
      }
      console.log(`[ab] ${step.arm} #${step.probeIndex}: sources restored, git clean`);
      if (r.skipped) {
        perArmProbes[step.arm].push({ probeIndex: step.probeIndex, path: outPath, skipped: true });
        continue;
      }
      const file = JSON.parse(readFileSync(outPath, 'utf8'));
      perArmProbes[step.arm].push({ probeIndex: step.probeIndex, path: outPath, skipped: false, load: file.loadAverage });
      perArmBrackets[step.arm].push(file);
    }
  } finally {
    restoreAll();
    const kernelClean = gitStatusPorcelain('packages/flux-runtime/src/state-kernel/kernel.ts') === '';
    const entryClean = gitStatusPorcelain('apps/playground/src/main.tsx') === '';
    if (!kernelClean || !entryClean) {
      console.error('[ab] FATAL: working tree still dirty after restore — manual `git checkout --` required');
    }
  }

  // Summary shaping: per bracket p95CommitMs (12-27 manual craft caliber).
  const perArmMins = {};
  for (const arm of v.arms) {
    perArmMins[arm] = {};
    for (const file of perArmBrackets[arm]) {
      for (const b of file.script.brackets) {
        (perArmMins[arm][b.label] ??= []).push(b.p95CommitMs);
      }
    }
  }
  const brackets = summarizeArms(perArmMins, v.noiseBand);
  const scrollByArm = {};
  for (const arm of v.arms) {
    const fps = perArmBrackets[arm].map((f) => f.script.scroll?.avgFps).filter((x) => Number.isFinite(x));
    scrollByArm[arm] = fps.length ? { min: Math.min(...fps), median: fps.slice().sort((a, b) => a - b)[Math.floor(fps.length / 2)] } : null;
  }

  const summary = {
    label: v.label,
    arms: v.arms,
    probesPerArm: v.probesPerArm,
    minGapMs: v.minGapMs,
    noiseBand: v.noiseBand,
    maxLoad: v.maxLoad,
    port: v.port,
    judgmentDisclaimer: 'noise-band judgment is descriptive only — never a pass/达标 claim',
    probes: perArmProbes,
    brackets,
    scroll: scrollByArm,
    kernelRestoredClean: gitStatusPorcelain('packages/flux-runtime/src/state-kernel/kernel.ts') === '',
  };
  writeFileSync(v.summaryPath, JSON.stringify(summary, null, 2));
  console.log(`[ab] wrote ${v.summaryPath}`);

  // Terminal comparison table.
  console.log(`\n[ab] bracket comparison (p95CommitMs min/median, band ${v.noiseBand}%):`);
  console.log(
    `${'bracket'.padEnd(20)}${v.arms.map((a) => `${a} min/med`.padEnd(24)).join('')}judgment`,
  );
  for (const [name, entry] of Object.entries(brackets)) {
    const cols = v.arms
      .map((a) => {
        const p = entry.perArm[a];
        return `${p.min == null ? 'n/a' : p.min.toFixed(1)} / ${p.median == null ? 'n/a' : p.median.toFixed(1)}`.padEnd(24);
      })
      .join('');
    console.log(`${name.padEnd(20)}${cols}${entry.judgment ?? 'n/a'}`);
  }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exit(await main());
}

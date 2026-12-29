// FW-11 M5 bench batch driver (plan 2026-12-27-fw11-bench-toolchain-plan).
// Productized merge of _tmp/mmr-m5-bench-3runs.mjs (3-run batch with per-run
// load snapshots) and _tmp/wi11-m5-collect.mjs (quiet-window waiting), fixing
// the wi11 collector's hardcoded-output overwrite defect via --out-prefix +
// overwrite protection, and adding the per-run is-contract-window boolean.

import { fileURLToPath } from 'node:url';
import { resolve as resolvePath } from 'node:path';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { parseBatchArgs, checkOverwriteProtection } from './lib/m5-bench-args.mjs';
import { readLoadAverage, isContractWindow } from './lib/load-window.mjs';
import { runProbe, resolveProbeRun, PREREQ_HINT } from './m5-bench-probe.mjs';
import { deriveCommitsPerKeystroke, minCommitsPerKeystrokeAcrossRuns, COMMIT_PER_KEYSTROKE_THRESHOLD } from './lib/m5-bench-commits-per-keystroke.mjs';
import { deriveCommitsPerClick, minCommitsPerClickAcrossRuns, COMMIT_PER_CLICK_THRESHOLD } from './lib/m5-bench-commits-per-click.mjs';

function fail(message) {
  console.error(`[batch] ${message}`);
  process.exit(2);
}

async function isDevServerReachable(port, timeoutMs = 5000) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(timeoutMs) });
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForQuietWindow(quietLoad, log) {
  for (;;) {
    const load = await readLoadAverage();
    if (load >= 0 && load < quietLoad) return load;
    log(`[batch] load ${load} >= quiet-load ${quietLoad} — waiting 60s for a quiet window`);
    await new Promise((resolve) => setTimeout(resolve, 60000));
  }
}

export async function main(argv = process.argv) {
  const parsed = parseBatchArgs(argv.slice(2));
  if (parsed.help) {
    console.log(parsed.help);
    return 0;
  }
  if (!parsed.ok) {
    for (const e of parsed.errors) console.error(`[batch] ${e}`);
    console.error(`[batch] ${PREREQ_HINT}`);
    return 2;
  }
  const v = parsed.values;
  const guard = checkOverwriteProtection([...v.runPaths, v.summaryPath], v.force, existsSync);
  if (!guard.ok) return fail(guard.error);

  // Fail fast BEFORE any output file exists: no half-written outputs.
  if (!existsSync(new URL('./m5-bench-probe.mjs', import.meta.url))) {
    return fail('probe module missing'); // unreachable in practice; kept for shape
  }
  const probeCheck = resolveProbeRun(['node', 'm5-bench-probe.mjs', '--out', v.runPaths[0], '--port', String(v.port)]);
  if (probeCheck.kind === 'error') {
    for (const e of probeCheck.errors) console.error(`[batch] ${e}`);
    return fail('probe argument contract rejected the batch-derived run config');
  }
  const launcherPath = new URL('../../packages/flux-test-server/dist/launcher.js', import.meta.url);
  if (!existsSync(launcherPath)) {
    return fail(`${PREREQ_HINT} (missing packages/flux-test-server/dist/launcher.js)`);
  }
  if (!(await isDevServerReachable(v.port))) {
    return fail(`${PREREQ_HINT} (dev server not reachable on 127.0.0.1:${v.port})`);
  }

  const summaries = [];
  for (let run = 1; run <= v.runs; run += 1) {
    if (run > 1 && v.cooldownMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, v.cooldownMs));
    }
    let load;
    if (v.quietWait) {
      load = await waitForQuietWindow(v.quietLoad, (m) => console.log(m));
    } else {
      load = await readLoadAverage();
    }
    const contractWindow = isContractWindow(load, v.maxLoad);
    if (!v.quietWait && !contractWindow) {
      console.log(
        `[batch] run ${run}: load ${load} >= ${v.maxLoad} — skipping (not a contract number window)`,
      );
      summaries.push({
        run,
        skipped: true,
        load,
        isContractWindow: false,
        runPath: v.runPaths[run - 1],
      });
      writeFileSync(
        v.runPaths[run - 1],
        JSON.stringify(
          {
            label: `${v.label}-run${run}`,
            loadAverage: load,
            maxLoad: v.maxLoad,
            isContractWindow: false,
            skipped: true,
            reason: `load ${load} >= max-load ${v.maxLoad}: not a contract number`,
          },
          null,
          2,
        ),
      );
      continue;
    }
    console.log(`[batch] run ${run}: load ${load} — starting probe`);
    try {
      const r = await runProbe(
        {
          out: v.runPaths[run - 1],
          port: v.port,
          label: `${v.label}-run${run}`,
          maxLoad: v.maxLoad,
          force: true, // overwrite protection already settled at batch level
        },
        (m) => console.log(m.replace('[probe]', `[batch/run${run}]`)),
      );
      if (r.skipped) {
        summaries.push({
          run,
          skipped: true,
          load,
          isContractWindow: false,
          runPath: v.runPaths[run - 1],
        });
        continue;
      }
      const file = JSON.parse(readFileSync(v.runPaths[run - 1], 'utf8'));
      summaries.push({
        run,
        skipped: false,
        load: file.loadAverage,
        isContractWindow: file.isContractWindow === true,
        runPath: v.runPaths[run - 1],
        brackets: file.script.brackets.map((b) => ({
          label: b.label,
          commits: b.commitsDelta,
          // verdict derivation reads commitsDelta — carry it (FW-7/R.2 verdict
          // lines used to derive from `commits` only and silently produced 0).
          commitsDelta: b.commitsDelta,
          // R.3: the per-click/keystroke derivations also read `steps`; the
          // mapped copy used to drop it, so the min-of-3 verdict lines always
          // printed min=0/PASS regardless of the real numbers.
          steps: b.steps,
          commitsPerKeystroke: b.label === 'filter-input' ? deriveCommitsPerKeystroke(b) : undefined,
          commitsPerClick:
            b.label === 'pagination-next' || b.label === 'pagination-next-virtualized'
              ? deriveCommitsPerClick(b)
              : undefined,
          totalCommitMs: b.totalCommitMs,
          p95CommitMs: b.p95CommitMs,
          wakeMedian: b.wakeMedian,
        })),
        scroll: file.script.scroll
          ? {
              avgFps: file.script.scroll.avgFps,
              p95FrameDeltaMs: file.script.scroll.p95FrameDeltaMs,
              frames: file.script.scroll.frames,
            }
          : null,
        wake: file.script.wake,
      });
    } catch (error) {
      summaries.push({
        run,
        skipped: false,
        load,
        isContractWindow: contractWindow,
        error: String(error).slice(0, 200),
      });
    }
  }

  writeFileSync(
    v.summaryPath,
    JSON.stringify(
      {
        label: v.label,
        runs: v.runs,
        quietWait: v.quietWait,
        quietLoad: v.quietLoad,
        maxLoad: v.maxLoad,
        port: v.port,
        summaries,
      },
      null,
      2,
    ),
  );
  console.log(`[batch] wrote ${v.summaryPath}`);
  const filterMin = minCommitsPerKeystrokeAcrossRuns(summaries);
  if (filterMin != null) {
    const verdict = filterMin <= COMMIT_PER_KEYSTROKE_THRESHOLD ? 'PASS' : 'FAIL';
    console.log(
      `[batch] FW-7 filter-input commits/keystroke: min-of-${summaries.length} = ${filterMin} (threshold <=${COMMIT_PER_KEYSTROKE_THRESHOLD}: ${verdict})`,
    );
  }
  const pagerMin = minCommitsPerClickAcrossRuns(summaries);
  if (pagerMin != null) {
    const verdict = pagerMin <= COMMIT_PER_CLICK_THRESHOLD ? 'PASS' : 'FAIL';
    console.log(
      `[batch] R.2 pagination-next commits/click: min-of-${summaries.length} = ${pagerMin} (threshold <=${COMMIT_PER_CLICK_THRESHOLD}: ${verdict})`,
    );
  }
  // R.4 virtualized-paginated target surface (P8: p95 ms and commits/click are
  // separate calibers — reported as separate lines, never merged).
  const pagerVirtualizedBrackets = summaries.filter(
    (entry) => !entry.skipped && !entry.error && entry.brackets?.some((b) => b.label === 'pagination-next-virtualized'),
  );
  if (pagerVirtualizedBrackets.length > 0) {
    const cpcValues = pagerVirtualizedBrackets
      .map((entry) => entry.brackets.find((b) => b.label === 'pagination-next-virtualized')?.commitsPerClick)
      .filter((x) => x != null);
    const p95Values = pagerVirtualizedBrackets
      .map((entry) => entry.brackets.find((b) => b.label === 'pagination-next-virtualized')?.p95CommitMs)
      .filter((x) => x != null);
    if (cpcValues.length > 0) {
      const cpcMin = Math.min(...cpcValues);
      const cpcVerdict = cpcMin <= COMMIT_PER_CLICK_THRESHOLD ? 'PASS' : 'FAIL';
      console.log(
        `[batch] R.4 pagination-next-virtualized commits/click: min-of-${summaries.length} = ${cpcMin} (threshold <=${COMMIT_PER_CLICK_THRESHOLD}: ${cpcVerdict})`,
      );
    }
    if (p95Values.length > 0) {
      const p95Min = Math.min(...p95Values);
      const p95Target = 9;
      const p95Verdict = p95Min <= p95Target ? 'PASS' : 'FAIL';
      console.log(
        `[batch] R.4 pagination-next-virtualized p95 commit ms: min-of-${summaries.length} = ${p95Min.toFixed(1)} (target <=${p95Target}: ${p95Verdict})`,
      );
    }
  }
  for (const entry of summaries) {
    if (entry.skipped) {
      console.log(`[batch] run ${entry.run}: SKIPPED load=${entry.load} (not a contract number)`);
    } else if (entry.error) {
      console.log(`[batch] run ${entry.run}: ERROR load=${entry.load} ${entry.error}`);
    } else {
      const b = Object.fromEntries(entry.brackets.map((x) => [x.label, x]));
      const fmt = (x) => (x == null ? 'n/a' : Number(x).toFixed(1));
      console.log(
        `[batch] run ${entry.run} load=${entry.load} contract=${entry.isContractWindow} filter: commits=${b['filter-input'].commits} total=${fmt(b['filter-input'].totalCommitMs)} p95=${fmt(b['filter-input'].p95CommitMs)} | scope: commits=${b['scope-write'].commits} total=${fmt(b['scope-write'].totalCommitMs)} p95=${fmt(b['scope-write'].p95CommitMs)} | pager: commits=${b['pagination-next'].commits} total=${fmt(b['pagination-next'].totalCommitMs)} p95=${fmt(b['pagination-next'].p95CommitMs)} | pager-virtualized: commits=${b['pagination-next-virtualized']?.commits} total=${fmt(b['pagination-next-virtualized']?.totalCommitMs)} p95=${fmt(b['pagination-next-virtualized']?.p95CommitMs)} | scroll fps=${fmt(entry.scroll?.avgFps)} p95delta=${fmt(entry.scroll?.p95FrameDeltaMs)} | wakeMedian=${b['scope-write'].wakeMedian}`,
      );
    }
  }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolvePath(process.argv[1])) {
  process.exit(await main());
}

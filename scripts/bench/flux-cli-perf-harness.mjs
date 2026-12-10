#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  executeBenchmarkPlan,
  formatHelpText,
  parseHarnessArgs,
  resolveFinalExitCode,
} from './lib/harness-core.mjs';
import { mergeBaselineUpdate } from '../check-flux-cli-perf-baseline.mjs';
import {
  collectEnvMetaBase,
  runCypressEngine,
  runFluxEngine,
  runPlaywrightEngine,
  startSharedDevServers,
} from './lib/harness-runners.mjs';

function fmtMs(val) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'n/a';
  return `${(val / 1000).toFixed(2)}s (${Math.round(val)}ms)`;
}

function fmtSpeedup(val) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'n/a';
  return `${val.toFixed(2)}x`;
}

function printSummary(results, outDir) {
  console.log('\n=== flux-cli-perf-harness summary ===');
  console.log(`Output: ${outDir}`);
  console.log(
    `Load gate: exceeded=${results.loadExceeded} gated=${results.loadGated} override=${results.loadGateOverride} | infraFailures=${results.infraFailures}`,
  );
  for (const [name, data] of Object.entries(results.scenarios)) {
    const f = data.summary.flux;
    const p = data.summary.playwright;
    const sp = data.summary.speedup;
    console.log(`\nScenario: ${name}`);
    if (f) {
      console.log(
        `  flux       wall median=${fmtMs(f.wallMs.median)} p95=${fmtMs(f.wallMs.p95)} | dur median=${fmtMs(f.durationMs.median)} p95=${fmtMs(f.durationMs.p95)} | pass=${f.passedTotal} fail=${f.failedTotal}`,
      );
    }
    if (p) {
      console.log(
        `  playwright wall median=${fmtMs(p.wallMs.median)} p95=${fmtMs(p.wallMs.p95)} | dur median=${fmtMs(p.durationMs.median)} p95=${fmtMs(p.durationMs.p95)} | pass=${p.passedTotal} fail=${p.failedTotal}`,
      );
    }
    const c = data.summary.cypress;
    if (c) {
      console.log(
        `  cypress    wall median=${fmtMs(c.wallMs.median)} p95=${fmtMs(c.wallMs.p95)} | dur median=${fmtMs(c.durationMs.median)} p95=${fmtMs(c.durationMs.p95)} | pass=${c.passedTotal} fail=${c.failedTotal}`,
      );
    }
    if (sp) {
      console.log(
        `  speedup    wall median=${fmtSpeedup(sp.wallMedian)} p95=${fmtSpeedup(sp.wallP95)} | dur median=${fmtSpeedup(sp.durationMedian)} p95=${fmtSpeedup(sp.durationP95)}`,
      );
    }
    const spCy = data.summary.speedupCypress;
    if (spCy) {
      console.log(
        `  speedup-cy wall median=${fmtSpeedup(spCy.wallMedian)} p95=${fmtSpeedup(spCy.wallP95)} | dur median=${fmtSpeedup(spCy.durationMedian)} p95=${fmtSpeedup(spCy.durationP95)}`,
      );
    }
  }
}

async function main() {
  let options;
  try {
    options = parseHarnessArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[flux-cli-perf-harness] ${err instanceof Error ? err.message : String(err)}`);
    console.error('Run with --help for usage.');
    process.exit(2);
  }

  if (options.help) {
    console.log(formatHelpText());
    process.exit(0);
  }

  const manifest = JSON.parse(readFileSync(options.manifestPath, 'utf8'));
  mkdirSync(options.outDir, { recursive: true });

  const envMetaBase = collectEnvMetaBase({
    fluxRoot: options.fluxRoot,
    devServerRoot: options.devServerRoot,
    playwrightWorktree: options.playwrightWorktree,
    cypressHarness: options.cypressHarness,
    engines: options.engines,
  });

  console.log(
    `[flux-cli-perf-harness] engines=${options.engines.join(',')} scenarios=${options.scenariosRaw} rounds=${options.rounds} warmup=${options.warmup} port=${options.port}`,
  );
  console.log(`[flux-cli-perf-harness] fluxRoot=${options.fluxRoot}`);
  if (options.devServerRoot !== options.fluxRoot) {
    console.log(`[flux-cli-perf-harness] devServerRoot=${options.devServerRoot}`);
  }
  console.log(`[flux-cli-perf-harness] playwrightWorktree=${options.playwrightWorktree}`);
  if (options.engines.includes('cypress')) {
    console.log(`[flux-cli-perf-harness] cypressHarness=${options.cypressHarness}`);
  }

  let servers = null;
  let finalExitCode = 1;
  try {
    servers = await startSharedDevServers({
      fluxRoot: options.fluxRoot,
      devServerRoot: options.devServerRoot,
      playwrightWorktree: options.playwrightWorktree,
      port: options.port,
      xlangPort: options.xlangPort,
      needXlang: options.engines.includes('playwright'),
    });

    const outcome = await executeBenchmarkPlan(options, {
      manifest,
      envMetaBase,
      sampleLoad: () => ({
        loadAvg1m: os.loadavg()[0],
        cpuCount: os.cpus().length,
      }),
      runEngine: async ({ engine, scenario, specRelPath, phase, round }) => {
        const label = `${scenario.name.replace(/[^a-zA-Z0-9_-]/g, '_')}-${phase}-r${round}-${engine}`;
        console.log(`  -> [${scenario.name}] ${phase} r${round} ${engine} (${specRelPath})`);
        if (engine === 'flux') {
          return runFluxEngine({
            fluxRoot: options.fluxRoot,
            specRelPath,
            port: options.port,
            outDir: options.outDir,
            label,
          });
        }
        if (engine === 'cypress') {
          return runCypressEngine({
            cypressHarness: options.cypressHarness,
            specRelPath,
            port: options.port,
            outDir: options.outDir,
            label,
            browser: 'chrome',
          });
        }
        return runPlaywrightEngine({
          playwrightWorktree: options.playwrightWorktree,
          specRelPath,
          port: options.port,
          outDir: options.outDir,
          label,
          useChannelOverride: Boolean(envMetaBase.browsers?.playwright?.useChannelOverride),
        });
      },
    });

    writeFileSync(
      path.join(options.outDir, 'env.json'),
      `${JSON.stringify(outcome.env, null, 2)}\n`,
      'utf8',
    );
    writeFileSync(
      path.join(options.outDir, 'results.json'),
      `${JSON.stringify(outcome.results, null, 2)}\n`,
      'utf8',
    );

    if (options.writeBaseline) {
      try {
        const existing = JSON.parse(readFileSync(options.writeBaseline, 'utf8'));
        const merged = mergeBaselineUpdate(existing, outcome.results, {
          commit: outcome.env.newCommit,
          measuredAt: outcome.results.finishedAt,
          machine: outcome.env.machine,
          os: outcome.env.os,
          chrome: outcome.env.browsers?.flux?.version ?? null,
          concurrency: outcome.env.concurrency ?? {},
          loadGateOverride: outcome.env.loadGateOverride,
        });
        writeFileSync(options.writeBaseline, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
        console.log(
          `[flux-cli-perf-harness] perf ratchet baseline merged -> ${options.writeBaseline}`,
        );
      } catch (err) {
        console.error(
          `[flux-cli-perf-harness] baseline merge rejected: ${err instanceof Error ? err.message : String(err)}`,
        );
        finalExitCode = 4;
      }
    }

    printSummary(outcome.results, options.outDir);

    if (outcome.env.loadGated) {
      console.error(
        `[flux-cli-perf-harness] LOAD GATED: machine load exceeded ${options.loadThreshold}/core. Re-run when idle or pass --allow-loaded.`,
      );
    }
    finalExitCode = resolveFinalExitCode(finalExitCode === 4, outcome.exitCode);
  } finally {
    if (servers) {
      await servers.stopAll();
    }
  }
  process.exit(finalExitCode);
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
) {
  main().catch((err) => {
    console.error(
      `[flux-cli-perf-harness] fatal: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`,
    );
    process.exit(1);
  });
}

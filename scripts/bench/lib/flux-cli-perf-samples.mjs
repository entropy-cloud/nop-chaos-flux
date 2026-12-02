#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '../../..');
export const DEFAULT_MANIFEST_PATH = path.join(REPO_ROOT, 'scripts', 'baselines', 'flux-cli-perf-samples.json');
const DEFAULT_OLD_COMMIT = '72f5bb025';
const EXPECTED_B1_OLD_COUNT = 203;
export const DEFAULT_MIRROR_SCENARIOS = ['crud-demo', 'kanban-demo', 'input-suggest'];
const DEFAULT_CYPRESS_HARNESS_REL = '../nop-chaos-flux-cypress-harness';

const NEW_GLOB_DESC = 'tests/e2e/flux/*.flux-spec.ts';
const OLD_GLOB_DESC = 'tests/e2e/**/*.spec.ts';
const CYPRESS_GLOB_DESC = 'cypress/e2e/*.cy.js';

function computeGitBlobOid(content) {
  const body = Buffer.from(content, 'utf8');
  const header = Buffer.from(`blob ${body.length}\0`, 'utf8');
  return createHash('sha1').update(Buffer.concat([header, body])).digest('hex');
}

function collectCypressSamples(cypressHarnessDir) {
  const e2eDir = path.join(cypressHarnessDir, 'cypress', 'e2e');
  if (!existsSync(e2eDir)) {
    return { version: null, samples: [] };
  }
  const pkgPath = path.join(cypressHarnessDir, 'node_modules', 'cypress', 'package.json');
  const version = existsSync(pkgPath) ? JSON.parse(readFileSync(pkgPath, 'utf8')).version ?? null : null;
  const samples = readdirSync(e2eDir)
    .filter((f) => f.endsWith('.cy.js'))
    .sort((a, b) => a.localeCompare(b))
    .map((f) => ({
      path: `cypress/e2e/${f}`,
      oid: computeGitBlobOid(readFileSync(path.join(e2eDir, f), 'utf8')),
    }));
  return { version, samples };
}

function isNewSamplePath(relPath) {
  return /^tests\/e2e\/flux\/[^/]+\.flux-spec\.ts$/.test(relPath);
}

function isOldSamplePath(relPath) {
  return /^tests\/e2e\/.+\.spec\.ts$/.test(relPath);
}

function parseLsTreeOutput(stdout, predicate) {
  const entries = [];
  for (const rawLine of stdout.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const tabIdx = line.indexOf('\t');
    if (tabIdx < 0) continue;
    const metaPart = line.slice(0, tabIdx).trim();
    const relPath = line.slice(tabIdx + 1).trim();
    const tokens = metaPart.split(/\s+/);
    if (tokens.length < 3 || tokens[1] !== 'blob') continue;
    const oid = tokens[2];
    if (predicate(relPath)) {
      entries.push({ path: relPath, oid });
    }
  }
  entries.sort((a, b) => a.path.localeCompare(b.path));
  return entries;
}

function resolveGitCommit(repoRoot, rev) {
  return execFileSync('git', ['rev-parse', rev], { cwd: repoRoot, encoding: 'utf8' }).trim();
}

function collectSamplesFromGit(repoRoot, { newRev = 'HEAD', oldRev = DEFAULT_OLD_COMMIT } = {}) {
  const newCommit = resolveGitCommit(repoRoot, newRev);
  const oldCommit = resolveGitCommit(repoRoot, oldRev);

  const newTree = execFileSync('git', ['ls-tree', '-r', newCommit, 'tests/e2e/flux'], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  const oldTree = execFileSync('git', ['ls-tree', '-r', oldCommit, 'tests/e2e'], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });

  const newSamples = parseLsTreeOutput(newTree, isNewSamplePath);
  const oldSamples = parseLsTreeOutput(oldTree, isOldSamplePath);
  return { newCommit, oldCommit, newSamples, oldSamples };
}

function computeOldSubdirBreakdown(oldSamples) {
  let topLevel = 0;
  let componentLab = 0;
  let exploratory = 0;
  let other = 0;
  for (const entry of oldSamples) {
    if (/^tests\/e2e\/[^/]+\.spec\.ts$/.test(entry.path)) topLevel += 1;
    else if (entry.path.startsWith('tests/e2e/component-lab/')) componentLab += 1;
    else if (entry.path.startsWith('tests/e2e/exploratory/')) exploratory += 1;
    else other += 1;
  }
  return { topLevel, componentLab, exploratory, other };
}

function buildSampleManifest({
  newCommit,
  oldCommit,
  newSamples,
  oldSamples,
  cypress,
  generatedAt = new Date().toISOString(),
}) {
  const breakdown = computeOldSubdirBreakdown(oldSamples);
  const oldMatchesB1 = oldSamples.length === EXPECTED_B1_OLD_COUNT;
  const { version: cypressVersion, samples: cypressSamples } = cypress ?? { version: null, samples: [] };
  const notes = [
    `new engine samples frozen from committed HEAD ${newCommit.slice(0, 9)} (${NEW_GLOB_DESC}, count=${newSamples.length}); parallel-session WIP excluded.`,
    oldMatchesB1
      ? `old engine samples frozen from ${oldCommit.slice(0, 9)} (${OLD_GLOB_DESC}, count=${oldSamples.length}: ${breakdown.topLevel} top-level + ${breakdown.componentLab} component-lab + ${breakdown.exploratory} exploratory); matches B1 reported count (${EXPECTED_B1_OLD_COUNT}). Early tests/e2e/flux/*.flux-spec.ts files at ${oldCommit.slice(0, 9)} are excluded.`
      : `old engine samples frozen from ${oldCommit.slice(0, 9)} (${OLD_GLOB_DESC}, live count=${oldSamples.length} vs B1 reported ${EXPECTED_B1_OLD_COUNT}; breakdown: topLevel=${breakdown.topLevel}, componentLab=${breakdown.componentLab}, exploratory=${breakdown.exploratory}, other=${breakdown.other}).`,
    cypressSamples.length > 0
      ? `cypress samples frozen from the off-repo harness (${CYPRESS_GLOB_DESC}, count=${cypressSamples.length}, cypress ${cypressVersion ?? 'unknown'}); oids are git-blob sha1 over file content (files live outside the main repo, H1).`
      : 'cypress slot is intentionally reserved empty for H1 (Cypress minimal harness) to populate.',
  ];

  const scenarioMap = {};
  for (const name of DEFAULT_MIRROR_SCENARIOS) {
    const cySample = cypressSamples.find((e) => e.path === `cypress/e2e/${name}.cy.js`);
    scenarioMap[name] = {
      flux: `tests/e2e/flux/${name}.flux-spec.ts`,
      playwright: `tests/e2e/${name}.spec.ts`,
      cypress: cySample ? cySample.path : null,
    };
  }

  return {
    schemaVersion: 1,
    meta: {
      newCommit,
      oldCommit,
      generatedAt,
      counts: {
        new: newSamples.length,
        old: oldSamples.length,
        cypress: cypressSamples.length,
      },
      oldSubdirBreakdown: breakdown,
      globs: {
        new: NEW_GLOB_DESC,
        old: OLD_GLOB_DESC,
        cypress: cypressSamples.length > 0 ? CYPRESS_GLOB_DESC : null,
      },
      ...(cypressSamples.length > 0 ? { cypressVersion } : {}),
      notes,
    },
    defaultMirrorScenarios: [...DEFAULT_MIRROR_SCENARIOS],
    scenarioMap,
    samples: {
      new: newSamples,
      old: oldSamples,
      cypress: cypressSamples,
    },
  };
}

function diffEntryLists(engine, expectedList, actualList) {
  const drifts = [];
  const expectedMap = new Map((expectedList ?? []).map((e) => [e.path, e.oid]));
  const actualMap = new Map((actualList ?? []).map((e) => [e.path, e.oid]));

  for (const [entryPath, expectedOid] of expectedMap) {
    if (!actualMap.has(entryPath)) {
      drifts.push(`${engine}: missing in git tree -> ${entryPath} (expected oid ${expectedOid})`);
    } else if (actualMap.get(entryPath) !== expectedOid) {
      drifts.push(
        `${engine}: oid mismatch -> ${entryPath} (manifest=${expectedOid}, git=${actualMap.get(entryPath)})`,
      );
    }
  }
  for (const [entryPath, actualOid] of actualMap) {
    if (!expectedMap.has(entryPath)) {
      drifts.push(`${engine}: extra in git tree -> ${entryPath} (oid ${actualOid})`);
    }
  }
  return drifts;
}

export function verifyManifestAgainstLive(manifest, live) {
  const drifts = [];
  if (!manifest || typeof manifest !== 'object') {
    return { ok: false, drifts: ['manifest is not a valid JSON object'] };
  }
  if (!manifest.meta || !manifest.samples || !manifest.scenarioMap) {
    return { ok: false, drifts: ['manifest missing required top-level keys (meta, samples, scenarioMap)'] };
  }
  if (manifest.meta.newCommit !== live.newCommit) {
    drifts.push(`meta.newCommit mismatch: manifest=${manifest.meta.newCommit} git=${live.newCommit}`);
  }
  if (manifest.meta.oldCommit !== live.oldCommit) {
    drifts.push(`meta.oldCommit mismatch: manifest=${manifest.meta.oldCommit} git=${live.oldCommit}`);
  }
  if (manifest.meta.counts?.new !== (manifest.samples.new?.length ?? -1)) {
    drifts.push(`meta.counts.new (${manifest.meta.counts?.new}) != samples.new.length (${manifest.samples.new?.length})`);
  }
  if (manifest.meta.counts?.old !== (manifest.samples.old?.length ?? -1)) {
    drifts.push(`meta.counts.old (${manifest.meta.counts?.old}) != samples.old.length (${manifest.samples.old?.length})`);
  }
  drifts.push(...diffEntryLists('new', manifest.samples.new, live.newSamples));
  drifts.push(...diffEntryLists('old', manifest.samples.old, live.oldSamples));

  const cypressLive = live.cypressSamples ?? [];
  const cypressWanted = manifest.samples.cypress ?? [];
  if (cypressWanted.length > 0 || cypressLive.length > 0) {
    if (manifest.meta.counts?.cypress !== cypressWanted.length) {
      drifts.push(`meta.counts.cypress (${manifest.meta.counts?.cypress}) != samples.cypress.length (${cypressWanted.length})`);
    }
    drifts.push(...diffEntryLists('cypress', cypressWanted, cypressLive));
    if (manifest.meta.cypressVersion && live.cypressVersion && manifest.meta.cypressVersion !== live.cypressVersion) {
      drifts.push(
        `meta.cypressVersion mismatch: manifest=${manifest.meta.cypressVersion} harness=${live.cypressVersion}`,
      );
    }
  }

  const newSet = new Set((manifest.samples.new ?? []).map((e) => e.path));
  const oldSet = new Set((manifest.samples.old ?? []).map((e) => e.path));
  const cySet = new Set((manifest.samples.cypress ?? []).map((e) => e.path));
  for (const [scenarioName, mapping] of Object.entries(manifest.scenarioMap)) {
    if (mapping?.flux && !newSet.has(mapping.flux)) {
      drifts.push(`scenarioMap.${scenarioName}.flux not found in samples.new: ${mapping.flux}`);
    }
    if (mapping?.playwright && !oldSet.has(mapping.playwright)) {
      drifts.push(`scenarioMap.${scenarioName}.playwright not found in samples.old: ${mapping.playwright}`);
    }
    if (mapping?.cypress && !cySet.has(mapping.cypress)) {
      drifts.push(`scenarioMap.${scenarioName}.cypress not found in samples.cypress: ${mapping.cypress}`);
    }
  }

  return { ok: drifts.length === 0, drifts };
}

export function verifyManifestFile(manifestPath = DEFAULT_MANIFEST_PATH, repoRoot = REPO_ROOT) {
  const raw = readFileSync(manifestPath, 'utf8');
  const manifest = JSON.parse(raw);
  const newRev = manifest?.meta?.newCommit;
  const oldRev = manifest?.meta?.oldCommit;
  if (!newRev || !oldRev) {
    return { ok: false, drifts: ['manifest.meta missing newCommit or oldCommit'] };
  }
  const live = collectSamplesFromGit(repoRoot, { newRev, oldRev });
  const harnessDir = path.resolve(repoRoot, manifest?.meta?.cypressHarnessRel ?? DEFAULT_CYPRESS_HARNESS_REL);
  const cypress = existsSync(harnessDir)
    ? collectCypressSamples(harnessDir)
    : { version: null, samples: [] };
  return verifyManifestAgainstLive(manifest, {
    ...live,
    cypressSamples: cypress.samples,
    cypressVersion: cypress.version,
  });
}

function parseCliArgs(argv) {
  const opts = {
    verify: false,
    manifestPath: DEFAULT_MANIFEST_PATH,
    repoRoot: REPO_ROOT,
    newRev: 'HEAD',
    oldRev: DEFAULT_OLD_COMMIT,
    cypressHarness: DEFAULT_CYPRESS_HARNESS_REL,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--verify') opts.verify = true;
    else if (arg === '--manifest') opts.manifestPath = path.resolve(argv[++i]);
    else if (arg === '--repo') opts.repoRoot = path.resolve(argv[++i]);
    else if (arg === '--new-commit') opts.newRev = argv[++i];
    else if (arg === '--old-commit') opts.oldRev = argv[++i];
    else if (arg === '--cypress-harness') opts.cypressHarness = argv[++i];
    else if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: node scripts/bench/lib/flux-cli-perf-samples.mjs [--verify] [--manifest <path>] [--repo <path>] [--new-commit <rev>] [--old-commit <rev>]',
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  return opts;
}

function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.verify) {
    const result = verifyManifestFile(opts.manifestPath, opts.repoRoot);
    if (!result.ok) {
      console.error(`[flux-cli-perf-samples] DRIFT DETECTED (${result.drifts.length} issue(s)):`);
      for (const drift of result.drifts) {
        console.error(`  - ${drift}`);
      }
      process.exit(1);
    }
    const manifest = JSON.parse(readFileSync(opts.manifestPath, 'utf8'));
    console.log(
      `[flux-cli-perf-samples] VERIFIED OK: new=${manifest.meta.counts.new}@${manifest.meta.newCommit.slice(0, 9)}, old=${manifest.meta.counts.old}@${manifest.meta.oldCommit.slice(0, 9)}, cypress=${manifest.meta.counts.cypress}${manifest.meta.cypressVersion ? `@${manifest.meta.cypressVersion}` : ''}`,
    );
    return;
  }

  const collected = collectSamplesFromGit(opts.repoRoot, { newRev: opts.newRev, oldRev: opts.oldRev });
  const harnessDir = path.resolve(opts.repoRoot, opts.cypressHarness);
  const cypress = existsSync(harnessDir)
    ? collectCypressSamples(harnessDir)
    : { version: null, samples: [] };
  const manifest = buildSampleManifest({ ...collected, cypress });
  manifest.meta.cypressHarnessRel = opts.cypressHarness;
  mkdirSync(path.dirname(opts.manifestPath), { recursive: true });
  writeFileSync(opts.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(
    `[flux-cli-perf-samples] wrote ${opts.manifestPath}: new=${manifest.meta.counts.new}@${manifest.meta.newCommit.slice(0, 9)}, old=${manifest.meta.counts.old}@${manifest.meta.oldCommit.slice(0, 9)}, cypress=${manifest.meta.counts.cypress}@${manifest.meta.cypressVersion ?? 'n/a'}`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main();
}

#!/usr/bin/env node
// TR8 Cypress-side orchestrator (S1–S13). Official cypress 16.4.0, junit
// reporter per scenario/run. Failing specs exit nonzero — tolerated.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, existsSync, cpSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ROOT = process.env.WT8_RERUN_ROOT ?? path.join(REPO, '_tmp', 'flux-wt8-rerun', 'harness');
export const SITE = path.join(ROOT, 'site');
export const CYP_DIR = path.join(ROOT, 'cypress');
export const PORT = Number(process.env.TR8_PORT || 46921);
export const BASE = `http://127.0.0.1:${PORT}`;

// Stage protocol-owned inputs into the rerun root (self-contained cold start).
const PROTOCOL = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(ROOT, { recursive: true });
cpSync(path.join(PROTOCOL, 'site'), SITE, { recursive: true, force: true });
mkdirSync(CYP_DIR, { recursive: true });
cpSync(path.join(PROTOCOL, 'cypress', 'cypress.config.mjs'), path.join(CYP_DIR, 'cypress.config.mjs'), { force: true });
cpSync(path.join(PROTOCOL, 'cypress', 'cypress'), path.join(CYP_DIR, 'cypress'), { recursive: true, force: true });

const sid = (n) => `s${String(n).padStart(2, '0')}`;
const spec = (n, name) => `cypress/e2e/${sid(n)}-${name}.cy.js`;

export async function withStaticServer(fn) {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', SITE], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 800));
  try {
    return await fn();
  } finally {
    server.kill();
  }
}

function runCypress(args) {
  const t0 = Date.now();
  const res = spawnSync('npx', ['cypress', 'run', ...args], { cwd: CYP_DIR, encoding: 'utf8' });
  return { wallMs: Date.now() - t0, exitCode: res.status, stdoutTail: (res.stdout || '').slice(-1200), stderrTail: (res.stderr || '').slice(-500) };
}

export async function runScenario(n, name, runs = 1) {
  const outDir = path.join(CYP_DIR, 'out', sid(n));
  mkdirSync(outDir, { recursive: true });
  const runsOut = [];
  for (let i = 0; i < runs; i++) {
    const mochaFile = `out/${sid(n)}/junit-run${i + 1}.xml`;
    rmSync(path.join(CYP_DIR, 'out', 'junit.xml'), { force: true });
    // per-scenario artifact folders: Cypress wipes videos/screenshots dirs at run start
    const cfg = `baseUrl=${BASE},videosFolder=out/${sid(n)}/videos,screenshotsFolder=out/${sid(n)}/screenshots`;
    const r = runCypress(['--spec', spec(n, name), '--config', cfg]);
    const written = existsSync(path.join(CYP_DIR, 'out', 'junit.xml'));
    if (written) {
      rmSync(path.join(CYP_DIR, mochaFile), { force: true });
      const { copyFileSync } = await import('node:fs');
      copyFileSync(path.join(CYP_DIR, 'out', 'junit.xml'), path.join(CYP_DIR, mochaFile));
    }
    // Cypress wipes its videos/screenshots folders at each run start; move the
    // fresh artifacts into the per-scenario dir immediately after the run.
    const { mkdirSync: mk, readdirSync: rd, copyFileSync: cp } = await import('node:fs');
    const vidDst = path.join(CYP_DIR, 'out', sid(n), 'videos');
    const shotDst = path.join(CYP_DIR, 'out', sid(n), 'screenshots');
    mk(vidDst, { recursive: true });
    mk(shotDst, { recursive: true });
    const vidSrc = path.join(CYP_DIR, 'cypress', 'videos');
    if (existsSync(vidSrc)) {
      for (const f of rd(vidSrc)) {
        if (f.endsWith('.mp4') && !f.endsWith('-compressed.mp4')) {
          rmSync(path.join(vidDst, f), { force: true });
          cp(path.join(vidSrc, f), path.join(vidDst, f));
        }
      }
    }
    const shotSrc = path.join(CYP_DIR, 'cypress', 'screenshots');
    const moveShots = (d) => {
      if (!existsSync(d)) return;
      for (const e of rd(d, { withFileTypes: true })) {
        if (e.isDirectory()) moveShots(path.join(d, e.name));
        else if (e.name.endsWith('.png')) {
          const dst = path.join(shotDst, `${sid(n)}-${e.name}`);
          rmSync(dst, { force: true });
          cp(path.join(d, e.name), dst);
        }
      }
    };
    moveShots(shotSrc);
    runsOut.push({ i, ...r, junitRel: mochaFile, junitWritten: existsSync(path.join(CYP_DIR, mochaFile)) });
  }
  return { scenario: sid(n), runs: runsOut };
}

if (process.argv[1] && process.argv[1].endsWith('cypress-main.mjs')) {
  await withStaticServer(async () => {
    const defs = [
      [1, 'assert-fail'], [2, 'throw'], [3, 'timeout'], [4, 'semantic'],
      [5, 'screenshot'], [6, 'console'], [7, 'network'], [8, 'video'],
      [9, 'junit'], [10, 'annotations'], [11, 'flake', 5], [12, 'trend', 5], [13, 'timing'],
    ];
    const summaries = [];
    for (const [n, name, runs] of defs) summaries.push(await runScenario(n, name, runs ?? 1));
    for (const s of summaries) {
      console.log(JSON.stringify({
        scenario: s.scenario,
        walls: s.runs.map((r) => r.wallMs),
        exitCodes: s.runs.map((r) => r.exitCode),
        junitWritten: s.runs.map((r) => r.junitWritten),
        stdoutTails: s.runs.map((r) => r.stdoutTail.slice(-250)),
      }));
    }
    console.log('CYPRESS-DONE');
  });
}

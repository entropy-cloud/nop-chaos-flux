#!/usr/bin/env node
// TR8 flux-side driver: runs S1–S13 via flux-test-server dist cli against the
// shared static page. All paths absolute so cwd can never skew resolution.
// Failing specs exit nonzero — tolerated (scenarios are intentionally failing).
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, existsSync, readdirSync, cpSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ROOT = process.env.WT8_RERUN_ROOT ?? path.join(REPO, '_tmp', 'flux-wt8-rerun', 'harness');
export const SITE = path.join(ROOT, 'site');
export const FLUX_OUT = path.join(ROOT, 'out', 'flux');
export const FLUX_CLI = path.join(REPO, 'packages', 'flux-test-server', 'dist', 'cli.js');
export const PORT = 46921;
export const BASE = `http://127.0.0.1:${PORT}`;

const specsDir = path.join(ROOT, 'flux', 'specs');
const sid = (n) => `s${String(n).padStart(2, '0')}`;

// Stage protocol-owned inputs (specs + shared site fixture) into the rerun root:
// the flux cli resolves code-frame/annotation reads ROOT-relative, and the
// static server serves ROOT/site. Protocol dir stays the authoritative source.
const PROTOCOL = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(ROOT, 'flux'), { recursive: true });
mkdirSync(ROOT, { recursive: true });
cpSync(path.join(PROTOCOL, 'flux', 'specs'), specsDir, { recursive: true, force: true });
cpSync(path.join(PROTOCOL, 'site'), path.join(ROOT, 'site'), { recursive: true, force: true });
const spec = (n, name) => path.join(specsDir, `${sid(n)}-${name}.flux-spec.ts`);

export async function withStaticServer(fn) {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', SITE], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 800));
  try {
    return await fn();
  } finally {
    server.kill();
  }
}

export async function runScenario(n, name, extraArgs, runs = 1, keepRuns = false) {
  const cwd = path.join(FLUX_OUT, sid(n));
  mkdirSync(cwd, { recursive: true });
  const runsDir = path.join(cwd, 'runs');
  if (!keepRuns) rmSync(runsDir, { recursive: true, force: true });
  const runsOut = [];
  for (let i = 0; i < runs; i++) {
    const t0 = Date.now();
    const res = spawnSync('node', [
      FLUX_CLI, '--spec', spec(n, name), '--base-url', BASE,
      '--runs-dir', runsDir,
      ...extraArgs.map((a) => (a.startsWith('./') ? path.join(cwd, a.slice(2)) : a)),
    ], { cwd, encoding: 'utf8' });
    const { writeFileSync } = await import('node:fs');
    writeFileSync(path.join(cwd, keepRuns ? 'stdout-analytics.log' : `stdout-run${i + 1}.log`), res.stdout || '');
    runsOut.push({
      i, wallMs: Date.now() - t0, exitCode: res.status,
      stdoutTail: (res.stdout || '').slice(-1500), stderrTail: (res.stderr || '').slice(-1500),
    });
  }
  const entries = existsSync(runsDir) ? readdirSync(runsDir).filter((e) => e !== 'runs-index.json').sort() : [];
  return { scenario: sid(n), cwd, runsDir, runs: runsOut, runDirs: entries };
}

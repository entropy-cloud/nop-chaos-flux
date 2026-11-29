#!/usr/bin/env node
// TR8 S13 timing measurement (per-side anchored, plan Decision):
// - flux anchor: report page load event -> root-cause evidence DOM node present
//   ([data-testid="error-detail"]), N=5 median + variance.
// - cypress anchor: junit XML produced (wall ms recorded by cypress driver) +
//   XML parse time N=5. Cross-side timing comparison declared not equivalent.
import { createRequire } from 'node:module';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const ROOT = process.env.WT8_RERUN_ROOT ?? path.join(REPO, '_tmp', 'flux-wt8-rerun', 'harness');
const require = createRequire(path.join(ROOT, 'package.json'));
const { chromium } = require('playwright-core');
const BROWSERS = process.env.PLAYWRIGHT_BROWSERS_PATH ?? path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
const N = 5;

function median(xs) { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; }
function variance(xs) { const mu = xs.reduce((a, b) => a + b, 0) / xs.length; return xs.reduce((a, b) => a + (b - mu) ** 2, 0) / xs.length; }

const reportPath = path.join(ROOT, 'out', 'flux', 's13', 'flux-report', 'index.html');

async function measureFlux() {
  const exe = readdirSync(BROWSERS).find((d) => d.startsWith('chromium-'));
  const candidates = [
    path.join(BROWSERS, exe, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
    path.join(BROWSERS, exe, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
  ];
  const bin = candidates.find((c) => existsSync(c));
  const browser = await chromium.launch({ executablePath: bin, headless: true });
  const runs = [];
  for (let i = 0; i < N; i++) {
    const page = await browser.newPage();
    await page.addInitScript(`
      window.__tr8LoadAt = null;
      window.addEventListener('load', () => { window.__tr8LoadAt = performance.now(); });
    `);
    const t0 = Date.now();
    await page.goto('file://' + reportPath, { waitUntil: 'load' });
    // root-cause evidence lives in the per-spec detail drawer: one click on the
    // failed spec row, then the [data-testid="error-detail"] node appears.
    await page.locator('[data-testid="spec-row"]').first().click();
    const data = await page.evaluate(() => new Promise((resolve) => {
      const poll = () => {
        const el = document.querySelector('[data-testid="error-detail"]');
        if (el && window.__tr8LoadAt != null) {
          resolve({
            loadAt: window.__tr8LoadAt,
            evidenceAt: performance.now(),
            deltaLoadToEvidenceMs: performance.now() - window.__tr8LoadAt,
            navToLoadMs: window.__tr8LoadAt,
            evidenceTextHead: (el.textContent || '').slice(0, 120),
            semanticEvidenceNode: !!document.querySelector('[data-testid="semantic-evidence"]'),
          });
        } else requestAnimationFrame(poll);
      };
      poll();
    }));
    runs.push({ wallNavMs: Date.now() - t0, ...data });
    await page.close();
  }
  await browser.close();
  const deltas = runs.map((r) => r.deltaLoadToEvidenceMs);
  return { n: N, runs, medianDeltaMs: median(deltas), varianceDeltaMs: variance(deltas), allEvidenceNodesFound: runs.every((r) => r.evidenceTextHead.length > 0),
  semanticEvidenceNodeSeenAny: runs.some((r) => r.semanticEvidenceNode), };
}

function measureCypressJunitParse() {
  const p = path.join(ROOT, 'cypress', 'out', 's13', 'junit-run1.xml');
  if (!existsSync(p)) return { exists: false };
  const xml = readFileSync(p, 'utf8');
  const runs = [];
  for (let i = 0; i < N; i++) {
    const t0 = performance.now();
    const ok = xml.startsWith('<?xml') && xml.includes('<testsuite') && xml.includes('<testcase');
    const failures = (xml.match(/<failure/g) || []).length;
    runs.push({ parseMs: performance.now() - t0, ok, failures });
  }
  const parseTimes = runs.map((r) => r.parseMs);
  return { exists: true, bytes: xml.length, n: N, runs, medianParseMs: median(parseTimes), varianceParseMs: variance(parseTimes) };
}

const fluxTiming = await measureFlux();
const cypressJunit = measureCypressJunitParse();
// cypress junit production wall ms from driver log
const driverLog = path.join(ROOT, 'logs', 'cypress-run.jsonl');
let junitWallMs = null;
if (existsSync(driverLog)) {
  for (const line of readFileSync(driverLog, 'utf8').split('\n')) {
    try { const j = JSON.parse(line); if (j.scenario === 's13') junitWallMs = j.walls?.[0] ?? null; } catch {}
  }
}
const out = {
  measuredAt: new Date().toISOString(),
  anchors: {
    flux: 'report page load event -> [data-testid="error-detail"] present (per plan Decision; report-open -> root-cause readable)',
    cypress: 'junit XML production (CI-face anchor) + parse time; interactive App-runner location time declared not programmatically equivalent',
  },
  crossSideComparable: false,
  flux: fluxTiming,
  cypress: { junitProductionWallMs: junitWallMs, junitParse: cypressJunit },
};
const p = path.join(ROOT, 'out', 'timing-metrics.json');
writeFileSync(p, JSON.stringify(out, null, 2));
console.log('wrote', p);
console.log(JSON.stringify({ fluxMedianDeltaMs: fluxTiming.medianDeltaMs, fluxVariance: fluxTiming.varianceDeltaMs, cypressJunitWallMs: junitWallMs, cypressMedianParseMs: cypressJunit.medianParseMs }));

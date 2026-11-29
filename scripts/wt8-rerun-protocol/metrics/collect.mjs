#!/usr/bin/env node
// TR8 metrics collector: programmatic sizes/existence/parseability per scenario,
// both sides. Output: out/flux-metrics.json and out/cypress-metrics.json.
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const require = createRequire(path.join(REPO, 'package.json'));
const { computeFlakeStats, computeTrend } = require(path.join(REPO, 'packages', 'flux-test-server', 'dist', 'flake-stats.js'));
const { loadRecentRunRecords } = require(path.join(REPO, 'packages', 'flux-test-server', 'dist', 'run-history.js'));

const ROOT = process.env.WT8_RERUN_ROOT ?? path.join(REPO, '_tmp', 'flux-wt8-rerun', 'harness');
const CYP_DIR = path.join(ROOT, 'cypress');
const FLUX_OUT = path.join(ROOT, 'out', 'flux');
const sid = (n) => `s${String(n).padStart(2, '0')}`;
const SCENARIOS = {
  s01: 'assert-fail', s02: 'throw', s03: 'timeout', s04: 'semantic',
  s05: 'screenshot', s06: 'console', s07: 'network', s08: 'video',
  s09: 'junit', s10: 'annotations', s11: 'flake', s12: 'trend', s13: 'timing',
};
const latestRunDir = (cwd) => {
  const runsDir = path.join(cwd, 'runs');
  if (!existsSync(runsDir)) return null;
  const entries = readdirSync(runsDir).filter((e) => e !== 'runs-index.json').sort();
  return entries.length ? path.join(runsDir, entries[entries.length - 1]) : null;
};
const bytes = (p) => (existsSync(p) ? statSync(p).size : null);
const hasWebmMagic = (p) => {
  if (!existsSync(p)) return false;
  const b = readFileSync(p).subarray(0, 4);
  return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
};
const hasMp4Magic = (p) => {
  if (!existsSync(p)) return false;
  const b = readFileSync(p).subarray(4, 8).toString('ascii');
  return b === 'ftyp';
};
const junitParse = (p) => {
  if (!existsSync(p)) return { exists: false };
  const text = readFileSync(p, 'utf8');
  const testcases = (text.match(/<testcase[ >]/g) || []).length;
  const failures = (text.match(/<failure/g) || []).length;
  const parseable = text.startsWith('<?xml') && text.includes('<testsuite') && testcases > 0;
  const firstFailureMsg = (text.match(/<failure[^>]*>([\s\S]{0,200})/) || [])[1] || null;
  return { exists: true, bytes: statSync(p).size, parseable, testcases, failures, firstFailureMsg: firstFailureMsg ? firstFailureMsg.slice(0, 160) : null };
};

// ---------- flux ----------
function collectFlux() {
  const out = {};
  for (const [s, name] of Object.entries(SCENARIOS)) {
    const cwd = path.join(FLUX_OUT, s);
    const runDir = latestRunDir(cwd);
    if (!runDir) { out[s] = { scenario: s, name, error: 'no run dir' }; continue; }
    const m = { scenario: s, name, runDir: path.relative(ROOT, runDir) };
    const rp = path.join(runDir, 'results.json');
    m.resultsJson = { exists: existsSync(rp), bytes: bytes(rp) };
    if (m.resultsJson.exists) {
      const r = JSON.parse(readFileSync(rp, 'utf8'));
      const spec0 = r.results?.[0] ?? {};
      m.resultsJson.parseable = true;
      m.specStatus = spec0.status;
      m.tests = (spec0.tests || []).map((t) => ({ title: t.title, status: t.status }));
      m.assertions = spec0.assertions || null;
      m.errorHeadline = spec0.error?.message?.split('\n')[0]?.slice(0, 180) ?? null;
      m.replayEvidence = spec0.diagnostics?.replay ? { steps: spec0.diagnostics.replay.steps, divergences: spec0.diagnostics.replay.divergences?.length ?? 0 } : null;
      m.semanticEvidence = !!(spec0.tests || []).some((t) => (t.assertions || []).some((a) => a.semantic));
      m.flakeStats = r.flakeStats ?? spec0.flakeStats ?? null;
      m.trend = r.trend ?? spec0.trend ?? null;
    }
    // artifacts in run dir
    const files = existsSync(runDir) ? readdirSync(runDir) : [];
    const base = `${s}-${name}`;
    const art = {};
    const shot = files.find((f) => f === `${base}.failed.png`);
    art.screenshot = shot ? { exists: true, name: shot, bytes: statSync(path.join(runDir, shot)).size } : { exists: false };
    const consoleF = files.find((f) => f === `${base}.console.json`);
    if (consoleF) {
      const c = JSON.parse(readFileSync(path.join(runDir, consoleF), 'utf8'));
      art.console = { exists: true, name: consoleF, bytes: statSync(path.join(runDir, consoleF)).size, entries: c.entries?.length ?? 0, truncated: !!c.truncated };
    } else art.console = { exists: false };
    const networkF = files.find((f) => f === `${base}.network.json`);
    if (networkF) {
      const n = JSON.parse(readFileSync(path.join(runDir, networkF), 'utf8'));
      art.network = { exists: true, name: networkF, bytes: statSync(path.join(runDir, networkF)).size, entries: n.entries?.length ?? 0, sample: n.entries?.[0] ?? null };
    } else art.network = { exists: false };
    const videoF = files.find((f) => f === `${base}.video.json`);
    if (videoF) {
      const v = JSON.parse(readFileSync(path.join(runDir, videoF), 'utf8'));
      art.video = { exists: true, name: videoF, bytes: statSync(path.join(runDir, videoF)).size, mode: v.mode, frameCount: v.frameCount, truncated: !!v.truncated };
    } else art.video = { exists: false };
    m.artifacts = art;
    // reporter outputs
    const v2 = path.join(cwd, 'v2.json');
    m.v2Json = existsSync(v2)
      ? (() => { const d = JSON.parse(readFileSync(v2, 'utf8')); return { exists: true, bytes: statSync(v2).size, parseable: d.version === 2, tests: d.results?.[0]?.tests?.length ?? 0, commands: (d.results?.[0]?.tests || []).reduce((a, t) => a + (t.commands?.length ?? 0), 0) }; })()
      : { exists: false };
    m.junit = s === 's09' || s === 's13' ? junitParse(path.join(cwd, 'junit.xml')) : undefined;
    if (s === 's10') {
      const so = path.join(cwd, 'stdout-run1.log');
      const text = existsSync(so) ? readFileSync(so, 'utf8') : '';
      m.githubAnnotations = { stdoutDirectives: (text.match(/^::error /gm) || []).length, sample: (text.match(/^::error .*/m) || [])[0]?.slice(0, 200) ?? null };
    }
    const analytics = m.flakeStats || m.trend;
    if (s === 's11' || s === 's12') {
      // analytics invocation stdout (--flake-stats --flake-summary) + structured recompute via dist module
      const so = path.join(cwd, 'stdout-analytics.log');
      const text = existsSync(so) ? readFileSync(so, 'utf8') : '';
      m.analyticsStdout = { exists: existsSync(so), hasFlakeSummary: text.includes('flake summary'), head: text.split('\n').filter((l) => l.includes('flake') || l.includes('classification')).slice(0, 6) };
      try {
        const { records, totalRuns } = loadRecentRunRecords(path.join(cwd, 'runs'), 20);
        const stats = computeFlakeStats(records, 20);
        const trend = computeTrend(records, 20);
        m.flakeStatsComputed = { runsAnalyzed: records.length, totalRuns, stats: stats.map((x) => ({ spec: x.spec, classification: x.classification, flakeRate: x.flakeRate, failed: x.failed, runs: x.runs, transitions: x.transitions })), trend: { window: trend.window, runsAnalyzed: trend.runsAnalyzed, direction: trend.direction, deltaRatio: trend.deltaRatio, avgDurationMs: trend.avgDurationMs, seriesPoints: trend.series?.length ?? 0 } };
      } catch (e) {
        m.flakeStatsComputed = { error: String(e).slice(0, 200) };
      }
    }
    if (s === 's11') m.flakeVerdict = m.flakeStatsComputed?.stats?.length >= 0 && m.analyticsStdout?.hasFlakeSummary ? 'present' : 'absent';
    if (s === 's12') m.trendVerdict = m.flakeStatsComputed?.trend?.seriesPoints > 0 ? 'present' : 'absent';
    if (s === 's13') {
      const rep = path.join(cwd, 'flux-report', 'index.html');
      if (existsSync(rep)) {
        const html = readFileSync(rep, 'utf8');
        m.report = {
          exists: true, bytes: statSync(rep).size,
          embeddedData: html.includes('__FLUX_REPORT__'),
          // detail drawer opens on click; static markup carries the spec rows.
          // error-detail node presence-after-click is proven by timing-metrics.json.
          specRowNode: html.includes('data-testid="spec-row"'),
          errorDetailNodeStaticMarkup: html.includes('data-testid="error-detail"'),
          zipBytes: bytes(path.join(cwd, 'flux-report.zip')),
        };
      } else m.report = { exists: false };
    }
    // run history (flake/trend raw count)
    m.runsInHistory = existsSync(path.join(cwd, 'runs')) ? readdirSync(path.join(cwd, 'runs')).filter((e) => e !== 'runs-index.json').length : 0;
    out[s] = m;
  }
  return out;
}

// ---------- cypress ----------
function collectCypress() {
  const out = {};
  for (const [s, name] of Object.entries(SCENARIOS)) {
    const m = { scenario: s, name };
    const junit = junitParse(path.join(CYP_DIR, 'out', s, 'junit-run1.xml'));
    m.junit = junit;
    m.junitRuns = [];
    for (let i = 1; i <= 5; i++) {
      const p = path.join(CYP_DIR, 'out', s, `junit-run${i}.xml`);
      if (existsSync(p)) {
        const t = readFileSync(p, 'utf8');
        const time = (t.match(/<testsuite[^>]*time="([\d.]+)"/) || [])[1];
        m.junitRuns.push({ run: i, exists: true, bytes: statSync(p).size, failures: (t.match(/<failure/g) || []).length, suiteTimeSec: time ? Number(time) : null });
      }
    }
    const shotDir = path.join(CYP_DIR, 'out', s, 'screenshots');
    const shots = [];
    if (existsSync(shotDir)) {
      const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.png') ? [path.join(d, e.name)] : []));
      for (const p of walk(shotDir)) shots.push({ file: path.relative(CYP_DIR, p), bytes: statSync(p).size });
    }
    m.screenshots = shots;
    const videosDir = path.join(CYP_DIR, 'out', s, 'videos');
    const videos = [];
    if (existsSync(videosDir)) {
      for (const f of readdirSync(videosDir)) {
        if (f.endsWith('.mp4') && !f.endsWith('-compressed.mp4')) videos.push({ file: f, bytes: statSync(path.join(videosDir, f)).size, decodable: hasMp4Magic(path.join(videosDir, f)) });
      }
    }
    m.videos = videos;
    m.consoleArtifact = { exists: false, declared: 'Cypress local run does not persist browser console as an artifact (declared gap)' };
    m.annotationsArtifact = s === 's10' ? { exists: false, declared: 'github annotations not produced by local Cypress junit reporter (Cloud/CI-dependent; declared gap)' } : undefined;
    if (s === 's11') m.flakeVerdict = 'local flake detection is Cypress Cloud-only; local equivalent = 5 junit runs all-failed recorded (declared gap)';
    if (s === 's12') m.trendVerdict = m.junitRuns.length >= 2 ? `trend from ${m.junitRuns.length} junit run durations` : 'absent';
    if (s === 's07') m.networkEvidence = { junitPass: junit.parseable && junit.failures === 0, persistedNetworkArtifact: false, declared: 'cy.intercept evidence persists only in command log/video, not a standalone artifact' };
    if (s === 's13') m.timingAnchor = { junitProductionWallMs: null, note: 'filled from driver run record (out/cypress-run.jsonl)' };
    out[s] = m;
  }
  return out;
}

const which = process.argv[2] || 'both';
if (which === 'flux' || which === 'both') {
  const data = collectFlux();
  const p = path.join(ROOT, 'out', 'flux-metrics.json');
  import('node:fs').then((fs) => fs.writeFileSync(p, JSON.stringify(data, null, 2)));
  console.log('wrote', p);
}
if (which === 'cypress' || which === 'both') {
  const data = collectCypress();
  const p = path.join(ROOT, 'out', 'cypress-metrics.json');
  import('node:fs').then((fs) => fs.writeFileSync(p, JSON.stringify(data, null, 2)));
  console.log('wrote', p);
}

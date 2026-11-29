#!/usr/bin/env node
// TR8 programmatic gate adjudication. Frozen threshold from the plan draft:
// size/timing not worse than reference by more than 2x (1.5x rejected as too
// tight — stylistic differences trigger it; 3x rejected as too loose).
// Timing cross-side comparison is excluded per the plan's per-side anchor
// Decision (flux report-open anchor vs Cypress junit/CI anchor).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.WT8_RERUN_ROOT ?? path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..'), '_tmp', 'flux-wt8-rerun', 'harness');
const THRESHOLD = 2;
const flux = JSON.parse(readFileSync(path.join(ROOT, 'out', 'flux-metrics.json'), 'utf8'));
const cyp = JSON.parse(readFileSync(path.join(ROOT, 'out', 'cypress-metrics.json'), 'utf8'));
const timing = existsSync(path.join(ROOT, 'out', 'timing-metrics.json'))
  ? JSON.parse(readFileSync(path.join(ROOT, 'out', 'timing-metrics.json'), 'utf8'))
  : null;

const sids = ['s01', 's02', 's03', 's04', 's05', 's06', 's07', 's08', 's09', 's10', 's11', 's12', 's13'];

// Per-side declared artifact-completeness anchors
const fluxCompleteness = {};
for (const s of sids) {
  const m = flux[s];
  const checks = {
    resultsParsed: m.resultsJson?.parseable === true,
    screenshot: m.artifacts?.screenshot?.exists === true && (m.artifacts?.screenshot?.bytes ?? 0) > 0,
  };
  if (s === 's04') checks.semanticAssertionFailed = m.assertions?.failed >= 1;
  if (s === 's06') checks.console = m.artifacts?.console?.exists === true && m.artifacts?.console?.entries >= 3;
  if (s === 's07') checks.network = m.artifacts?.network?.exists === true && m.artifacts?.network?.entries >= 1;
  if (s === 's08') checks.video = m.artifacts?.video?.exists === true && m.artifacts?.video?.frameCount >= 1;
  if (s === 's09') checks.junit = m.junit?.parseable === true;
  if (s === 's10') checks.annotations = (m.githubAnnotations?.stdoutDirectives ?? 0) >= 1;
  if (s === 's11') checks.flakeStats = m.flakeVerdict === 'present';
  if (s === 's12') checks.trend = m.trendVerdict === 'present';
  if (s === 's13') checks.report = m.report?.exists === true && m.report?.embeddedData === true && m.report?.specRowNode === true
    && (timing?.flux?.allEvidenceNodesFound === true);
  fluxCompleteness[s] = { pass: Object.values(checks).every(Boolean), checks };
}
const cypCompleteness = {};
for (const s of sids) {
  const m = cyp[s];
  const checks = { junit: m.junit?.parseable === true };
  if (s === 's05') checks.screenshot = m.screenshots.length >= 1 && m.screenshots[0].bytes > 0;
  if (s === 's08') checks.video = m.videos.length >= 1 && m.videos[0].decodable === true;
  if (s === 's07') checks.networkCapture = m.networkEvidence?.junitPass === true;
  if (s === 's11') checks.historyRuns = m.junitRuns.length >= 5;
  if (s === 's12') checks.trendRuns = m.junitRuns.length >= 2;
  cypCompleteness[s] = { pass: Object.values(checks).every(Boolean), checks };
}

const fluxAll = sids.every((s) => fluxCompleteness[s].pass);
const cypAll = sids.every((s) => cypCompleteness[s].pass);

// Size comparability (declared): junit (s09) and failure screenshot (s05).
// Video excluded — form-factor tradeoff (Cypress mp4 vs flux keyframe json).
// Report size non-comparable (Cypress has no static html report; App runner).
const sizePairs = {};
const pair = (label, a, b) => {
  if (a == null || b == null) { sizePairs[label] = { fluxBytes: a, cypressBytes: b, comparable: false, reason: 'missing artifact' }; return; }
  const ratio = a / b;
  sizePairs[label] = { fluxBytes: a, cypressBytes: b, ratio: Number(ratio.toFixed(3)), comparable: true, within2x: ratio <= THRESHOLD };
};
pair('s09-junit', flux.s09?.junit?.bytes, cyp.s09?.junit?.bytes);
pair('s05-screenshot', flux.s05?.artifacts?.screenshot?.bytes, cyp.s05?.screenshots?.[0]?.bytes);
sizePairs['s08-video'] = { fluxBytes: flux.s08?.artifacts?.video?.bytes ?? null, cypressBytes: cyp.s08?.videos?.[0]?.bytes ?? null, comparable: false, reason: 'form-factor tradeoff: flux keyframe video.json vs Cypress mp4 (declared in TR7 matrix / plan Deferred)' };
sizePairs['s13-report'] = { fluxBytes: flux.s13?.report?.bytes ?? null, cypressBytes: null, comparable: false, reason: 'no static html report on Cypress side (App runner form factor; declared)' };
const sizeOk = Object.values(sizePairs).filter((p) => p.comparable).every((p) => p.within2x);

const ciOk = flux.s09?.junit?.parseable === true && flux.s10?.githubAnnotations?.stdoutDirectives >= 1 && cyp.s09?.junit?.parseable === true;

const verdict = {
  thresholdFrozen: '2x (plan draft; rationale recorded in plan line 63)',
  artifactCompleteness: { flux: fluxAll, cypress: cypAll, perScenario: { flux: fluxCompleteness, cypress: cypCompleteness } },
  sizeWithin2x: { pass: sizeOk, pairs: sizePairs },
  ciArtifactsParseable: ciOk,
  timingAnchors: timing ? { fluxMedianDeltaMs: timing.flux?.medianDeltaMs, cypressJunitProductionWallMs: timing.cypress?.junitProductionWallMs, cypressMedianParseMs: timing.cypress?.junitParse?.medianParseMs, crossSideComparable: false } : null,
};
verdict.gate = fluxAll && cypAll && sizeOk && ciOk ? 'PASS' : 'FAIL';
const p = path.join(ROOT, 'out', 'gate-verdict.json');
writeFileSync(p, JSON.stringify(verdict, null, 2));
console.log('wrote', p);
console.log(JSON.stringify({ gate: verdict.gate, fluxAll, cypAll, sizeOk, ciOk }, null, 1));

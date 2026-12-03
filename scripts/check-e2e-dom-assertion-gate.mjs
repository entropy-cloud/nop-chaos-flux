import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

// E4 DOM 断言门禁（plan docs/plans/2026-11-24-e4-playwright-exit-console-v2-plan.md Phase 2；
// E5 T4 Phase 3 终态裁定 2026-11-28，用户裁决 B）：
// tests/e2e/flux/*.flux-spec.ts 中白名单类目 DOM 断言/通道 site 只减不增。
// 白名单类目（迁移 handbook §4 终态）：visual 截图、axe、真输入、跨 tab、
// ft.evaluate（永久白名单通道——Waves 1–13 逐 site 实测裁定：探针面/计时/计算样式/
// 焦点走查/第三方内部无内核语义等价物，保留为永久通道而非待清零债务）。
// 超基线即红；减少允许（只减走向）。

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const rootDir = path.join(__dirname, '..');

export const CATEGORIES = {
  visual: /\bft\.screenshot\b/g,
  axe: /\bft\.axe\b/g,
  realInput: /\bft\.(?:mouse|keyboard|touchscreen|setInputFiles|clock|setTimezone|addInitScript|grantPermissions|waitForDownload)\b/g,
  crossTab: /\b(?:newPage|secondPage|page2\s*=|openSecondTab)\b/g,
  evaluate: /\bft\.evaluate\b/g,
};

export function countCategory(source, regex) {
  const matches = source.match(new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`));
  return matches ? matches.length : 0;
}

export function collectCounts(specsDir) {
  const perFile = [];
  const totals = Object.fromEntries(Object.keys(CATEGORIES).map((key) => [key, 0]));
  for (const entry of readdirSync(specsDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.flux-spec.ts')) continue;
    const source = readFileSync(path.join(specsDir, entry.name), 'utf8');
    const counts = Object.fromEntries(
      Object.entries(CATEGORIES).map(([key, regex]) => [key, countCategory(source, regex)]),
    );
    for (const [key, count] of Object.entries(counts)) totals[key] += count;
    perFile.push({ file: entry.name, counts });
  }
  return { totals, perFile };
}

function parseArgs(argv) {
  const get = (flag) => {
    const index = argv.indexOf(flag);
    return index === -1 ? undefined : argv[index + 1];
  };
  return {
    specsDir: get('--specs-dir') ?? path.join(rootDir, 'tests', 'e2e', 'flux'),
    baseline: get('--baseline') ?? path.join(rootDir, 'scripts', 'baselines', 'e2e-dom-assertion-baseline.json'),
  };
}

export function evaluateGate(counts, baselineCounts) {
  const failures = [];
  for (const [key, count] of Object.entries(counts)) {
    const registered = baselineCounts[key];
    if (typeof registered !== 'number') {
      failures.push(`${key}: no baseline entry registered`);
      continue;
    }
    if (count > registered) {
      failures.push(`${key}: ${count} > baseline ${registered} (+${count - registered}) — DOM 白名单断言只减不增`);
    }
  }
  return failures;
}

function main() {
  const { specsDir, baseline: baselinePath } = parseArgs(process.argv);
  const baselineJson = JSON.parse(readFileSync(baselinePath, 'utf8'));
  const { totals } = collectCounts(specsDir);
  const failures = evaluateGate(totals, baselineJson.categories ?? baselineJson);
  if (failures.length > 0) {
    console.error('[check-e2e-dom-assertion-gate] FAIL');
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }
  console.log(`[check-e2e-dom-assertion-gate] ok ${JSON.stringify(totals)}`);
}

// Path comparison, not string concatenation: on Windows `process.argv[1]` is a
// `C:\...` path and the naive `file://${...}` compare never matches, which made
// the whole gate a silent no-op outside CI.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

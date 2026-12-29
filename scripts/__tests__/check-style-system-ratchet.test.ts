import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import { collectStyleMetrics, evaluateStyleRatchet, formatSummary } from '../check-style-system-ratchet.mjs';

const execFileAsync = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(here, '..', '..');
const scriptPath = resolve(rootDir, 'scripts', 'check-style-system-ratchet.mjs');
const repoBaselinePath = resolve(rootDir, 'scripts', 'baselines', 'style-system-ratchet-baseline.json');
const residualBaselinePath = resolve(rootDir, 'scripts', 'baselines', 'style-system-residual-baseline.json');
const wi17AuditPath = resolve(rootDir, 'docs', 'audits', 'style-system-refactor', 'wi17-residual-baseline.md');
const METRIC_KEYS = [
  'unlayeredCssRules',
  'unlayeredCssFiles',
  'importantDeclarations',
  'arbitraryUtilityTokens',
  'literalColorTokens',
  'duplicateGlobalTokenNames',
  'duplicateGlobalTokenExtraDefinitions',
];
const DIRECT_METRIC_KEYS = [
  'unlayeredCssRules',
  'unlayeredCssFiles',
  'importantDeclarations',
  'arbitraryUtilityTokens',
  'literalColorTokens',
];

interface GateResult {
  code: number;
  stdout: string;
  stderr: string;
}

interface Fixture {
  root: string;
  baseline: string;
}

const fixtureDirs: string[] = [];
let variantCounter = 0;

async function createFixture(files: Record<string, string>): Promise<Fixture> {
  const root = await mkdtemp(join(tmpdir(), 'style-system-ratchet-'));
  fixtureDirs.push(root);
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(root, rel);
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, content, 'utf8');
  }
  return { root, baseline: join(root, 'baseline.json') };
}

async function runCli(args: string[]): Promise<GateResult> {
  try {
    const result = await execFileAsync(process.execPath, [scriptPath, ...args], { cwd: rootDir, env: process.env });
    return { code: 0, stdout: result.stdout, stderr: result.stderr };
  } catch (error) {
    const failure = error as { code?: number; stdout?: string; stderr?: string };
    return { code: failure.code ?? 1, stdout: failure.stdout ?? '', stderr: failure.stderr ?? '' };
  }
}

async function updateFixtureBaseline(fixture: Fixture, extraArgs: string[] = []): Promise<GateResult> {
  return runCli(['--update-baselines', '--root', fixture.root, '--baseline', fixture.baseline, ...extraArgs]);
}

async function readBaseline(fixture: Fixture): Promise<Record<string, any>> {
  return JSON.parse(await readFile(fixture.baseline, 'utf8')) as Record<string, any>;
}

async function writeVariant(fixture: Fixture, baseline: unknown): Promise<string> {
  variantCounter += 1;
  const variantPath = join(fixture.root, `variant-${variantCounter}.json`);
  await writeFile(variantPath, `${JSON.stringify(baseline, null, 2)}\n`, 'utf8');
  return variantPath;
}

async function runCheck(fixture: Fixture, baselinePath: string, extraArgs: string[] = []): Promise<GateResult> {
  return runCli(['--root', fixture.root, '--baseline', baselinePath, ...extraArgs]);
}

afterAll(async () => {
  for (const dir of fixtureDirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

describe('check-style-system-ratchet CSS scanning', () => {
  it('counts only unlayered top-level style rules through @layer and @media', async () => {
    const fixture = await createFixture({
      'packages/demo/src/layered.css': '@layer components { .a { color: red; } }\n@layer a, b;',
      'packages/demo/src/unlayered.css':
        '.a { color: red; }\n@media (min-width: 1px) { .b { color: blue; } }\n@layer spanking { .c { color: green; } }',
    });
    const result = collectStyleMetrics({ root: fixture.root });
    expect(result.metrics.unlayeredCssRules).toBe(2);
    expect(result.metrics.unlayeredCssFiles).toBe(1);
  });

  it('ignores opaque at-rule interiors and counts only the outermost native nesting rule', async () => {
    const fixture = await createFixture({
      'packages/demo/src/opaque.css': [
        '@keyframes spin { from { opacity: 0; } to { opacity: 1; } }',
        '@font-face { font-family: x; src: url(x.woff2); }',
        '@property --x { syntax: "<color>"; inherits: false; initial-value: red; }',
        '@page { margin: 1cm; }',
        '@counter-style thumbs { system: cyclic; symbols: "a"; }',
        '.outer { color: red; & .inner { color: blue; } }',
      ].join('\n'),
    });
    const result = collectStyleMetrics({ root: fixture.root });
    expect(result.metrics.unlayeredCssRules).toBe(1);
  });

  it('removes CSS comments and string literals before !important and literal-color counting', async () => {
    const fixture = await createFixture({
      'packages/demo/src/styles.css': [
        '/* .commented { color: #000 !important; } !important rgb(1 2 3) */',
        '.a {',
        '  color: #fff !important;',
        '  content: "!important #000 rgb(1 2 3)";',
        '  background: rgb(1 2 3 / .5);',
        '}',
      ].join('\n'),
    });
    const result = collectStyleMetrics({ root: fixture.root });
    expect(result.metrics.unlayeredCssRules).toBe(1);
    expect(result.metrics.importantDeclarations).toBe(1);
    expect(result.metrics.literalColorTokens).toBe(2);
  });

  it('only treats subject :root compounds and @theme blocks as global token sources', async () => {
    const fixture = await createFixture({
      'packages/demo/src/a.css': [
        ':root { --shared: red; --local: green; color: var(--shared); }',
        ":root[data-theme='classic'][data-mode='dark'] { --themed: red; }",
        ":root:not([data-mode='light']) .scope { --scoped: red; }",
        '@property --property-only { syntax: "<color>"; inherits: false; initial-value: red; }',
      ].join('\n'),
      'packages/demo/src/b.css': [
        '@theme inline { --shared: blue; --theme-only: blue; }',
        '.scope { --local: green; }',
        ":root:not([data-mode='light']) .scope { --scoped: red; }",
      ].join('\n'),
      'packages/flux-test-server/src/theme/tokens.css': ':root { --shared: red; --viewer-only: blue; }',
    });
    const result = collectStyleMetrics({ root: fixture.root });
    expect(result.duplicateGlobalTokens).toEqual({
      '--shared': ['packages/demo/src/a.css', 'packages/demo/src/b.css'],
    });
    expect(result.metrics.duplicateGlobalTokenNames).toBe(1);
    expect(result.metrics.duplicateGlobalTokenExtraDefinitions).toBe(1);
    // flux-test-server CSS still counts for the other CSS metrics.
    expect(result.metrics.unlayeredCssFiles).toBe(3);
  });
});

describe('check-style-system-ratchet source scanning', () => {
  it('counts arbitrary utility tokens with bracket-aware whitespace and colon segmentation', async () => {
    const fixture = await createFixture({
      'packages/demo/src/classes.ts': [
        'export const classes = [',
        "  'text-[13px]',",
        "  'bg-[#fff]',",
        "  'data-[state=open]:text-red',",
        "  'has-[>img:first-child]:pt-0',",
        "  'bg-[url(data:image/svg+xml;charset=utf-8,%3Csvg%3E)]',",
        "  '[&_svg]:size-4',",
        "  '[&_[data-slot=form-actions]]:sticky',",
        "  '[mask-type:luminance]',",
        "  'hover:[mask-type:luminance]',",
        '].join(" ");',
      ].join('\n'),
    });
    const result = collectStyleMetrics({ root: fixture.root });
    expect(result.metrics.arbitraryUtilityTokens).toBe(9);
    expect(result.metrics.literalColorTokens).toBe(1);
  });

  it('does not count property access, non-structural attribute selectors, or CSS strings as arbitrary utilities', async () => {
    const fixture = await createFixture({
      'packages/demo/src/negatives.ts': [
        'const classes = `properties[name] foo[bar] [data-slot="x"] [aria-orientation=\'vertical\'] normal-class`;',
        'export default classes;',
      ].join('\n'),
      'packages/demo/src/styles.css': '.a { content: "text-[13px] bg-[#fff]"; }',
    });
    const result = collectStyleMetrics({ root: fixture.root });
    expect(result.metrics.arbitraryUtilityTokens).toBe(0);
    expect(result.metrics.literalColorTokens).toBe(0);
  });

  it('uses the TypeScript parser so regex literals, JSX text and apostrophes cannot poison later strings', async () => {
    const fixture = await createFixture({
      'packages/demo/src/component.tsx': [
        'const doubleQuoteRegex = /"/g;',
        "const singleQuoteRegex = /'/;",
        'const classRegex = /[",\\n]/;',
        "const literal = 'text-[13px]';",
        'export function Demo() {',
        '  return <div className="p-[2px]">Don\'t</div>;',
        '}',
        'export const after = "bg-[#fff]";',
        'export { literal, doubleQuoteRegex, singleQuoteRegex, classRegex };',
      ].join('\n'),
    });
    const result = collectStyleMetrics({ root: fixture.root });
    expect(result.metrics.arbitraryUtilityTokens).toBe(3);
    expect(result.metrics.literalColorTokens).toBe(1);
  });

  it('applies the var() literal-color policy to CSS Color 4 functions and var fallbacks', async () => {
    const fixture = await createFixture({
      'packages/demo/src/colors.ts': [
        "const a = 'hsl(var(--x))';",
        "const b = 'rgb(1 2 3 / .5)';",
        "const c = 'oklch(0.7 0.1 200)';",
        "const d = 'var(--x, rgb(1 2 3))';",
        "const e = 'var(--x, #fff)';",
        "const f = 'color-mix(in hsl, hsl(var(--primary)) 24%, transparent)';",
        'export { a, b, c, d, e, f };',
      ].join('\n'),
      'packages/demo/src/colors.css': [
        '.a { color: oklch(0.7 0.1 200); background: var(--x, #fff); outline-color: hsl(var(--x)); }',
      ].join('\n'),
    });
    const result = collectStyleMetrics({ root: fixture.root });
    expect(result.metrics.literalColorTokens).toBe(6);
  });

  it('scans JSON keys/values, JSX className, and .mjs, but skips .test.ts/__tests__/test-support substring paths', async () => {
    const fixture = await createFixture({
      'packages/demo/src/classes.json': '{"className":"text-[13px] bg-[#fff]","nested":{"value":"p-[2px]"}}',
      'packages/demo/src/component.tsx': 'export const C = () => <div className="p-[4px]" />;',
      'packages/demo/src/mod.mjs': "export const cls = 'm-[2px]';",
      'packages/demo/src/ignored.test.ts': "export const ignored = 'text-[999px]';",
      'packages/demo/src/__tests__/ignored.ts': "export const ignored = 'text-[999px]';",
      'packages/demo/src/test-support/ignored.ts': "export const ignored = 'text-[999px]';",
      'packages/demo/src/ignored.test-support.ts': "export const ignored = 'text-[999px]';",
      'packages/demo/src/foo-test-support.tsx': 'export const C = () => <div className="p-[999px]" />;',
      'packages/demo/src/test-support.ts': "export const ignored = 'text-[999px]';",
    });
    const result = collectStyleMetrics({ root: fixture.root });
    expect(result.metrics.arbitraryUtilityTokens).toBe(5);
    expect(result.metrics.literalColorTokens).toBe(1);
    expect(result.byFile.some((row: { file: string }) => row.file.includes('ignored'))).toBe(false);
    expect(result.byFile.some((row: { file: string }) => row.file.includes('test-support'))).toBe(false);
  });
});

describe('check-style-system-ratchet baseline and ratchet CLI', () => {
  async function readyFixture(): Promise<{ fixture: Fixture; baseline: Record<string, any> }> {
    const fixture = await createFixture({
      'packages/demo/src/styles.css': [
        '.unlayered { color: #fff !important; }',
        '@layer base { .layered { margin: 0; } }',
        ':root { --shared: red; }',
      ].join('\n'),
      'apps/demo/src/app.css': ':root { --shared: blue; }',
      'packages/demo/src/classes.ts': "export const cls = 'text-[13px] bg-[#fff]';",
    });
    const updated = await updateFixtureBaseline(fixture);
    expect(updated.code).toBe(0);
    const baseline = await readBaseline(fixture);
    return { fixture, baseline };
  }

  it('--update-baselines writes a complete baseline and the default check then passes', async () => {
    const { fixture, baseline } = await readyFixture();
    expect(baseline.schemaVersion).toBe(1);
    expect(typeof baseline._header.description).toBe('string');
    expect(baseline._header.lastUpdated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Array.isArray(baseline._header.reRegistrationNotes)).toBe(true);
    expect(baseline._header.reRegistrationNotes).toEqual([]);
    expect(baseline.measuredAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(Number.isNaN(Date.parse(baseline.measuredAt))).toBe(false);
    expect(baseline.sourceCommit).toBeNull();
    expect(Object.keys(baseline.metrics).sort()).toEqual([...METRIC_KEYS].sort());
    for (const key of METRIC_KEYS) expect(typeof baseline.metrics[key]).toBe('number');
    expect(baseline.duplicateGlobalTokens).toEqual({
      '--shared': ['apps/demo/src/app.css', 'packages/demo/src/styles.css'],
    });

    const check = await runCheck(fixture, fixture.baseline);
    expect(check.code).toBe(0);
    expect(check.stdout).toContain('ok');
    expect(check.stdout).toContain('unlayeredCssRules=');
    expect(check.stderr).toBe('');
  });

  it('preserves reRegistrationNotes and appends an explicit --note', async () => {
    const { fixture } = await readyFixture();
    const first = await updateFixtureBaseline(fixture, ['--note', 'first reason']);
    expect(first.code).toBe(0);
    const second = await updateFixtureBaseline(fixture, ['--note', 'second reason']);
    expect(second.code).toBe(0);
    const baseline = await readBaseline(fixture);
    expect(baseline._header.reRegistrationNotes).toEqual(['first reason', 'second reason']);
  });

  for (const key of DIRECT_METRIC_KEYS) {
    it(`fails when ${key} grows past the baseline and reports shrink without failing`, async () => {
      const { fixture, baseline } = await readyFixture();
      const grown = structuredClone(baseline);
      grown.metrics[key] = baseline.metrics[key] - 1;
      const grownPath = await writeVariant(fixture, grown);
      const grownResult = await runCheck(fixture, grownPath);
      expect(grownResult.code).toBe(1);
      expect(grownResult.stderr).toContain(`${key}: ${baseline.metrics[key]} > baseline ${baseline.metrics[key] - 1}`);

      const shrunk = structuredClone(baseline);
      shrunk.metrics[key] = baseline.metrics[key] + 1;
      const shrunkPath = await writeVariant(fixture, shrunk);
      const shrunkResult = await runCheck(fixture, shrunkPath);
      expect(shrunkResult.code).toBe(0);
      expect(shrunkResult.stdout).toContain(key);
      expect(shrunkResult.stdout).toContain('tighten');
    });
  }

  it('fails on a new duplicated token name and on a new owner file', async () => {
    const { fixture, baseline } = await readyFixture();
    const withoutToken = structuredClone(baseline);
    withoutToken.duplicateGlobalTokens = {};
    withoutToken.metrics.duplicateGlobalTokenNames = 0;
    withoutToken.metrics.duplicateGlobalTokenExtraDefinitions = 0;
    const withoutTokenResult = await runCheck(fixture, await writeVariant(fixture, withoutToken));
    expect(withoutTokenResult.code).toBe(1);
    expect(withoutTokenResult.stderr).toContain('new duplicated token --shared');
    expect(withoutTokenResult.stderr).toContain('duplicateGlobalTokenNames: 1 > baseline 0');

    const fewerOwners = structuredClone(baseline);
    fewerOwners.duplicateGlobalTokens = { '--shared': ['packages/demo/src/styles.css'] };
    fewerOwners.metrics.duplicateGlobalTokenNames = 1;
    fewerOwners.metrics.duplicateGlobalTokenExtraDefinitions = 0;
    const fewerOwnersResult = await runCheck(fixture, await writeVariant(fixture, fewerOwners));
    expect(fewerOwnersResult.code).toBe(1);
    expect(fewerOwnersResult.stderr).toContain('new owner file apps/demo/src/app.css');
    expect(fewerOwnersResult.stderr).toContain('duplicateGlobalTokenExtraDefinitions: 1 > baseline 0');
  });

  it('reports duplicate-token shrink opportunities without failing', async () => {
    const { fixture, baseline } = await readyFixture();
    const ghost = structuredClone(baseline);
    ghost.duplicateGlobalTokens['--ghost-token'] = ['packages/ghost-two.css', 'packages/ghost.css'];
    ghost.metrics.duplicateGlobalTokenNames = 2;
    ghost.metrics.duplicateGlobalTokenExtraDefinitions = 2;
    const ghostResult = await runCheck(fixture, await writeVariant(fixture, ghost));
    expect(ghostResult.code).toBe(0);
    expect(ghostResult.stdout).toContain('tighten');
    expect(ghostResult.stdout).toContain('--ghost-token');
  });

  it('rejects a baseline with a missing key or an unexpected key', async () => {
    const { fixture, baseline } = await readyFixture();
    const missing = structuredClone(baseline);
    delete missing.metrics.importantDeclarations;
    const missingResult = await runCheck(fixture, await writeVariant(fixture, missing));
    expect(missingResult.code).toBe(1);
    expect(missingResult.stderr).toContain('metrics missing key importantDeclarations');

    const extra = structuredClone(baseline);
    extra.metrics.extraMetric = 1;
    const extraResult = await runCheck(fixture, await writeVariant(fixture, extra));
    expect(extraResult.code).toBe(1);
    expect(extraResult.stderr).toContain('metrics has unexpected key extraMetric');
  });

  it('rejects a missing baseline and inconsistent duplicate-token map metrics', async () => {
    const { fixture, baseline } = await readyFixture();
    const missingResult = await runCheck(fixture, join(fixture.root, 'does-not-exist.json'));
    expect(missingResult.code).toBe(1);
    expect(missingResult.stderr).toContain('cannot read baseline');

    const inconsistent = structuredClone(baseline);
    inconsistent.metrics.duplicateGlobalTokenNames = 99;
    const inconsistentResult = await runCheck(fixture, await writeVariant(fixture, inconsistent));
    expect(inconsistentResult.code).toBe(1);
    expect(inconsistentResult.stderr).toContain('metrics.duplicateGlobalTokenNames is 99');
  });

  it('--json emits only parseable metrics + duplicateGlobalTokens and does not write the baseline in check mode', async () => {
    const { fixture, baseline } = await readyFixture();
    const before = await readFile(fixture.baseline, 'utf8');
    const jsonResult = await runCheck(fixture, fixture.baseline, ['--json']);
    expect(jsonResult.code).toBe(0);
    const parsed = JSON.parse(jsonResult.stdout) as { metrics: Record<string, number>; duplicateGlobalTokens: object };
    expect(Object.keys(parsed).sort()).toEqual(['duplicateGlobalTokens', 'metrics']);
    expect(parsed.metrics).toEqual(baseline.metrics);
    expect(parsed.duplicateGlobalTokens).toEqual(baseline.duplicateGlobalTokens);
    expect(await readFile(fixture.baseline, 'utf8')).toBe(before);
  });

  it('--json keeps stdout pure JSON when the baseline is above live and a tightening hint is emitted', async () => {
    const { fixture, baseline } = await readyFixture();
    const aboveLive = structuredClone(baseline);
    aboveLive.metrics.unlayeredCssRules = baseline.metrics.unlayeredCssRules + 1;
    const result = await runCheck(fixture, await writeVariant(fixture, aboveLive), ['--json']);
    expect(result.code).toBe(0);
    const parsed = JSON.parse(result.stdout) as { metrics: Record<string, number>; duplicateGlobalTokens: object };
    expect(Object.keys(parsed).sort()).toEqual(['duplicateGlobalTokens', 'metrics']);
    expect(parsed.metrics).toEqual(baseline.metrics);
    expect(parsed.duplicateGlobalTokens).toEqual(baseline.duplicateGlobalTokens);
    expect(result.stderr).toContain('tighten');
    expect(result.stdout).not.toContain('tighten');
  });

  it('--json keeps parseable output on a growth failure while exiting 1', async () => {
    const { fixture, baseline } = await readyFixture();
    const grown = structuredClone(baseline);
    grown.metrics.unlayeredCssRules = baseline.metrics.unlayeredCssRules - 1;
    const result = await runCheck(fixture, await writeVariant(fixture, grown), ['--json']);
    expect(result.code).toBe(1);
    expect(JSON.parse(result.stdout).metrics).toEqual(baseline.metrics);
    expect(result.stderr).toContain('unlayeredCssRules');
  });

  it('--update-baselines --json prints parseable output after writing', async () => {
    const { fixture } = await readyFixture();
    const result = await updateFixtureBaseline(fixture, ['--json']);
    expect(result.code).toBe(0);
    const parsed = JSON.parse(result.stdout);
    expect(Object.keys(parsed).sort()).toEqual(['duplicateGlobalTokens', 'metrics']);
    expect(parsed.metrics).toEqual((await readBaseline(fixture)).metrics);
  });
});

describe('check-style-system-ratchet live tree', () => {
  it('default CLI check passes against the committed baseline', async () => {
    const result = await runCli(['--json']);
    expect(result.code).toBe(0);
    const parsed = JSON.parse(result.stdout) as { metrics: Record<string, number>; duplicateGlobalTokens: object };
    expect(Object.keys(parsed.metrics).sort()).toEqual([...METRIC_KEYS].sort());
    expect(Object.keys(parsed).sort()).toEqual(['duplicateGlobalTokens', 'metrics']);
    expect(result.stderr).toBe('');
  });

  it('an independent collectStyleMetrics scan has no failure against the committed baseline', async () => {
    const current = collectStyleMetrics();
    const baseline = JSON.parse(await readFile(repoBaselinePath, 'utf8'));
    const evaluation = evaluateStyleRatchet(current, baseline);
    expect(evaluation.failures).toEqual([]);
    expect(evaluation.ok).toBe(true);
    expect(formatSummary(current.metrics)).toContain('unlayeredCssRules=');
    expect(formatSummary(current.metrics).indexOf('unlayeredCssRules=')).toBeLessThan(formatSummary(current.metrics).indexOf('importantDeclarations='));
  });
});

interface ResidualRow {
  file: string;
  unlayeredCssRules: number;
  importantDeclarations: number;
  category: string;
  owner: string;
  reason: string;
  successor: string;
}

interface ResidualBaseline {
  schemaVersion: number;
  _header: Record<string, unknown>;
  totals: Record<string, number>;
  rows: ResidualRow[];
}

interface ResidualCounts {
  file: string;
  unlayeredCssRules: number;
  importantDeclarations: number;
}

function liveResidualRows(byFile: ResidualCounts[]): ResidualCounts[] {
  return byFile
    .filter((row) => row.unlayeredCssRules > 0 || row.importantDeclarations > 0)
    .map(({ file, unlayeredCssRules, importantDeclarations }) => ({
      file,
      unlayeredCssRules,
      importantDeclarations,
    }))
    .sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
}

/** Full-set equality: same files, same per-file counts, no added/removed row. */
function residualReconciliationIssues(
  baselineRows: ResidualCounts[],
  liveRows: ResidualCounts[],
): string[] {
  const issues: string[] = [];
  const registered = new Map(baselineRows.map((row) => [row.file, row]));
  const live = new Map(liveRows.map((row) => [row.file, row]));
  for (const file of [...registered.keys()].sort()) {
    if (!live.has(file)) issues.push(`missing live residual row: ${file}`);
  }
  for (const file of [...live.keys()].sort()) {
    if (!registered.has(file)) issues.push(`unregistered live residual row: ${file}`);
  }
  for (const [file, row] of [...registered.entries()].sort()) {
    const actual = live.get(file);
    if (!actual) continue;
    for (const key of ['unlayeredCssRules', 'importantDeclarations'] as const) {
      if (row[key] !== actual[key]) {
        issues.push(`${file}: ${key} baseline ${row[key]} != live ${actual[key]}`);
      }
    }
  }
  return issues;
}

describe('check-style-system-ratchet residual baseline (M2-WI26 terminal register)', () => {
  const TERMINAL_CATEGORIES = ['terminal-adjudicated-keep', 'normative-approved'] as const;
  // Terminal registered !important breakdown (M2-WI26 D1, tightened by the
  // post-terminal remediation plan audit C1): 27 = 14 print (a) + 4
  // reduced-motion (a) + 9 branch (b) (designer-theme 4 + styles-theme-utilities 2
  // + spreadsheet 2 + diff-view 1). The 4 replication inline-winner entries left
  // the register (floating-panel tokenized + page-schema gap alignment).
  // Anything outside this breakdown fails.
  const TERMINAL_IMPORTANT_BREAKDOWN: Record<string, number> = {
    'packages/flux-renderers-scheduling/src/calendar/utils/calendar-print.css': 14,
    'packages/ui/src/styles/base.css': 4,
    'packages/flow-designer-renderers/src/designer-theme.css': 4,
    'apps/playground/src/styles-theme-utilities.css': 2,
    'packages/spreadsheet-renderers/src/canvas-styles.css': 2,
    'packages/flux-renderers-content/src/diff-view/diff-view.css': 1,
  };

  it('reconciles the committed terminal register with the live byFile full set', async () => {
    const baseline = JSON.parse(await readFile(residualBaselinePath, 'utf8')) as ResidualBaseline;
    const live = collectStyleMetrics();
    expect(baseline.schemaVersion).toBe(2);
    expect(residualReconciliationIssues(baseline.rows, liveResidualRows(live.byFile))).toEqual([]);
    // M2-WI26 terminal state: the 21-row register IS the terminal state
    // (12 terminal-adjudicated-keep re-registered from the retired
    // page-skin-approved-waiver category + 8 normative-approved + 1 Phase 3
    // 2026-12-30 append: industrial editor palette-item competition rule,
    // registered with computed-probe evidence). Zero out-of-register
    // unlayered rules / importants is enforced by this full-set
    // reconciliation plus the WI2 ratchet freeze 137/19/27/1840/2484/0/0.
    expect(baseline.rows).toHaveLength(21);
    for (const row of baseline.rows) {
      expect(typeof row.unlayeredCssRules, row.file).toBe('number');
      expect(typeof row.importantDeclarations, row.file).toBe('number');
      for (const field of ['category', 'owner', 'reason', 'successor'] as const) {
        expect(row[field].trim(), `${row.file}: ${field}`).not.toBe('');
      }
    }
    expect(baseline.totals).toEqual({
      files: 21,
      unlayeredCssFiles: live.metrics.unlayeredCssFiles,
      unlayeredCssRules: live.metrics.unlayeredCssRules,
      importantDeclarations: live.metrics.importantDeclarations,
    });
  });

  it('enforces the terminal category whitelist (retired page-skin-approved-waiver fails)', async () => {
    const baseline = JSON.parse(await readFile(residualBaselinePath, 'utf8')) as ResidualBaseline;
    for (const row of baseline.rows) {
      expect(TERMINAL_CATEGORIES, `${row.file}: ${row.category}`).toContain(row.category);
    }
    const retired = structuredClone(baseline.rows);
    retired[0].category = 'page-skin-approved-waiver';
    expect(
      (TERMINAL_CATEGORIES as readonly string[]).includes(retired[0].category),
      `retired category value on ${retired[0].file}`,
    ).toBe(false);
  });

  it('freezes the terminal registered !important breakdown 27 = 14+4+9', async () => {
    const baseline = JSON.parse(await readFile(residualBaselinePath, 'utf8')) as ResidualBaseline;
    const registeredImportant = new Map(
      baseline.rows.filter((row) => row.importantDeclarations > 0).map((row) => [row.file, row.importantDeclarations]),
    );
    expect(registeredImportant).toEqual(new Map(Object.entries(TERMINAL_IMPORTANT_BREAKDOWN)));
    const total = [...registeredImportant.values()].reduce((sum, n) => sum + n, 0);
    expect(total).toBe(27);
    expect(total).toBe(14 + 4 + 4 + 2 + 2 + 1);
    // The mechanical form of "non-sanctioned important = 0": any important
    // outside the registered breakdown is a failure. liveResidualRows sorts by
    // file, so compare the same sorted projection of the registered rows.
    const registeredSorted = baseline.rows
      .filter((row) => row.importantDeclarations > 0)
      .map(({ file, unlayeredCssRules, importantDeclarations }) => ({ file, unlayeredCssRules, importantDeclarations }))
      .sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
    expect(liveResidualRows(collectStyleMetrics().byFile).filter((row) => row.importantDeclarations > 0)).toEqual(
      registeredSorted,
    );
  });

  it('fails the reconciliation when one row changes, is added or is removed (negative)', async () => {
    const baseline = JSON.parse(await readFile(residualBaselinePath, 'utf8')) as ResidualBaseline;
    const liveRows = liveResidualRows(collectStyleMetrics().byFile);
    expect(residualReconciliationIssues(baseline.rows, liveRows)).toEqual([]);

    const changed = structuredClone(baseline.rows);
    changed[0].unlayeredCssRules += 1;
    expect(residualReconciliationIssues(changed, liveRows)).toContainEqual(
      expect.stringContaining(`${changed[0].file}: unlayeredCssRules`),
    );

    const added = [...structuredClone(baseline.rows), { ...baseline.rows[0], file: 'apps/demo/src/added.css' }];
    expect(residualReconciliationIssues(added, liveRows)).toContainEqual(
      expect.stringContaining('missing live residual row: apps/demo/src/added.css'),
    );

    const removed = structuredClone(baseline.rows).slice(1);
    expect(residualReconciliationIssues(removed, liveRows)).toContainEqual(
      expect.stringContaining(`unregistered live residual row: ${baseline.rows[0].file}`),
    );

    // Category re-registration back to the retired waiver value fails the
    // terminal category whitelist (M2-WI26 negative fixture).
    const categoryWhitelist = (rows: ResidualRow[]) => rows.every((row) => (['terminal-adjudicated-keep', 'normative-approved'] as readonly string[]).includes(row.category));
    expect(categoryWhitelist(baseline.rows)).toBe(true);
    const reverted = structuredClone(baseline.rows);
    reverted[0].category = 'page-skin-approved-waiver';
    expect(categoryWhitelist(reverted)).toBe(false);
  });

  it('keeps the WI17 audit pointer in reRegistrationNotes across regeneration', async () => {
    const baseline = JSON.parse(await readFile(repoBaselinePath, 'utf8')) as {
      _header?: { description?: string; reRegistrationNotes?: string[] };
    };
    const pointer = 'docs/audits/style-system-refactor/wi17-residual-baseline.md';
    const notes = baseline._header?.reRegistrationNotes ?? [];
    expect(notes.some((note) => note.includes(pointer))).toBe(true);
    expect(existsSync(wi17AuditPath)).toBe(true);
    // The pointer must survive --update-baselines, which rewrites description.
    expect(baseline._header?.description ?? '').not.toContain(pointer);
  });
});

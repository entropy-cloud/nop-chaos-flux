import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { sharedRunOptions, type CliArgs } from './cli.js';
import { reportToTerminal, reportToJson } from './reporter.js';
import { escapeXml, cdata, renderJunitXml, renderGithubAnnotations, repoRelativeSpecPath, resolveReporters } from './reporters/index.js';
import type { RunSummary, SpecResult, TestRecord } from './runner.js';

function testWith(overrides: Partial<TestRecord>): TestRecord {
  return { title: 'case', status: 'passed', durationMs: 5, assertions: [], ...overrides };
}

function resultWith(overrides: Partial<SpecResult>): SpecResult {
  return { spec: 'a.flux-spec.ts', status: 'passed', durationMs: 12, ...overrides };
}

function summaryWith(results: SpecResult[], extra: Partial<RunSummary> = {}): RunSummary {
  const failed = results.filter((r) => r.status === 'failed' || r.status === 'timeout').length;
  return { results, passed: results.length - failed, failed, exitCode: failed > 0 ? 1 : 0, ...extra };
}

function cliArgs(overrides: Partial<CliArgs> = {}): CliArgs {
  return { baseUrl: 'http://127.0.0.1:4175', timeoutMs: 30_000, expectedFailures: [], screenshot: 'viewport', ...overrides };
}

describe('reporter terminal (TR3 case-level)', () => {
  it('renders terminal lines with per-status marks', () => {
    const text = reportToTerminal(summaryWith([
      resultWith({ spec: 'a.flux-spec.ts', status: 'passed' }),
      resultWith({ spec: 'b.flux-spec.ts', status: 'failed', durationMs: 30, error: { message: 'boom' } }),
      resultWith({ spec: 'c.flux-spec.ts', status: 'timeout', durationMs: 1000, error: { message: 'spec-timeout' } }),
      resultWith({ spec: 'd.flux-spec.ts', status: 'expected-failure', durationMs: 5 }),
    ]));
    expect(text).toContain('✓ a.flux-spec.ts');
    expect(text).toContain('✗ b.flux-spec.ts');
    expect(text).toContain('boom');
    expect(text).toContain('✗ c.flux-spec.ts');
    expect(text).toContain('⊘ d.flux-spec.ts');
    expect(text).toContain('2 passed, 2 failed, 4 total');
  });

  it('prints one line per ft.test case with duration, failure stack and slow marker', () => {
    const text = reportToTerminal(summaryWith([
      resultWith({
        status: 'failed',
        durationMs: 20,
        tests: [
          testWith({ title: 'fast one', status: 'passed', durationMs: 3 }),
          testWith({ title: 'slow one', status: 'passed', durationMs: 10_500 }),
          testWith({ title: 'broken', status: 'failed', durationMs: 8, error: { message: 'assert failed', stack: 'Error: assert failed\n    at case (spec.ts:1:1)\n    at run (spec.ts:2:2)' } }),
        ],
      }),
    ]));
    expect(text).toContain('✓ fast one (3ms)');
    expect(text).toContain('[slow]');
    expect(text).toContain('✗ broken (8ms)');
    expect(text).toContain('assert failed');
    expect(text).toContain('at case (spec.ts:1:1)');
    expect(text).toContain('at run (spec.ts:2:2)');
  });

  it('does not print an error body for expected-failure specs', () => {
    const text = reportToTerminal(summaryWith([
      resultWith({ spec: 'must-fail.flux-spec.ts', status: 'expected-failure', error: { message: 'spec passed but was marked expected-failure' } }),
    ]));
    expect(text).toContain('⊘ must-fail.flux-spec.ts');
    expect(text).not.toContain('spec passed but was marked expected-failure');
  });

  it('lists unattributed run-level exceptions', () => {
    const text = reportToTerminal(summaryWith([resultWith({})], {
      unattributedExceptions: [{ message: 'stray crash', at: 1 }],
    }));
    expect(text).toContain('unattributed exception: stray crash');
  });
});

describe('reporter JSON v2', () => {
  it('keeps v1 top-level field names and the error message string byte-compatible', () => {
    const json = JSON.parse(reportToJson(summaryWith([
      resultWith({ spec: 'x.flux-spec.ts', status: 'failed', durationMs: 3, error: { message: 'no', stack: 'Error: no\n    at x' } }),
    ]))) as { engine: string; exitCode: number; failed: number; results: Array<{ error?: string; errorStack?: string }> };
    expect(json.engine).toBe('flux-test');
    expect(json.exitCode).toBe(1);
    expect(json.failed).toBe(1);
    expect(json.results[0]!.error).toBe('no');
    expect(json.results[0]!.errorStack).toContain('at x');
  });

  it('emits the full four-level model (runId/runsDir/tests/assertions/artifacts/unattributedExceptions)', () => {
    const json = JSON.parse(reportToJson(summaryWith([
      resultWith({
        status: 'failed',
        assertions: { passed: 2, failed: 1 },
        artifacts: { screenshot: 'a.failed.png', console: 'a.console.json' },
        tests: [testWith({
          title: 'broken',
          status: 'failed',
          assertions: [{ channel: 'expect', assertion: 'visible', passed: false, expected: 'true', actual: 'false', durationMs: 4, message: 'because' }],
        })],
      }),
    ], { runId: '20261128-run', runsDir: '/tmp/flux-runs/run', unattributedExceptions: [{ at: 9 }] }))) as {
      version: number;
      runId?: string;
      runsDir?: string;
      unattributedExceptions?: unknown[];
      results: Array<{ assertions?: { passed: number; failed: number }; artifacts?: Record<string, string>; tests?: Array<{ assertions: Array<{ assertion: string; passed: boolean; message?: string }> }> }>;
    };
    expect(json.version).toBe(2);
    expect(json.runId).toBe('20261128-run');
    expect(json.runsDir).toBe('/tmp/flux-runs/run');
    expect(json.unattributedExceptions).toHaveLength(1);
    expect(json.results[0]!.assertions).toEqual({ passed: 2, failed: 1 });
    expect(json.results[0]!.artifacts!.screenshot).toBe('a.failed.png');
    expect(json.results[0]!.tests![0]!.assertions[0]).toMatchObject({ assertion: 'visible', passed: false, message: 'because' });
  });
});

describe('resolveReporters', () => {
  it('defaults to the list reporter', () => {
    const [reporter] = resolveReporters('list');
    expect(reporter!.name).toBe('list');
    expect(reporter!.report(summaryWith([resultWith({})])).stdout).toContain('✓ a.flux-spec.ts');
  });

  it('parses comma combos and =path args', () => {
    const reporters = resolveReporters('list,junit=./report.xml,json=/tmp/v2.json,github');
    expect(reporters.map((r) => r.name)).toEqual(['list', 'junit', 'json', 'github']);
    const junitOut = reporters[1]!.report(summaryWith([resultWith({})]));
    expect(junitOut.files).toEqual([{ path: './report.xml', content: expect.any(String) }]);
    const jsonOut = reporters[2]!.report(summaryWith([resultWith({})]));
    expect(jsonOut.files).toEqual([{ path: '/tmp/v2.json', content: expect.any(String) }]);
  });

  it('rejects unknown reporter names with the available list', () => {
    expect(() => resolveReporters('list,nope')).toThrow(/unknown reporter 'nope'.*list, json, junit, github/s);
    expect(() => resolveReporters('')).toThrow(/no reporter/);
  });

  it('produces independent outputs per reporter from one summary (no cross-talk)', () => {
    const summary = summaryWith([resultWith({ status: 'failed', durationMs: 4, error: { message: 'boom' } })]);
    const outputs = resolveReporters('list,junit=./r.xml').map((r) => r.report(summary));
    expect(outputs[0]!.stdout).toContain('boom');
    expect(outputs[0]!.files).toBeUndefined();
    expect(outputs[1]!.stdout).toBeUndefined();
    expect(outputs[1]!.files![0]!.path).toBe('./r.xml');
    expect(outputs[1]!.files![0]!.content).toContain('boom');
  });
});

describe('junit reporter', () => {
  it('maps failed/timeout to failure, expected-failure to skipped, with a rerun reservation comment', () => {
    const xml = renderJunitXml(summaryWith([
      resultWith({ spec: 'pass.flux-spec.ts', status: 'passed', durationMs: 10, tests: [testWith({ title: 'ok', durationMs: 10 })] }),
      resultWith({ spec: 'fail.flux-spec.ts', status: 'failed', durationMs: 20, error: { message: 'boom', stack: 'Error: boom\n    at x' }, tests: [testWith({ title: 'bad', status: 'failed', durationMs: 20, error: { message: 'boom', stack: 'Error: boom\n    at x' } })] }),
      resultWith({ spec: 'skip.flux-spec.ts', status: 'expected-failure', durationMs: 5, tests: [testWith({ title: 'deliberate', durationMs: 5 })] }),
    ]));
    expect(xml).toContain('<testsuites tests="3" failures="1" skipped="1"');
    expect(xml).toContain('<testsuite name="fail.flux-spec.ts" tests="1" failures="1" skipped="0"');
    expect(xml).toContain('<testsuite name="skip.flux-spec.ts" tests="1" failures="0" skipped="1"');
    expect(xml).toMatch(/<testcase name="bad" classname="fail\.flux-spec\.ts" time="0\.020">\s*<failure><!\[CDATA\[boom\nError: boom\n {4}at x\]\]><\/failure>/);
    expect(xml).toMatch(/<testcase name="deliberate" classname="skip\.flux-spec\.ts"[^>]*>\s*<skipped\/>/);
    expect(xml).toContain('rerun/flaky: runner has no retry capability');
  });

  it('uses the spec as the single testcase when no case grouping exists', () => {
    const xml = renderJunitXml(summaryWith([
      resultWith({ spec: 'bare.flux-spec.ts', status: 'timeout', durationMs: 1000, error: { message: 'spec-timeout' } }),
    ]));
    expect(xml).toContain('<testcase name="bare" classname="bare.flux-spec.ts"');
    expect(xml).toContain('<failure>');
    expect(xml).toContain('spec-timeout');
  });

  it('attaches a spec-level failure only to the failing case (or the first case when none fail)', () => {
    const grouped = renderJunitXml(summaryWith([
      resultWith({
        spec: 'mix.flux-spec.ts',
        status: 'failed',
        durationMs: 30,
        error: { message: 'spec wrapper' },
        tests: [testWith({ title: 'good', durationMs: 10 }), testWith({ title: 'bad', status: 'failed', durationMs: 20, error: { message: 'case boom' } })],
      }),
    ]));
    expect(grouped.match(/<failure>/g)).toHaveLength(1);
    expect(grouped).toContain('<failure><![CDATA[case boom]]></failure>');
    const ungrouped = renderJunitXml(summaryWith([
      resultWith({ spec: 'whole.flux-spec.ts', status: 'failed', durationMs: 5, error: { message: 'spec-level only' } }),
    ]));
    expect(ungrouped.match(/<failure>/g)).toHaveLength(1);
    expect(ungrouped).toContain('spec-level only');
  });

  it('escapes XML specials and CDATA close sequences', () => {
    expect(escapeXml('<a & "b">')).toBe('&lt;a &amp; &quot;b&quot;&gt;');
    expect(cdata('x ]]> y')).toBe('<![CDATA[x ]]]]><![CDATA[> y]]>');
    const xml = renderJunitXml(summaryWith([
      resultWith({ spec: 'esc.flux-spec.ts', status: 'failed', durationMs: 1, error: { message: 'bad <tag> & ]]> end' }, tests: [testWith({ title: 't<1>&]]>', status: 'failed', durationMs: 1, error: { message: 'bad <tag> & ]]> end' } })] }),
    ]));
    expect(xml).toContain('name="t&lt;1&gt;&amp;]]&gt;"');
    expect(xml).toContain('<failure><![CDATA[bad <tag> & ]]]]><![CDATA[> end]]></failure>');
  });
});

describe('github annotations reporter', () => {
  it('emits ::error directives with repo-root-relative spec paths', () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'flux-gh-'));
    try {
      mkdirSync(path.join(root, '.git'));
      mkdirSync(path.join(root, 'tests', 'e2e', 'flux'), { recursive: true });
      writeFileSync(path.join(root, 'tests', 'e2e', 'flux', 'gh.flux-spec.ts'), '');
      expect(repoRelativeSpecPath('gh.flux-spec.ts', root)).toBe(path.join('tests', 'e2e', 'flux', 'gh.flux-spec.ts'));
      const annotations = renderGithubAnnotations(summaryWith([
        resultWith({ spec: 'gh.flux-spec.ts', status: 'failed', error: { message: 'first line\nsecond' } }),
        resultWith({ spec: 'ok.flux-spec.ts', status: 'passed' }),
        resultWith({ spec: 'skip.flux-spec.ts', status: 'expected-failure', error: { message: 'marked' } }),
      ]), root);
      const expectedFile = path.join('tests', 'e2e', 'flux', 'gh.flux-spec.ts');
      expect(annotations).toBe(`::error file=${expectedFile},title=failed::first line`);
      expect(annotations).not.toContain('ok.flux-spec.ts');
      expect(annotations).not.toContain('marked');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('falls back to the bare basename when the spec is not under the repo root', () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'flux-gh2-'));
    try {
      mkdirSync(path.join(root, '.git'));
      expect(repoRelativeSpecPath('missing.flux-spec.ts', root)).toBe('missing.flux-spec.ts');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('produces no stdout when nothing failed', () => {
    const [github] = resolveReporters('github');
    expect(github!.report(summaryWith([resultWith({})]))).toEqual({});
  });
});

describe('--report unification (TR3)', () => {
  it('no longer defaults reportPath: zero file writes without --report/--reporter', () => {
    expect(sharedRunOptions(cliArgs()).reportPath).toBeUndefined();
    expect(sharedRunOptions(cliArgs({ report: 'out/report.json' })).reportPath).toBe('out/report.json');
  });
});

describe('exit-code semantics unchanged', () => {
  it('maps all-passed to exit code 0 and failures to 1', () => {
    expect(summaryWith([resultWith({})]).exitCode).toBe(0);
    expect(summaryWith([resultWith({ status: 'failed' })]).exitCode).toBe(1);
    expect(summaryWith([resultWith({ status: 'expected-failure' })]).exitCode).toBe(0);
    expect(summaryWith([resultWith({ status: 'timeout' })]).exitCode).toBe(1);
  });
});

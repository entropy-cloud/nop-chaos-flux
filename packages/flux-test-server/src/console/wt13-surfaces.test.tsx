// @vitest-environment happy-dom
import React from 'react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createStepTree, insertEntries } from './step-tree.js';
import { RunTimeline, timelineSegments } from './run-timeline.js';
import { RunErrorCodeFrame, RunErrorDetail } from './run-result.js';
import { applyRunResults, foldLastRuns, formatDuration, lastRunBadge, loadLastRuns, matchesStatusFilter } from './last-run.js';
import { frameFromWindow, frameSourceUrl, parseStackFrame, resolveSpecStack, sourceUrlLabel, stackFrameCandidates } from './stack-frame.js';
import { CodeFrame } from '../reporters/viewer/code-frame.js';

// happy-dom lacks Element.getAnimations (Base UI ScrollArea animation probe).
Element.prototype.getAnimations ??= () => [];

const ssr = (element: React.ReactElement): string => renderToString(element);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const treeWith = (entries: Array<{ seq: number; summary: string; durationMs?: number; parentId?: number }>) =>
  insertEntries(
    createStepTree(),
    entries.map((entry) => ({ kind: 'action:end', ...entry })),
  );

describe('WT13 P2 run timeline', () => {
  it('derives proportional segments from root step durations (duration-less entries are ticks)', () => {
    const tree = treeWith([
      { seq: 1, summary: 'compile', durationMs: 100 },
      { seq: 2, summary: 'submit', durationMs: 25, parentId: 1 },
      { seq: 3, summary: 'marker' },
    ]);
    const segments = timelineSegments(tree);
    expect(segments.map((segment) => segment.seq)).toEqual([1, 3]);
    expect(segments[0]!.widthPct).toBe(100);
    expect(segments[1]!.widthPct).toBe(0);
  });

  it('renders while running (phase=运行中, steps list expanded, sum + slowest readouts)', () => {
    let tree = treeWith([
      { seq: 1, summary: 'compile', durationMs: 40 },
      { seq: 2, summary: 'submit', durationMs: 10 },
    ]);
    tree = insertEntries(tree, [{ seq: 3, kind: 'assert', summary: 'expect x' }]);
    const html = ssr(<RunTimeline tree={tree} running />);
    expect(html).toContain('data-testid="run-timeline"');
    expect(html).toContain('Σ <!-- -->50<!-- -->ms');
    expect(html).toContain('运行中');
    expect(html).toContain('data-testid="run-timeline-track"');
    expect(html).toContain('data-seq="1"');
    expect(html).toContain('data-testid="run-timeline-steps-list"');
    expect(html).toContain('data-testid="run-timeline-total"');
  });

  it('retains the finished timeline collapsed and expands on demand', () => {
    const tree = treeWith([{ seq: 1, summary: 'compile', durationMs: 40 }]);
    render(<RunTimeline tree={tree} running={false} />);
    const root = screen.getByTestId('run-timeline');
    expect(root.getAttribute('data-collapsed')).toBe('true');
    expect(screen.getByTestId('run-timeline-phase').textContent).toBe('已完成');
    expect(screen.queryByTestId('run-timeline-steps-list')).toBeNull();
    fireEvent.click(screen.getByTestId('run-timeline-toggle'));
    expect(screen.getByTestId('run-timeline').getAttribute('data-collapsed')).toBe('false');
    expect(screen.getByTestId('run-timeline-steps-list')).not.toBeNull();
  });

  it('renders nothing before the first kernel step arrives', () => {
    const { container } = render(<RunTimeline tree={createStepTree()} running />);
    expect(container.querySelector('[data-testid="run-timeline"]')).toBeNull();
  });
});

describe('WT13 P2 console error code frame', () => {
  it('parses v8 and file-URL stack frames and flags test-author frames only', () => {
    expect(parseStackFrame('Error: boom\n    at case (/repo/tests/e2e/flux/a.flux-spec.ts:12:5)')).toMatchObject({ file: '/repo/tests/e2e/flux/a.flux-spec.ts', line: 12, column: 5, frameable: true });
    expect(parseStackFrame('at file:///repo/tests/e2e/flux/b.flux-spec.ts:3:1')).toMatchObject({ file: '/repo/tests/e2e/flux/b.flux-spec.ts', line: 3, frameable: true });
    expect(parseStackFrame('at runSpecs (/repo/packages/flux-test-server/dist/runner.js:9:2)')?.frameable).toBe(false);
    expect(parseStackFrame('Error: no location here')).toBeNull();
    expect(parseStackFrame(undefined)).toBeNull();
  });

  it('builds the read-only api/source request with the run spec basename', () => {
    const location = parseStackFrame('at case (/repo/tests/e2e/flux/a.flux-spec.ts:12:5)')!;
    expect(frameSourceUrl(location, 'a.flux-spec.ts')).toBe('/__flux_test__/api/source?spec=a.flux-spec.ts&line=12&context=4');
    const runtime = parseStackFrame('at x (/repo/packages/flux-test-server/dist/runner.js:9:2)')!;
    expect(frameSourceUrl(runtime)).toBeNull();
  });

  it('shapes the server window into the shared frame anatomy', () => {
    const location = parseStackFrame('at case (/repo/tests/e2e/flux/a.flux-spec.ts:12:5)')!;
    const window = [
      { lineNo: 11, text: 'x' },
      { lineNo: 12, text: 'boom' },
      { lineNo: 13, text: 'y' },
    ];
    expect(frameFromWindow(location, window)).toEqual({ source: 'x\nboom\ny', startLine: 11, errorLine: 12 });
    expect(frameFromWindow(location, [])).toBeNull();
  });

  it('addresses the anonymized spec-bundle frame when the stack carries a sourceURL label', () => {
    const stack = 'FluxTestError: boom\n    at wt13FrameProbe (<anonymous>:29:11)\n    at /# sourceURL=wt13-frame-probe-spec.mjs';
    const label = sourceUrlLabel(stack);
    expect(label).toBe('wt13-frame-probe-spec.mjs');
    const location = parseStackFrame(stack, label)!;
    expect(location).toMatchObject({ line: 29, file: 'wt13-frame-probe-spec.mjs', frameable: true });
    expect(frameSourceUrl(location, 'wt13-frame-probe.flux-spec.ts')).toContain('spec=wt13-frame-probe.flux-spec.ts&line=29');
    // no sourceURL label (plain `new Function` spec path) → honest degradation
    expect(parseStackFrame('at fn (<anonymous>:29:11)')).toBeNull();
  });

  it('snaps the highlight off a blank bundle line to the nearest code line', () => {
    const location = parseStackFrame('at fn (<anonymous>:30:2)', 'a-spec.mjs')!;
    const window = [
      { lineNo: 29, text: 'const expected = "x";' },
      { lineNo: 30, text: '' },
      { lineNo: 31, text: 'throw new Error("boom");' },
    ];
    expect(frameFromWindow(location, window)!.errorLine).toBe(29);
  });

  it('renders the inline frame from api/source and keeps the raw stack below it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ lines: ['const a = 1;', "throw new Error('boom');"], startLine: 11 }) })));
    render(<RunErrorDetail error={{ message: 'boom', stack: 'Error: boom\n    at case (/repo/tests/e2e/flux/a.flux-spec.ts:12:5)' }} spec="a.flux-spec.ts" />);
    const frame = await screen.findByTestId('console-code-frame');
    expect(frame.querySelectorAll('[data-testid="code-frame-line"]')).toHaveLength(2);
    // the bundle frame can name a line past the file end — the highlight snaps
    // onto real code instead of pointing at nothing
    expect(frame.querySelector('[data-current="true"]')!.textContent).toContain('12');
    expect(screen.getByTestId('console-code-frame-location').textContent).toContain('a.flux-spec.ts:12:5');
    expect(screen.getByTestId('run-error-stack').textContent).toContain('at case');
  });

  it('degrades honestly: non-test-author frames and refused sources both say so', async () => {
    render(<RunErrorCodeFrame stack={'Error: boom\n    at runSpecs (/repo/dist/runner.js:9:2)'} />);
    expect(screen.getByTestId('console-code-frame-unavailable').textContent).toContain('非测试作者文件');

    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    render(<RunErrorCodeFrame stack={'Error: boom\n    at case (/repo/tests/e2e/flux/a.flux-spec.ts:12:5)'} spec="a.flux-spec.ts" />);
    const nodes = await screen.findAllByTestId('console-code-frame-unavailable');
    expect(nodes.some((node) => node.textContent?.includes('源码不可读'))).toBe(true);
  });

  it('renders no frame surface when the stack carries no addressable line', () => {
    const { container } = render(<RunErrorCodeFrame stack="Error: plain message only" />);
    expect(container.querySelector('[data-testid="console-code-frame-wrap"]')).toBeNull();
  });
});

describe('WT13 shared code frame (report + console)', () => {
  it('marks the current line with > and the timeout tone', () => {
    const html = ssr(<CodeFrame frame={{ source: 'a\nb\nc', startLine: 10, errorLine: 11 }} />);
    expect(html).toContain('data-testid="code-frame"');
    expect((html.match(/data-testid="code-frame-line"/g) ?? []).length).toBe(3);
    expect(html).toContain('data-current="true"');
    expect(html).toContain('text-timeout');
    // state ground is a semantic class, not an opacity utility the console's
    // candidate extractor drops (WCAG 2.1 SC 1.4.11)
    expect(html).toContain('flux-code-frame-line');
    expect(html).not.toContain('bg-timeout/15');
  });
});

describe('WT13 P3 last-run cache', () => {
  it('folds newest-first run details into one verdict per spec', () => {
    const cache = foldLastRuns(
      [
        { runId: 'run-new', results: [{ spec: 'a.flux-spec.ts', status: 'failed' }, { spec: 'b.flux-spec.ts', status: 'expected-failure' }] },
        { runId: 'run-old', results: [{ spec: 'a.flux-spec.ts', status: 'passed' }, { spec: 'c.flux-spec.ts', status: 'timeout' }] },
      ],
      ['a.flux-spec.ts', 'b.flux-spec.ts', 'c.flux-spec.ts', 'd.flux-spec.ts'],
    );
    expect(cache.get('a.flux-spec.ts')).toEqual({ status: 'failed', runId: 'run-new' });
    expect(cache.get('b.flux-spec.ts')!.status).toBe('expected-failure');
    expect(cache.get('c.flux-spec.ts')).toEqual({ status: 'timeout', runId: 'run-old' });
    expect(cache.has('d.flux-spec.ts')).toBe(false);
  });

  it('maps verdicts onto badge labels and the four-colour tiers', () => {
    expect(lastRunBadge(undefined)).toEqual({ label: '—', tier: 'none' });
    expect(lastRunBadge({ status: 'passed', runId: 'r' })).toEqual({ label: 'passed', tier: 'pass' });
    expect(lastRunBadge({ status: 'failed', runId: 'r' })).toEqual({ label: 'failed', tier: 'fail' });
    expect(lastRunBadge({ status: 'timeout', runId: 'r' })).toEqual({ label: 'timeout', tier: 'timeout' });
    expect(lastRunBadge({ status: 'expected-failure', runId: 'r' }).tier).toBe('none');
  });

  it('reads a bounded run window on load and lets a live finish override it', async () => {
    const fetcher = vi.fn(async (url: string) => {
      if (url === '/__flux_test__/api/runs') return { ok: true, json: async () => ({ runs: [{ runId: 'r1' }, { runId: 'r2' }] }) };
      if (url.endsWith('/r1')) return { ok: true, json: async () => ({ runId: 'r1', results: [{ spec: 'a.flux-spec.ts', status: 'passed' }] }) };
      return { ok: false, json: async () => ({}) };
    });
    const cache = await loadLastRuns(['a.flux-spec.ts'], fetcher);
    expect(cache.get('a.flux-spec.ts')).toEqual({ status: 'passed', runId: 'r1' });
    expect(fetcher).toHaveBeenCalledTimes(3);

    const next = applyRunResults(cache, 'live-run', [{ spec: 'a.flux-spec.ts', status: 'failed' }]);
    expect(next.get('a.flux-spec.ts')).toEqual({ status: 'failed', runId: 'live-run' });
    expect(cache.get('a.flux-spec.ts')!.status).toBe('passed');
  });

  it('survives an empty history and an unreadable list', async () => {
    expect((await loadLastRuns(['a'], async () => ({ ok: true, json: async () => ({ runs: [] }) }))).size).toBe(0);
    expect((await loadLastRuns(['a'], async () => ({ ok: false, json: async () => ({}) }))).size).toBe(0);
  });

  it('carries the last-run duration through both cache fills (WT13-F duration column)', () => {
    const folded = foldLastRuns(
      [{ runId: 'r1', results: [{ spec: 'a.flux-spec.ts', status: 'passed', durationMs: 1234 }, { spec: 'b.flux-spec.ts', status: 'failed' }] }],
      ['a.flux-spec.ts', 'b.flux-spec.ts'],
    );
    expect(folded.get('a.flux-spec.ts')!.durationMs).toBe(1234);
    expect(folded.get('b.flux-spec.ts')!.durationMs).toBeUndefined();
    const live = applyRunResults(folded, 'r2', [{ spec: 'b.flux-spec.ts', status: 'passed', durationMs: 850 }]);
    expect(live.get('b.flux-spec.ts')!.durationMs).toBe(850);
    // a negative/garbage duration degrades to absent, not propagated
    const bad = applyRunResults(folded, 'r3', [{ spec: 'a.flux-spec.ts', status: 'passed', durationMs: -5 }]);
    expect(bad.get('a.flux-spec.ts')!.durationMs).toBeUndefined();
  });

  it('formats durations in wall-clock tiers (s / ms / —)', () => {
    expect(formatDuration(undefined)).toBe('—');
    expect(formatDuration(0)).toBe('0ms');
    expect(formatDuration(850)).toBe('850ms');
    expect(formatDuration(1000)).toBe('1.0s');
    expect(formatDuration(1234)).toBe('1.2s');
    expect(formatDuration(-5)).toBe('—');
    expect(formatDuration(Number.NaN)).toBe('—');
  });
});

describe('WT13-F launchpad status filter', () => {
  const summary = (status: string) => ({ status, runId: 'r' }) as Parameters<typeof matchesStatusFilter>[0];

  it('all passes every spec including ones with no history', () => {
    expect(matchesStatusFilter(undefined, 'all')).toBe(true);
    expect(matchesStatusFilter(summary('failed'), 'all')).toBe(true);
  });

  it('matches chips by verdict; specs without history never match a concrete chip', () => {
    expect(matchesStatusFilter(summary('passed'), 'passed')).toBe(true);
    expect(matchesStatusFilter(summary('expected-failure'), 'passed')).toBe(true);
    expect(matchesStatusFilter(summary('failed'), 'passed')).toBe(false);
    expect(matchesStatusFilter(summary('failed'), 'failed')).toBe(true);
    expect(matchesStatusFilter(summary('timeout'), 'timeout')).toBe(true);
    expect(matchesStatusFilter(summary('timeout'), 'failed')).toBe(false);
    expect(matchesStatusFilter(undefined, 'passed')).toBe(false);
    expect(matchesStatusFilter(undefined, 'failed')).toBe(false);
    expect(matchesStatusFilter(undefined, 'timeout')).toBe(false);
  });
});

describe('WT13 P2 stack preference + wrapper offset', () => {
  it('offsets the anonymous bundle frame by the runner eval wrapper line', () => {
    const frame = parseStackFrame('at wt13 (<anonymous>:27:14)', 'x-spec.mjs', 1)!;
    expect(frame).toMatchObject({ line: 26, frameable: true, isBundleFrame: true });
    // an unlabeled bundle frame stays in the candidate chain as honest degradation
    const [degraded] = stackFrameCandidates('at wt13 (<anonymous>:27:14)');
    expect(degraded).toMatchObject({ line: 26, file: '(spec-bundle)', frameable: true, isBundleFrame: true });
  });

  it('prefers the on-disk test-author frame over the wrapper frame', () => {
    const stack = [
      'Error: require is not defined',
      '    at <anonymous>:3:5',
      '    at wt13FrameProbe (file:///repo/_tmp/wt13-proof/specs/wt13-frame-probe.flux-spec.ts:12:9)',
      '    at Object.evaluate (file:///repo/packages/flux-test-server/dist/launcher.js:139:27)',
    ].join('\n');
    const frames = stackFrameCandidates(stack, 'wt13-frame-probe-spec.mjs');
    expect(frames[0]!.line).toBe(12);
    expect(frames[0]!.file.endsWith('.flux-spec.ts')).toBe(true);
    // the anonymous eval wrapper is not a fetchable source location, and the
    // runner-internal frame stays last and is never requestable
    expect(frames).toHaveLength(2);
    expect(frames[1]!.frameable).toBe(false);
    expect(frames[1]!.file.endsWith('launcher.js')).toBe(true);
  });

  it('resolves the failing assertion because-stack from the run record (author frame beats launcher frame)', () => {
    const record = {
      error: { message: 'cdp-request-failed: page evaluate threw: TypeError', stack: 'FluxTestError\n    at Object.evaluate (file:///repo/packages/flux-test-server/dist/launcher.js:139:27)' },
      tests: [{ assertions: [{ passed: false, assertion: 'toBeVisible', expected: 'visible', actual: 'hidden' }, { passed: true }] }],
    };
    const resolved = resolveSpecStack(record.error, record.tests)!;
    expect(resolved.stack.startsWith('toBeVisible failed: expected "visible" received "hidden"')).toBe(true);
    expect(resolved.stack).toContain('page evaluate threw');
    // a bare test-author on-disk stack passes through unchanged
    const own = resolveSpecStack({ stack: 'Error: boom\n    at case (file:///repo/tests/e2e/flux/a.flux-spec.ts:9:3)' });
    expect(own!.stack).toContain('a.flux-spec.ts:9:3');
    // a launcher-only stack with nothing addressable is refused, not faked
    expect(resolveSpecStack({ stack: 'Error\n    at Object.evaluate (file:///repo/dist/launcher.js:1:2)' })).toBeNull();
  });
});

describe('WT13 P2 code frame is wired into the console error drawer', () => {
  it('renders message first, then the frame hook, then the stack', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ lines: ['boom'], startLine: 12 }) })));
    await act(async () => {
      render(<RunErrorDetail error={{ message: 'boom', stack: 'Error: boom\n    at case (/repo/tests/e2e/flux/a.flux-spec.ts:12:5)' }} spec="a.flux-spec.ts" />);
    });
    expect(screen.getByTestId('run-error-message').textContent).toBe('boom');
    expect(await screen.findByTestId('console-code-frame')).not.toBeNull();
  });
});

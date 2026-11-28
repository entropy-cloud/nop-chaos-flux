// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { ReportViewerApp } from './app.js';
import { renderViewerMarkup } from './prerender.js';
import type { ViewerReport, ViewerSpec } from './types.js';

function specWith(overrides: Partial<ViewerSpec>): ViewerSpec {
  return {
    spec: 'a.flux-spec.ts',
    status: 'passed',
    durationMs: 10,
    tests: [],
    tags: [],
    console: [],
    network: [],
    missingArtifacts: [],
    ...overrides,
  };
}

function reportWith(specs: ViewerSpec[]): ViewerReport {
  return { generatedAt: '2026-11-29T00:00:00.000Z', total: specs.length, passed: 1, failed: 1, exitCode: 1, durationMs: 20, specs };
}

async function click(element: Element): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    // copy runs through promise fallbacks — flush microtasks before asserting
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

const hydrateReport = reportWith([
  specWith({ spec: 'alpha.flux-spec.ts', status: 'passed' }),
  specWith({ spec: 'beta.flux-spec.ts', status: 'failed', durationMs: 40, error: { message: 'boom' } }),
]);

describe('viewer hydration (TR4 Phase 2, real-DOM assertions)', () => {
  afterEach(() => {
    window.history.replaceState(null, '', window.location.pathname);
    document.body.innerHTML = '';
  });

  it('hydrates the prerendered markup without mismatch warnings and filters on click', async () => {
    const errors: unknown[][] = [];
    const errorSpy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      errors.push(args);
    });
    const container = document.createElement('div');
    container.innerHTML = renderViewerMarkup(hydrateReport);
    expect(container.querySelectorAll('[data-testid="spec-row"]')).toHaveLength(2);
    act(() => {
      hydrateRoot(container, <ReportViewerApp report={hydrateReport} />);
    });
    // Radix controlled state renders identically server/client — no mismatch
    const hydrationErrors = errors.filter((args) => String(args[0]).toLowerCase().includes('hydration'));
    expect(hydrationErrors).toEqual([]);
    expect(container.querySelectorAll('[data-testid="spec-row"]')).toHaveLength(2);

    await click(container.querySelector('[data-testid="filter-failed"]')!);
    const rows = container.querySelectorAll('[data-testid="spec-row"]');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.getAttribute('data-spec')).toBe('beta.flux-spec.ts');
    expect(window.location.hash).toContain('status=failed');
    expect(hydrationErrors).toEqual([]);
    errorSpy.mockRestore();
  });

  it('degrades copy honestly when neither clipboard nor execCommand is available', async () => {
    const container = document.createElement('div');
    container.innerHTML = renderViewerMarkup(hydrateReport);
    act(() => {
      hydrateRoot(container, <ReportViewerApp report={hydrateReport} />);
    });
    // no spec selected → no error detail yet
    expect(container.querySelector('[data-testid="error-detail"]')).toBeNull();
    // select the failed spec row
    await click(container.querySelector('[data-spec="beta.flux-spec.ts"]')!);
    const button = container.querySelector('[data-testid="error-detail"] button')!;
    expect(button.textContent).toBe('复制错误');
    // jsdom: navigator.clipboard undefined, document.execCommand undefined → honest failure note
    await click(button);
    expect(button.textContent).toBe('复制失败');
  });

  it('hydrates TR5 flaky filter button and History tab without mismatch warnings', async () => {
    const errors: unknown[][] = [];
    const errorSpy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      errors.push(args);
    });
    const tr5Report: ViewerReport = {
      ...reportWith([
        specWith({ spec: 'flaky.flux-spec.ts', status: 'passed', tags: ['flaky'] }),
        specWith({ spec: 'steady.flux-spec.ts', status: 'passed', tags: [] }),
      ]),
      history: {
        window: 10,
        flakes: [
          {
            spec: 'flaky.flux-spec.ts',
            runs: 4,
            passed: 2,
            failed: 2,
            transitions: 3,
            flakeRate: 1,
            classification: 'flake',
            history: ['pass', 'fail', 'pass', 'fail'],
          },
        ],
        trend: {
          window: 10,
          runsAnalyzed: 4,
          direction: 'up',
          deltaRatio: 0.5,
          avgDurationMs: 150,
          minDurationMs: 100,
          maxDurationMs: 200,
          series: [
            { runId: 'r1', startedAt: '2026-11-28T01:00:00Z', durationMs: 100, passed: 2, failed: 0, total: 2 },
            { runId: 'r2', startedAt: '2026-11-28T02:00:00Z', durationMs: 200, passed: 1, failed: 1, total: 2 },
          ],
          failureTop: [{ spec: 'flaky.flux-spec.ts', failures: 2, runs: 4, failRate: 0.5 }],
        },
      },
    };

    const container = document.createElement('div');
    container.innerHTML = renderViewerMarkup(tr5Report);
    act(() => {
      hydrateRoot(container, <ReportViewerApp report={tr5Report} />);
    });
    const hydrationErrors = errors.filter((args) => String(args[0]).toLowerCase().includes('hydration'));
    expect(hydrationErrors).toEqual([]);

    const flakyBtn = container.querySelector('[data-testid="filter-flaky"]') as HTMLButtonElement | null;
    expect(flakyBtn).not.toBeNull();
    expect(flakyBtn!.disabled).toBe(false);
    expect(flakyBtn!.textContent).toContain('flaky (1)');

    await click(flakyBtn!);
    const filteredRows = container.querySelectorAll('[data-testid="spec-row"]');
    expect(filteredRows).toHaveLength(1);
    expect(filteredRows[0]!.getAttribute('data-spec')).toBe('flaky.flux-spec.ts');
    expect(window.location.hash).toContain('tag=flaky');

    // Toggle flaky filter off
    await click(flakyBtn!);
    expect(container.querySelectorAll('[data-testid="spec-row"]')).toHaveLength(2);

    // History tab trigger exists
    const historyTrigger = container.querySelector('[data-testid="tab-history"]');
    expect(historyTrigger).not.toBeNull();
    expect(historyTrigger!.textContent).toContain('历史');
    errorSpy.mockRestore();
  });
});

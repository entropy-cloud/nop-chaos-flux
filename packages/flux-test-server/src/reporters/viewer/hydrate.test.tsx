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
  it('renders TR6 semantic evidence card, replay divergences, replay link, and network lanes on a failed spec', async () => {
    const tr6Report = reportWith([
      specWith({
        spec: 'semantic-fail.flux-spec.ts',
        status: 'failed',
        durationMs: 55,
        error: { message: 'why-verdict mismatch' },
        tests: [
          {
            title: 'semantic case',
            status: 'failed',
            durationMs: 40,
            assertions: [
              {
                channel: 'expect',
                assertion: 'why',
                passed: false,
                expected: 'pass',
                actual: 'fail',
                semantic: {
                  cid: 'form-submit-btn',
                  why: {
                    verdict: 'fail',
                    confidence: 'high',
                    parts: [
                      { category: 'props', verdict: 'fail' },
                      { category: 'data', verdict: 'pass' },
                    ],
                    evidence: [{ type: 'prop', target: 'disabled', label: 'disabled=true' }],
                    screenshotTag: 'after-click',
                  },
                },
              },
              { channel: 'expectWeb', assertion: 'toBeVisible', passed: true, expected: 'visible' },
            ],
            commands: [],
          },
        ],
        network: [
          { method: 'GET', url: 'http://x/api/a', status: 200, mime: 'application/json' },
          { method: 'GET', url: 'http://x/api/b', status: 200, mime: 'application/json' },
          { method: 'POST', url: 'http://x/api/save', status: 500, mime: 'application/json' },
        ],
        replayUrl: 'http://127.0.0.1:45100/__flux_test__#/runs/run-1',
        replay: {
          steps: 6,
          divergences: [{ step: 2, path: 'form.total', expected: '9900', actual: '0' }],
          bundle: { keyframes: 3, cdpFrames: 0, degraded: 1 },
        },
      }),
    ]);

    const container = document.createElement('div');
    container.innerHTML = renderViewerMarkup(tr6Report);
    act(() => {
      hydrateRoot(container, <ReportViewerApp report={tr6Report} />);
    });
    // open the failed spec detail
    await click(container.querySelector('[data-spec="semantic-fail.flux-spec.ts"]')!);

    // semantic evidence card: verdict badge flips destructive on failure (the
    // "why did it fail" surface a black-box Cypress/Playwright report lacks)
    const card = container.querySelector('[data-testid="semantic-card"]');
    expect(card).not.toBeNull();
    expect(card!.textContent).toContain('cid: form-submit-btn');
    const verdict = container.querySelector('[data-testid="semantic-verdict"]');
    expect(verdict!.getAttribute('data-slot')).toBe('badge');
    expect(verdict!.className).toContain('destructive');
    expect(verdict!.textContent).toBe('fail');
    const parts = container.querySelector('[data-testid="semantic-parts"]');
    expect(parts!.textContent).toContain('props');
    expect(parts!.textContent).toContain('fail');
    const evidence = container.querySelector('[data-testid="semantic-evidence"]');
    expect(evidence!.textContent).toContain('disabled=true');
    // non-semantic assertion rows carry no card
    const rows = container.querySelectorAll('[data-testid="assertion-row"]');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.getAttribute('data-passed')).toBe('false');
    expect(rows[1]!.getAttribute('data-passed')).toBe('true');
    expect(rows[1]!.querySelector('[data-testid="semantic-card"]')).toBeNull();

    // replay panel: divergences table + console anchor link
    const replay = container.querySelector('[data-testid="replay-panel"]');
    expect(replay!.textContent).toContain('steps: 6');
    const divergences = container.querySelector('[data-testid="replay-divergences"]');
    expect(divergences!.textContent).toContain('form.total');
    expect(divergences!.textContent).toContain('9900');
    expect(divergences!.textContent).toContain('0');
    const link = container.querySelector('[data-testid="replay-link"]') as HTMLAnchorElement | null;
    expect(link!.href).toBe('http://127.0.0.1:45100/__flux_test__#/runs/run-1');

    // network lanes: GET 200 lane holds two entries, POST 500 lane one
    const lanes = container.querySelectorAll('[data-testid="network-lane"]');
    expect(lanes).toHaveLength(2);
    expect(lanes[0]!.getAttribute('data-lane')).toBe('GET 200');
    expect(lanes[0]!.textContent).toContain('2 条');
    expect(lanes[1]!.getAttribute('data-lane')).toBe('POST 500');
    expect(lanes[1]!.textContent).toContain('http://x/api/save');
  });

  it('renders the honest replay note (no console service) and empty-divergence replay copy', async () => {
    const tr6Report = reportWith([
      specWith({
        spec: 'noconsole-fail.flux-spec.ts',
        status: 'failed',
        durationMs: 20,
        error: { message: 'boom' },
        replayNote: 'replayUrl 缺席：本次运行无 console 服务承载（CLI 直跑），回放入口未生成',
        replay: { steps: 0, divergences: [] },
      }),
    ]);
    const container = document.createElement('div');
    container.innerHTML = renderViewerMarkup(tr6Report);
    act(() => {
      hydrateRoot(container, <ReportViewerApp report={tr6Report} />);
    });
    await click(container.querySelector('[data-spec="noconsole-fail.flux-spec.ts"]')!);
    const note = container.querySelector('[data-testid="replay-note"]');
    expect(note!.textContent).toContain('无 console 服务承载');
    expect(container.querySelector('[data-testid="replay-link"]')).toBeNull();
    const replay = container.querySelector('[data-testid="replay-panel"]');
    expect(replay!.textContent).toContain('回放未产生分歧点');
  });

  it('renders WT1 step-tree verdict badges, semantic-step fields, assertion binding, dropped, and degraded annotations', async () => {
    const wt1Report = reportWith([
      specWith({
        spec: 'wt1-steps.flux-spec.ts',
        status: 'failed',
        durationMs: 60,
        kernelAttach: { attached: true, gatewayConnected: true, dropped: 7 },
        tests: [
          {
            title: 'wt1 case',
            status: 'failed',
            durationMs: 45,
            assertions: [
              { channel: 'expect', assertion: 'visible', passed: false, expected: 'true', actual: 'false', commandSeq: 2 },
              { channel: 'expect', assertion: 'page-ok', passed: true },
            ],
            commands: [
              {
                id: 1,
                kind: 'action',
                summary: 'submit form',
                actionType: 'submit',
                nodeId: 'node-7',
                path: 'page/form',
                children: [{ id: 2, parentId: 1, kind: 'render', summary: 'render panel', status: 'fail', children: [] }],
              },
            ],
          },
        ],
      }),
      specWith({
        spec: 'wt1-degraded.flux-spec.ts',
        status: 'passed',
        durationMs: 10,
        kernelAttach: { attached: false, gatewayConnected: false, dropped: 0 },
      }),
    ]);
    const container = document.createElement('div');
    container.innerHTML = renderViewerMarkup(wt1Report);
    act(() => {
      hydrateRoot(container, <ReportViewerApp report={wt1Report} />);
    });
    await click(container.querySelector('[data-spec="wt1-steps.flux-spec.ts"]')!);
    // degraded annotation is attached-state honest (this spec is attached; dropped shown)
    const dropped = container.querySelector('[data-testid="dropped-badge"]');
    expect(dropped!.textContent).toContain('dropped 7');

    // switch to the commands tab
    await click(Array.from(container.querySelectorAll('[role="tab"]')).find((tab) => tab.textContent === '命令树')!);
    const nodes = container.querySelectorAll('[data-testid="command-node"]');
    expect(nodes).toHaveLength(2);
    // semantic-step fields render when present
    expect(nodes[0]!.textContent).toContain('submit');
    expect(nodes[0]!.textContent).toContain('node node-7');
    // node 1 unbound → neutral; node 2 fail badge in-tree (not only detail panel)
    expect(nodes[0]!.getAttribute('data-status')).toBe('neutral');
    expect(nodes[1]!.getAttribute('data-status')).toBe('fail');
    const statusBadges = nodes[1]!.querySelectorAll('[data-testid="command-status"]');
    expect(statusBadges).toHaveLength(1);
    expect(statusBadges[0]!.textContent).toBe('fail');
    // bound-assertion count badge + spec-level marker on unbound assertion rows
    expect(nodes[1]!.querySelector('[data-testid="command-assertion-count"]')).not.toBeNull();
    const assertionRows = container.querySelectorAll('[data-testid="assertion-row"]');
    expect(assertionRows).toHaveLength(2);
    expect(assertionRows[1]!.querySelector('[data-testid="spec-level-assertion"]')).not.toBeNull();
    expect(assertionRows[0]!.querySelector('[data-testid="spec-level-assertion"]')).toBeNull();

    // node detail opens the bound assertion with its semantic surface slot
    await click(nodes[1]!.querySelector('[data-testid="command-detail-toggle"]')!);
    const detail = container.querySelector('[data-testid="command-detail"]');
    expect(detail).not.toBeNull();
    expect(detail!.textContent).toContain('visible');

    // degraded spec honestly annotated when kernel never attached
    await click(container.querySelector('[data-spec="wt1-degraded.flux-spec.ts"]')!);
    const degraded = container.querySelector('[data-testid="kernel-degraded"]');
    expect(degraded).not.toBeNull();
    expect(degraded!.textContent).toContain('内核未附着');
  });
});

// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DEFAULT_HISTORY_PAGE_SIZE, DiagnosticsPage } from './history.js';
import type { FlakeApiResponse } from './flake-panel.js';

function jsonOk(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
}

function makeRuns(count: number) {
  return Array.from({ length: count }, (_, idx) => ({
    runId: `2026-12-01T00-00-${String(idx).padStart(3, '0')}Z-run`,
    startedAt: '2026-12-01T00:00:00Z',
    durationMs: 120,
    baseUrl: 'http://127.0.0.1:59998',
    passed: idx % 5 === 0 ? 0 : 1,
    failed: idx % 5 === 0 ? 1 : 0,
    total: 1,
    mode: 'spec' as const,
  }));
}

function installFetch(runDetail: unknown, runs: unknown[] = []): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes('/api/runs/')) return jsonOk(runDetail);
    if (url.includes('/api/runs')) return jsonOk({ runs });
    if (url.includes('/api/flakes')) return jsonOk({ window: 10, flakes: [], trend: { window: 10, runsAnalyzed: 0, direction: 'flat', deltaRatio: 0, avgDurationMs: 0, minDurationMs: 0, maxDurationMs: 0, series: [], failureTop: [] } } as unknown as FlakeApiResponse);
    return jsonOk({});
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const runDetail = {
  runId: '2026-11-29T10-00-00Z-abc',
  startedAt: '2026-11-29T10:00:00Z',
  baseUrl: 'http://127.0.0.1:59998',
  passed: 0,
  failed: 1,
  total: 1,
  exitCode: 1,
  results: [
    { spec: 'alpha.flux-spec.ts', status: 'failed', durationMs: 12, error: { message: 'boom' } },
  ],
};

describe('DiagnosticsPage hash-anchor cold start (TR6 behavior-level)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('opens the anchored run detail on cold start (#/runs/<runId> renders the run, not just a link)', async () => {
    const fetchMock = installFetch(runDetail);
    const container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      createRoot(container).render(<DiagnosticsPage initialRunId="2026-11-29T10-00-00Z-abc" />);
    });
    // the anchor bootstrap fetched the run detail endpoint and rendered it
    const detailCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/runs/2026-11-29T10-00-00Z-abc'));
    expect(detailCall).toBeDefined();
    expect(container.textContent).toContain('2026-11-29T10-00-00Z-abc');
    expect(container.textContent).toContain('alpha.flux-spec.ts');
    expect(container.textContent).toContain('failed');
  });

  it('does not fetch any run detail on cold start without an anchor', async () => {
    const fetchMock = installFetch(runDetail);
    const container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      createRoot(container).render(<DiagnosticsPage />);
    });
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/runs/'))).toBe(false);
    expect(container.textContent).not.toContain('alpha.flux-spec.ts');
    // Empty history must not mount a dead ScrollArea or pagination bar
    expect(container.querySelector('[data-testid="history-list-scroll"]')).toBeNull();
    expect(container.querySelector('[data-testid="history-pagination"]')).toBeNull();
  });

  it('paginates 200 history runs at 20/page, supports next/prev navigation and page-size changes', async () => {
    installFetch(runDetail, makeRuns(200));
    const container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      createRoot(container).render(<DiagnosticsPage />);
    });

    const rows = () => container.querySelectorAll('[data-testid="history-run-row"]');
    const range = () => container.querySelector('[data-testid="history-pagination-range"]')?.textContent;
    const indicator = () => container.querySelector('[data-testid="history-page-indicator"]')?.textContent;
    const prevBtn = () => container.querySelector<HTMLButtonElement>('[data-testid="history-page-prev"]')!;
    const nextBtn = () => container.querySelector<HTMLButtonElement>('[data-testid="history-page-next"]')!;

    expect(DEFAULT_HISTORY_PAGE_SIZE).toBe(20);
    expect(rows()).toHaveLength(20);
    expect(range()).toBe('1–20 / 200');
    expect(indicator()).toBe('1/10');
    expect(prevBtn().disabled).toBe(true);
    expect(nextBtn().disabled).toBe(false);
    expect(rows()[0]!.textContent).toContain('000Z-run');

    await act(async () => {
      nextBtn().click();
    });
    expect(rows()).toHaveLength(20);
    expect(range()).toBe('21–40 / 200');
    expect(indicator()).toBe('2/10');
    expect(prevBtn().disabled).toBe(false);
    expect(rows()[0]!.textContent).toContain('020Z-run');

    const sizeSelect = container.querySelector<HTMLSelectElement>('[data-testid="history-page-size"]')!;
    await act(async () => {
      sizeSelect.value = '30';
      sizeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(rows()).toHaveLength(30);
    expect(range()).toBe('1–30 / 200');
    expect(indicator()).toBe('1/7');
  });
});

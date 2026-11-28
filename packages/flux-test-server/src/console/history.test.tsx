// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DiagnosticsPage } from './history.js';
import type { FlakeApiResponse } from './flake-panel.js';

function jsonOk(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
}

function installFetch(runDetail: unknown): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes('/api/runs/')) return jsonOk(runDetail);
    if (url.includes('/api/runs')) return jsonOk({ runs: [] });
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
  });
});

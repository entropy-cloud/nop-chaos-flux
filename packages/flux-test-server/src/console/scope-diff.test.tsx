// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ScopeDiffPanel } from './scope-diff.js';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

function jsonOk(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
}

async function mount(runId: string, spec: string): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    createRoot(container).render(<ScopeDiffPanel runId={runId} spec={spec} />);
  });
  return container;
}

const sessionPayload = {
  version: 1,
  redaction: 'in-page',
  session: {
    version: 1,
    meta: {},
    clock: {},
    anchors: [],
    checkpoints: [
      { step: 5, pathHashes: { 'user.name': 'h1', 'form.status': 'h1' } },
      { step: 10, pathHashes: { 'user.name': 'h2', 'items[0]': 'h1' } },
      { step: 15, pathHashes: { 'items[0]': 'h1' } },
    ],
    inputs: [],
    envFrames: [],
    logs: [],
  },
  frames: [],
};

describe('WT6 console scope diff panel (batch form over artifacts HTTP)', () => {
  it('pulls <base>.session.json from the run artifacts endpoint and renders CheckpointTransition list', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      expect(url).toBe('/__flux_test__/api/runs/run-1/artifacts/alpha.session.json');
      return jsonOk(sessionPayload);
    });
    vi.stubGlobal('fetch', fetchMock);
    const container = await mount('run-1', 'alpha.flux-spec.ts');
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    const transitions = container.querySelectorAll('[data-testid="scope-diff-transition"]');
    expect(transitions).toHaveLength(2);
    expect(transitions[0]?.textContent).toContain('step 5 → 10');
    expect(transitions[0]?.textContent).toContain('user.name:changed');
    expect(transitions[0]?.textContent).toContain('items[0]:added');
    expect(transitions[0]?.textContent).toContain('form.status:removed');
    expect(transitions[1]?.textContent).toContain('step 10 → 15');
    expect(transitions[1]?.textContent).toContain('user.name:removed');
  });

  it('degrades honestly when the artifact is missing (404 → explicit empty-state text)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
    const container = await mount('run-2', 'beta.flux-spec.ts');
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    const missing = container.querySelector('[data-testid="scope-diff-missing"]');
    expect(missing).not.toBeNull();
    expect(missing?.textContent).toContain('session.json 缺失');
    expect(container.querySelector('[data-testid="scope-diff-transitions"]')).toBeNull();
  });

  it('degrades honestly when session.json carries no checkpoints', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonOk({ ...sessionPayload, session: { ...sessionPayload.session, checkpoints: [] } })));
    const container = await mount('run-3', 'gamma.flux-spec.ts');
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(container.querySelector('[data-testid="scope-diff-missing"]')?.textContent).toContain('无 checkpoint');
  });

  it('surfaces parse/network failures as explicit error state', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<not-json', { status: 200 })));
    const container = await mount('run-4', 'delta.flux-spec.ts');
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(container.querySelector('[data-testid="scope-diff-error"]')?.textContent).toContain('session.json');
  });
});

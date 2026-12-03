// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { SpecDetail } from './spec-panels.js';
import { CommandTree } from './command-tree-panel.js';
import { revisionChanges } from './trace-viewer.js';
import type { ViewerNetworkEntry, ViewerSpec, ViewerTraceCheckpoint } from './types.js';

// happy-dom lacks Element.getAnimations (base-ui ScrollArea animation probe);
// mirrors dom-replay.test.tsx.
Element.prototype.getAnimations ??= () => [];

// WT11 forensics surfaces: network body/headers (masked), command payload/
// result forensics, kernelEventId command→trace jump, probe snapshot panel,
// revision-level scope diff readings. All pass/fail assertions are DOM reads.

const mountedRoots: Root[] = [];

afterEach(async () => {
  while (mountedRoots.length > 0) {
    const root = mountedRoots.pop()!;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

async function mount(element: React.ReactElement): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  await act(async () => {
    root.render(element);
  });
  return container;
}

function baseSpec(overrides: Partial<ViewerSpec> = {}): ViewerSpec {
  return {
    spec: 'demo-forensics.flux-spec.ts',
    status: 'failed',
    durationMs: 500,
    tests: [
      {
        title: 'case 1',
        status: 'failed',
        durationMs: 400,
        assertions: [],
        commands: [],
      },
    ],
    tags: [],
    console: [],
    network: [],
    missingArtifacts: [],
    ...overrides,
  };
}

const forensicsNetworkEntry: ViewerNetworkEntry = {
  method: 'POST',
  url: 'http://x/api/submit',
  status: 500,
  mime: 'application/json',
  postData: '{"user":"abc"}',
  requestHeaders: { Authorization: '<masked:23>', 'Content-Type': 'application/json' },
  responseHeaders: { 'set-cookie': '<masked:7>' },
  maskedHeaders: ['Authorization', 'set-cookie'],
};

describe('WT11 network forensics presentation', () => {
  it('expands a network row into body + grouped headers with masked markers', async () => {
    const container = await mount(<SpecDetail spec={baseSpec({ network: [forensicsNetworkEntry] })} />);
    await act(async () => {
      container.querySelector<HTMLElement>('[data-testid="detail-tab-network"]')?.click();
    });
    const toggle = container.querySelector<HTMLElement>('[data-testid="network-row-toggle"]');
    expect(toggle).not.toBeNull();
    await act(async () => {
      toggle!.click();
    });
    const detail = container.querySelector<HTMLElement>('[data-testid="network-row-detail"]');
    expect(detail).not.toBeNull();
    expect(container.querySelector<HTMLElement>('[data-testid="network-row-post-body"]')?.textContent).toBe('{"user":"abc"}');
    expect(container.querySelector<HTMLElement>('[data-testid="network-row-request-headers"]')).not.toBeNull();
    expect(container.querySelector<HTMLElement>('[data-testid="network-row-response-headers"]')).not.toBeNull();
    const maskedRows = container.querySelectorAll('[data-testid="network-row-header-row"][data-masked="true"]');
    expect(maskedRows).toHaveLength(2);
    expect(container.querySelector<HTMLElement>('[data-testid="network-row-header-masked"]')).not.toBeNull();
  });

  it('thin TR2 entries disclose the honest absent forensics state', async () => {
    const thin: ViewerNetworkEntry = { method: 'GET', url: 'http://x/', status: 200, mime: 'text/html' };
    const container = await mount(<SpecDetail spec={baseSpec({ network: [thin] })} />);
    await act(async () => {
      container.querySelector<HTMLElement>('[data-testid="detail-tab-network"]')?.click();
    });
    await act(async () => {
      container.querySelector<HTMLElement>('[data-testid="network-row-toggle"]')!.click();
    });
    expect(container.querySelector<HTMLElement>('[data-testid="network-row-detail-absent"]')?.textContent).toContain('无 body/headers 取证');
  });
});

describe('WT11 command forensics + kernelEventId jump', () => {
  const commands = [
    {
      id: 101,
      kind: 'action',
      summary: 'click 提交订单',
      detail: 'nodeId=btn-submit | path=page.cart',
      result: '{"payStatus":"failed"}',
      status: 'pass' as const,
      children: [],
    },
  ];

  it('forensics toggle reveals input payload and result blocks', async () => {
    const container = await mount(<CommandTree nodes={commands} />);
    expect(container.querySelector('[data-testid="command-forensics"]')).toBeNull();
    await act(async () => {
      container.querySelector<HTMLElement>('[data-testid="command-forensics-toggle"]')!.click();
    });
    expect(container.querySelector<HTMLElement>('[data-testid="command-forensics-detail"]')?.textContent).toContain('nodeId=btn-submit');
    expect(container.querySelector<HTMLElement>('[data-testid="command-forensics-result-body"]')?.textContent).toContain('payStatus');
    expect(container.querySelector('[data-testid="command-forensics-truncated"]')).toBeNull();
  });

  it('trace jump renders only for kernelEventId-matched nodes and invokes the callback', async () => {
    const onJump = vi.fn();
    const container = await mount(<CommandTree nodes={commands} traceKernelEventIds={new Set([101])} onJumpToTrace={onJump} />);
    const jump = container.querySelector<HTMLElement>('[data-testid="command-trace-jump"]');
    expect(jump).not.toBeNull();
    await act(async () => {
      jump!.click();
    });
    expect(onJump).toHaveBeenCalledWith(101);
    const unmatched = await mount(<CommandTree nodes={commands} traceKernelEventIds={new Set([999])} onJumpToTrace={onJump} />);
    expect(unmatched.querySelector('[data-testid="command-trace-jump"]')).toBeNull();
  });
});

describe('WT11 probe snapshot panel', () => {
  it('absent snapshot renders the honest absent note', async () => {
    const container = await mount(<SpecDetail spec={baseSpec()} />);
    await act(async () => {
      container.querySelector<HTMLElement>('[data-testid="detail-tab-probe"]')?.click();
    });
    expect(container.querySelector<HTMLElement>('[data-testid="probe-snapshot-absent"]')).not.toBeNull();
  });

  it('renders reactions table + why cards from the snapshot entries', async () => {
    const snapshot = [
      { method: 'reactions', state: 'ok' as const, result: { probe: 'reactions', result: { reactions: [{ id: 'r1', scopeId: 's1', fireCount: 3, disposed: false }] } } },
      { method: 'why', params: { cid: 42 }, state: 'ok' as const, result: { probe: 'why', cid: 42, result: { verdict: 'mismatch', confidence: 'high', parts: [], evidence: [] } } },
      { method: 'dependencyImpact', params: { path: 'page.result' }, state: 'error' as const, error: 'kernel-not-attached' },
    ];
    const container = await mount(<SpecDetail spec={baseSpec({ probeSnapshot: snapshot })} />);
    await act(async () => {
      container.querySelector<HTMLElement>('[data-testid="detail-tab-probe"]')?.click();
    });
    expect(container.querySelectorAll('[data-testid="probe-snapshot-card"]')).toHaveLength(3);
    expect(container.querySelector<HTMLElement>('[data-testid="probe-snapshot-reactions-row"]')?.textContent).toContain('r1');
    expect(container.querySelector<HTMLElement>('[data-testid="probe-snapshot-body"]')?.textContent).toContain('mismatch');
    expect(container.querySelector<HTMLElement>('[data-testid="probe-snapshot-error"]')?.textContent).toContain('kernel-not-attached');
  });
});

describe('WT11 revision-level scope diff readings', () => {
  it('pairs adjacent checkpoint revisions into from→to readings (honest empty when absent)', () => {
    const checkpoints: ViewerTraceCheckpoint[] = [
      { step: 1, revisions: { 'page.cart': 1, 'page.order': 3 } },
      { step: 5, revisions: { 'page.cart': 1, 'page.order': 4, 'page.result': 1 } },
    ];
    expect(revisionChanges(checkpoints, 1, 5)).toEqual([
      { path: 'page.order', from: 3, to: 4 },
      { path: 'page.result', from: 0, to: 1 },
    ]);
    expect(revisionChanges([{ step: 1 }], 1, 5)).toEqual([]);
  });

  it('trace panel renders revision readings when checkpoints carry revisions', async () => {
    const container = await mount(
      <SpecDetail
        spec={baseSpec({
          trace: {
            origin: 0,
            anchors: [{ seq: 1, at: 10, kind: 'action', summary: 'click', kernelEventId: 101 }],
            checkpoints: [
              { step: 1, revisions: { 'page.order': 3 } },
              { step: 5, revisions: { 'page.order': 4 } },
            ],
            inputs: [],
            frames: [],
          },
        })}
      />,
    );
    await act(async () => {
      container.querySelector<HTMLElement>('[data-testid="detail-tab-trace"]')?.click();
    });
    const transition = container.querySelector<HTMLElement>('[data-testid="trace-scope-diff-transition"]');
    expect(transition).not.toBeNull();
    expect(container.querySelector<HTMLElement>('[data-testid="trace-scope-diff-revisions"]')?.textContent).toContain('page.order 3→4');
  });
});

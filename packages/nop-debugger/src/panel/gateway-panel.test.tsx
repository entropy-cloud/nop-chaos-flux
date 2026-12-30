import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TimelineTab } from './timeline-tab.js';
import type { NopDebuggerGatewayApi, NopDebuggerGatewaySnapshot } from '../types.js';
import type { NopDebugEvent } from '../types.js';

function makeEvent(overrides: Partial<NopDebugEvent> = {}): NopDebugEvent {
  return {
    id: 1,
    sessionId: 'session-test',
    timestamp: 100,
    kind: 'action:start',
    group: 'action',
    level: 'info',
    source: 'test',
    summary: 'submit form',
    interactionId: 'it-1',
    ...overrides,
  };
}

function makeGateway(overrides: Partial<NopDebuggerGatewaySnapshot> = {}): NopDebuggerGatewayApi & {
  snapshotState: NopDebuggerGatewaySnapshot;
  resolves: Array<{ eventId: string; action: string; extra?: unknown }>;
  spansQuery: ReturnType<typeof vi.fn>;
} {
  const snapshotState: NopDebuggerGatewaySnapshot = {
    state: 'connected',
    sessionId: 'gw-1',
    recording: { availability: { available: false, reason: 'not-connected' }, recordingSessionId: null, lastSealedRecordingSessionId: null },
    diagUpload: null,
    frames: [
      {
        eventId: 'e-1',
        phase: 'before:handler',
        service: 'user/query',
        requestId: 'r-1',
        interactionId: 'it-1',
        timeoutMs: 3000,
        args: { id: 7 },
      },
    ],
    degraded: [{ eventId: 'e-1', reason: 'timeout', detail: 'slow operator', at: 1 }],
    pendingUploads: 0,
    uploadedCount: 0,
    droppedCount: 0,
    mirrorFailures: 0,
    connectFailures: 0,
    lastError: null,
    ...overrides,
  };
  const resolves: Array<{ eventId: string; action: string; extra?: unknown }> = [];
  const listeners = new Set<() => void>();
  const api = {
    snapshotState,
    resolves,
    spansQuery: vi.fn().mockResolvedValue({
      spans: [
        { spanId: 'sp-1', interactionId: 'it-1', service: 'gateway', durationMs: 10 },
        { spanId: 'sp-2', interactionId: 'it-1', service: 'user-service', durationMs: 40 },
      ],
      droppedSpanCount: 1,
    }),
    snapshot() {
      return api.snapshotState;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async connect() {},
    async detach() {},
    intercept: {
      async register() {},
      async resolve(eventId: string, action: 'continue' | 'modify' | 'shortCircuit', extra?: unknown) {
        resolves.push({ eventId, action, extra });
      },
    },
    baseline: {
      async get() {
        return null;
      },
      async put() {},
    },
    async auditQuery() {
      return {
        entries: [{ eventId: 'e-1', service: 'user/query', action: 'continue', at: 1 }],
        droppedAuditCount: 4,
      };
    },
    upload() {},
    onUploaded() {
      return () => {};
    },
  } as never as NopDebuggerGatewayApi & {
    snapshotState: NopDebuggerGatewaySnapshot;
    resolves: Array<{ eventId: string; action: string; extra?: unknown }>;
    spansQuery: ReturnType<typeof vi.fn>;
  };
  return api;
}

function renderTimeline(gateway: NopDebuggerGatewayApi | undefined, events: NopDebugEvent[] = [makeEvent()]) {
  function Harness() {
    const [expandedId, setExpandedId] = useState<number | null>(null);
    return (
      <TimelineTab
      filters={['render', 'action', 'api', 'compile', 'notify', 'error']}
      searchText=""
      setSearchText={() => {}}
      submitSearch={() => {}}
      searchHistory={[]}
      applySearchHistory={() => {}}
      errorsOnly={false}
      toggleErrorsOnly={() => {}}
      filterLabels={{
        assertion: 'assertion',
        render: 'render',
        action: 'action',
        api: 'api',
        compile: 'compile',
        notify: 'notify',
        error: 'error',
        node: 'node',
      }}
      toggleFilter={() => {}}
      errorGroups={[]}
      errorGroupExpanded={null}
      setErrorGroupExpanded={() => {}}
      activeTimelineEvents={events}
      expandedId={expandedId}
      setExpandedId={setExpandedId}
      gateway={gateway}
    />
    );
  }
  return render(<Harness />);
}

afterEach(() => {
  cleanup();
});

describe('gateway panel UI', () => {
  it('renders intercept frames with service/phase/requestId/timeoutMs and degraded marker', () => {
    const gateway = makeGateway();
    renderTimeline(gateway);
    expect(screen.getByTestId('ndbg-gateway-intercept')).toBeTruthy();
    expect(screen.getByTestId('ndbg-gateway-frame-service').textContent).toBe('user/query');
    expect(screen.getByTestId('ndbg-gateway-frame').textContent).toContain('before:handler');
    expect(screen.getByTestId('ndbg-gateway-frame').textContent).toContain('r-1');
    expect(screen.getByTestId('ndbg-gateway-frame').textContent).toContain('3000ms');
    expect(screen.getByTestId('ndbg-gateway-frame').textContent).toContain('degraded');
    expect(screen.getByTestId('ndbg-gateway-degraded').textContent).toContain('timeout');
  });

  it('renders nothing when the gateway is disconnected (no dead UI)', () => {
    const gateway = makeGateway({ state: 'disconnected', sessionId: null, frames: [], degraded: [] });
    const { container } = renderTimeline(gateway);
    expect(screen.queryByTestId('ndbg-gateway-intercept')).toBeNull();
    expect(container.textContent).not.toContain('gateway intercept frames');
  });

  it('sends continue resolve payload through the gateway api', async () => {
    const gateway = makeGateway();
    renderTimeline(gateway);
    fireEvent.click(screen.getByTestId('ndbg-gateway-continue-e-1'));
    await waitFor(() => {
      expect(gateway.resolves.length).toBe(1);
    });
    expect(gateway.resolves[0]).toMatchObject({ eventId: 'e-1', action: 'continue' });
  });

  it('sends modify resolve with parsed JSON patch and shortCircuit with response', async () => {
    const gateway = makeGateway();
    renderTimeline(gateway);
    fireEvent.change(screen.getByTestId('ndbg-gateway-patch-e-1'), {
      target: { value: '[{"op":"replace","path":"/id","value":8}]' },
    });
    fireEvent.click(screen.getByTestId('ndbg-gateway-modify-e-1'));
    await waitFor(() => {
      expect(gateway.resolves.length).toBe(1);
    });
    expect(gateway.resolves[0]).toMatchObject({
      eventId: 'e-1',
      action: 'modify',
      extra: { patch: [{ op: 'replace', path: '/id', value: 8 }] },
    });

    fireEvent.change(screen.getByTestId('ndbg-gateway-response-e-1'), {
      target: { value: '{"blocked":true}' },
    });
    fireEvent.click(screen.getByTestId('ndbg-gateway-shortcircuit-e-1'));
    await waitFor(() => {
      expect(gateway.resolves.length).toBe(2);
    });
    expect(gateway.resolves[1]).toMatchObject({
      eventId: 'e-1',
      action: 'shortCircuit',
      extra: { response: { blocked: true } },
    });
  });

  it('audit query shows entries and droppedAuditCount', async () => {
    const gateway = makeGateway();
    renderTimeline(gateway);
    fireEvent.click(screen.getByTestId('ndbg-gateway-audit'));
    await waitFor(() => {
      expect(screen.getByTestId('ndbg-gateway-audit-result')).toBeTruthy();
    });
    expect(screen.getByTestId('ndbg-gateway-dropped-audit').textContent).toBe('4');
    expect(screen.getByTestId('ndbg-gateway-audit-result').textContent).toContain('e-1');
  });

  it('renders dual-lane gateway spans next to the expanded frontend entry', async () => {
    const gateway = makeGateway();
    renderTimeline(gateway);
    fireEvent.click(screen.getByText('submit form'));
    await waitFor(() => {
      expect(screen.getByTestId('ndbg-gateway-lanes')).toBeTruthy();
    });
    const laneText = screen.getByTestId('ndbg-gateway-lanes').textContent;
    expect(laneText).toContain('gateway');
    expect(laneText).toContain('user-service');
    expect(laneText).toContain('40ms');
    expect(screen.getByTestId('ndbg-gateway-dropped-spans').textContent).toContain('1 span(s) dropped');
    expect(gateway.spansQuery).toHaveBeenCalledWith('it-1');
  });

  it('hides the lane section when the gateway is disconnected', () => {
    const gateway = makeGateway({ state: 'disconnected', sessionId: null, frames: [], degraded: [] });
    renderTimeline(gateway);
    fireEvent.click(screen.getByText('submit form'));
    expect(screen.queryByTestId('ndbg-gateway-lanes')).toBeNull();
  });
});

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GatewayFailureAttribution } from './gateway-failure-attribution.js';
import { GatewaySpanLanes } from './gateway-lanes.js';
import type { CorrelateSpansQueryResult } from '../protocol/types.js';
import type { NopDebuggerGatewayApi } from '../types.js';

afterEach(() => {
  cleanup();
});

function fakeGateway(spans: unknown[] | null, error?: Error): NopDebuggerGatewayApi {
  const listeners = new Set<() => void>();
  const snapshot = { state: 'connected' } as never; // 稳定引用（useSyncExternalStore getSnapshot 契约）
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    snapshot() {
      return snapshot;
    },
    spansQuery: vi.fn(() => {
      if (error) return Promise.reject(error);
      return Promise.resolve({
        spans: (spans ?? []) as CorrelateSpansQueryResult['spans'],
        droppedSpanCount: 0,
      } as CorrelateSpansQueryResult);
    }),
  } as unknown as NopDebuggerGatewayApi;
}

const baseSpan = {
  spanId: 'sp-1',
  interactionId: 'it-1',
  service: 'RecMaster__get',
  durationMs: 12,
};

describe('GatewayFailureAttribution（plan 2608 FT5.2）', () => {
  it('renders server attribution with error summary', async () => {
    render(
      <GatewayFailureAttribution
        gateway={fakeGateway([{ ...baseSpan, errorSummary: 'biz exploded' }])}
        interactionId="it-1"
      />,
    );
    await waitFor(() => expect(screen.getByTestId('ndbg-gateway-attribution')).toBeTruthy());
    expect(screen.getByText('RecMaster__get')).toBeTruthy();
    expect(screen.getByText('biz exploded')).toBeTruthy();
    expect(screen.getByText('error')).toBeTruthy();
  });

  it('renders ok marker when span has no error summary', async () => {
    render(
      <GatewayFailureAttribution gateway={fakeGateway([baseSpan])} interactionId="it-1" />,
    );
    await waitFor(() => expect(screen.getByTestId('ndbg-gateway-attribution')).toBeTruthy());
    expect(screen.getByText('ok')).toBeTruthy();
  });

  it('renders nothing when spansQuery fails（静默降级）', async () => {
    const { container } = render(
      <GatewayFailureAttribution
        gateway={fakeGateway(null, new Error('rpc down'))}
        interactionId="it-1"
      />,
    );
    await waitFor(() => {
      expect((screen.queryByTestId('ndbg-gateway-attribution')) === null).toBe(true);
    });
    expect(container.textContent).toBe('');
  });
});

describe('GatewaySpanLanes 互跳（plan 2608 FT1.2）', () => {
  it('span row click invokes onSpanClick（高亮宿主事件回调）', async () => {
    const onSpanClick = vi.fn();
    render(
      <GatewaySpanLanes gateway={fakeGateway([baseSpan])} interactionId="it-1" onSpanClick={onSpanClick} />,
    );
    await waitFor(() => expect(screen.getByTestId('ndbg-gateway-span')).toBeTruthy());
    fireEvent.click(screen.getByTestId('ndbg-gateway-span'));
    expect(onSpanClick).toHaveBeenCalledTimes(1);
  });
});

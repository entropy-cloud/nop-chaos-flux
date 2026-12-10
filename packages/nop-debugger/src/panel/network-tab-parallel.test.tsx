import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { NetworkTab } from './network-tab.js';
import type { MergedRequest } from './event-groups.js';
import type { NopDebugEvent } from '../types-events.js';

afterEach(() => {
  cleanup();
});

function makeRequest(key: string, instanceId: string, status: MergedRequest['status'],
                    attempt: number, timestamp: number): MergedRequest {
  const startEvent = { id: timestamp * 10, kind: 'api:start', timestamp, attempt } as unknown as NopDebugEvent;
  const endEvent = status === 'pending'
    ? undefined
    : ({ id: timestamp * 10 + 1, kind: 'api:end', timestamp, attempt, level: status === 'failed' ? 'error' : 'info' } as unknown as NopDebugEvent);
  return {
    key: instanceId,
    requestKey: key,
    requestInstanceId: instanceId,
    startEvent,
    endEvent,
    status,
    durationMs: status === 'pending' ? undefined : 10,
    summary: key,
  };
}

describe('NetworkTab 并行分支折叠（plan 2608 FT5.1）', () => {
  it('aggregates same-operation multiple requests into a collapsed group row', () => {
    const merged = [
      makeRequest('save', 'inst-1', 'completed', 1, 1000),
      makeRequest('save', 'inst-2', 'failed', 2, 1100),
      makeRequest('other', 'inst-3', 'completed', 3, 1200),
    ];
    render(<NetworkTab mergedRequests={merged} networkExpandedKey={null} setNetworkExpandedKey={() => {}} />);

    const group = screen.getByTestId('ndbg-parallel-group');
    expect(group.textContent).toContain('parallel ×2');
    expect(group.textContent).toContain('attempt 1..2');
    // 单请求不折叠：other 无 parallel 行
    expect(screen.getAllByTestId('ndbg-parallel-group').length).toBe(1);
  });

  it('expands group to per-instance details on toggle', () => {
    const merged = [
      makeRequest('save', 'inst-1', 'completed', 1, 1000),
      makeRequest('save', 'inst-2', 'failed', 2, 1100),
    ];
    render(<NetworkTab mergedRequests={merged} networkExpandedKey={null} setNetworkExpandedKey={() => {}} />);

    expect(screen.queryByText('inst-1')).toBeNull();
    fireEvent.click(screen.getByText('parallel ×2'));
    expect(screen.getByText('inst-1')).toBeTruthy();
    expect(screen.getByText('inst-2')).toBeTruthy();
  });
});

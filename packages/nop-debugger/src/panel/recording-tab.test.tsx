import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RecordingTab } from './recording-tab.js';
import type { NopDebuggerGatewayApi } from '../gateway-controller.js';

function fakeGateway(snapshotOverrides?: { recording?: { availability: { available: boolean; reason?: string; detail?: string }; recordingSessionId: string | null } }): NopDebuggerGatewayApi {
  const snapshot = {
    state: 'connected' as const,
    sessionId: 'gw-1',
    recording: {
      availability: { available: false as const, reason: 'capability-missing' as const, detail: 'not echoed' },
      recordingSessionId: null,
    },
    frames: [],
    degraded: [],
    diagUpload: null,
    pendingUploads: 0,
    uploadedCount: 0,
    droppedCount: 0,
    mirrorFailures: 0,
    connectFailures: 0,
    lastError: null,
    ...snapshotOverrides,
  };
  return {
    snapshot: () => snapshot,
    subscribe: () => () => undefined,
    connect: async () => ({ sessionId: 'gw-1' }),
    detach: async () => undefined,
    intercept: { register: async () => undefined, resolve: async () => undefined },
    baseline: { get: async () => null, put: async () => undefined },
    auditQuery: async () => ({}) as never,
    spansQuery: async () => ({}) as never,
    recording: {
      availability: () => snapshot.recording.availability,
      start: async () => ({ available: false, reason: 'capability-missing' }),
      status: async () => ({ available: false, reason: 'capability-missing' }),
      mark: async () => ({ available: false, reason: 'capability-missing' }),
      stop: async () => ({ available: false, reason: 'capability-missing' }),
      abort: async () => ({ available: false, reason: 'capability-missing' }),
      export: async () => ({ available: false, reason: 'capability-missing' }),
    },
    upload: () => undefined,
    uploadDiagnosticBundle: () => undefined,
    shareDiagnostics: () => undefined,
    onUploaded: () => () => undefined,
  } as unknown as NopDebuggerGatewayApi;
}

describe('RecordingTab (R2.1, plan 2715)', () => {
  it('renders explicit unavailability with the reason when capability missing', () => {
    render(<RecordingTab gateway={fakeGateway()} />);
    const availability = screen.getByTestId('recording-availability');
    expect(availability.textContent).toContain('不可用');
    expect(availability.textContent).toContain('recording.v1');
    const start = screen.getByTestId('recording-start') as HTMLButtonElement;
    expect(start.disabled).toBe(true);
  });

  it('enables actions when a recording session is active', () => {
    render(
      <RecordingTab
        gateway={fakeGateway({
          recording: {
            availability: { available: true },
            recordingSessionId: 'rec-9',
          },
        })}
      />,
    );
    expect(screen.getByTestId('recording-session').textContent).toContain('rec-9');
    expect((screen.getByTestId('recording-stop') as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId('recording-start') as HTMLButtonElement).disabled).toBe(true);
  });

  it('renders the not-configured state without a gateway', () => {
    render(<RecordingTab />);
    expect(screen.getByTestId('recording-availability').textContent).toContain('网关未配置');
  });
});

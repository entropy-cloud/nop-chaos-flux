import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RecordingTab, describeReplayResult, extractBundleDir, readPageToken } from './recording-tab.js';
import type { NopDebuggerGatewayApi } from '../gateway-controller.js';

function fakeGateway(
  snapshotOverrides?: {
    recording?: {
      availability: { available: boolean; reason?: string; detail?: string };
      recordingSessionId: string | null;
      lastSealedRecordingSessionId?: string | null;
    };
  },
  recordingOverrides?: Partial<NonNullable<NopDebuggerGatewayApi['recording']>>,
): NopDebuggerGatewayApi {
  const snapshot = {
    state: 'connected' as const,
    sessionId: 'gw-1',
    recording: {
      availability: { available: false as const, reason: 'capability-missing' as const, detail: 'not echoed' },
      recordingSessionId: null,
      lastSealedRecordingSessionId: null,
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
      ...recordingOverrides,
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

describe('RecordingTab R5.1 (plan 2729): export→replay entry + capture gaps', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    sessionStorage.clear();
    localStorage.clear();
  });

  function sealedGateway(): NopDebuggerGatewayApi {
    return fakeGateway(
      {
        recording: {
          availability: { available: true },
          recordingSessionId: null,
          lastSealedRecordingSessionId: 'rec-1',
        },
      },
      {
        status: async () => ({
          available: true,
          result: {
            recordingSessionId: 'rec-1',
            state: 'SEALED',
            currentSeq: 7,
            entryCount: 7,
            droppedCount: 2,
            activeRequestCount: 0,
            limitWarning: false,
            truncated: false,
            createdAt: 1,
            sealedAt: 2,
          },
        }),
        // 服务端真实键（RecordingBundleExporter.java:133）——回归锚点：旧实现只认
        // bundleDir，导致 export 服务端成功但面板无 bundle-dir → spec 重试 → session-not-found。
        export: async () => ({ available: true, result: { format: 'dir-ref', bundleDirRef: '/tmp/flux-bundles/rec-1', bundleId: 'b-1' } }),
      },
    );
  }

  it('shows bundleDir with copy + replay buttons after export', async () => {
    render(<RecordingTab gateway={sealedGateway()} />);
    fireEvent.click(screen.getByTestId('recording-export'));
    const dir = await screen.findByTestId('recording-bundle-dir');
    expect(dir.textContent).toContain('/tmp/flux-bundles/rec-1');
    expect(screen.getByTestId('recording-bundle-copy')).toBeTruthy();
    expect(screen.getByTestId('recording-replay')).toBeTruthy();
  });

  it('replays via page GraphQL with Bearer token and shows allMatched/stepCount (String result)', async () => {
    sessionStorage.setItem('auth:v2', JSON.stringify({ state: { tokens: { accessToken: 'tok-1' } } }));
    const fetchMock = vi.fn().mockResolvedValue({
      json: async () => ({ data: { ReplayDriver__replay: 'allMatched=true, stepCount=3' } }),
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<RecordingTab gateway={sealedGateway()} />);
    fireEvent.click(screen.getByTestId('recording-export'));
    fireEvent.click(await screen.findByTestId('recording-replay'));
    const result = await screen.findByTestId('recording-replay-result');
    expect(result.textContent).toContain('allMatched=true');
    expect(result.textContent).toContain('stepCount=3');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:3000/graphql');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok-1');
    expect(String(init.body)).toContain('ReplayDriver__replay(bundleDir:\\"/tmp/flux-bundles/rec-1\\")');
  });

  it('parses JSON-object replay results and GraphQL errors tolerantly', () => {
    expect(describeReplayResult({ data: { ReplayDriver__replay: { allMatched: true, stepCount: 4 } } })).toContain('stepCount=4');
    expect(describeReplayResult({ data: { ReplayDriver__replay: '{"allMatched":false,"stepCount":1}' } })).toContain('allMatched=false');
    expect(describeReplayResult({ errors: [{ message: 'bundle missing' }] })).toContain('bundle missing');
  });

  it('renders record.status capture gaps with static limit copy', async () => {
    render(<RecordingTab gateway={sealedGateway()} />);
    fireEvent.click(screen.getByTestId('recording-export'));
    await waitFor(() => {
      expect(screen.getByTestId('recording-capture-gaps').textContent).toContain('droppedCount=2');
    });
    expect(screen.getByTestId('recording-capture-gaps').textContent).toContain('max-entries 10000');
    expect(screen.getByTestId('recording-capture-gaps').textContent).toContain('64MB');
    expect(screen.getByTestId('recording-status-bar').textContent).toContain('seq: 7');
  });

  it('extracts bundleDir from flat and nested export payloads', () => {
    expect(extractBundleDir({ bundleDir: '/a' })).toBe('/a');
    expect(extractBundleDir({ format: 'dir-ref', bundleDirRef: '/real/server/key' })).toBe('/real/server/key');
    expect(extractBundleDir({ bundleRef: '/legacy' })).toBe('/legacy');
    expect(extractBundleDir({ result: { bundleDir: '/b' } })).toBe('/b');
    expect(extractBundleDir({ bundleZipBase64: 'xx' })).toBeNull();
    expect(extractBundleDir(null)).toBeNull();
  });

  it('reads page token from sessionStorage auth:v2 with fallbacks', () => {
    expect(readPageToken()).toBeNull();
    sessionStorage.setItem('auth:v2', JSON.stringify({ state: { token: { accessToken: 'nested' } }, version: 0 }));
    expect(readPageToken()).toBe('nested');
    sessionStorage.clear();
    sessionStorage.setItem('auth:tokens:v1', JSON.stringify({ tokens: { accessToken: 'legacy' } }));
    expect(readPageToken()).toBe('legacy');
    sessionStorage.clear();
    localStorage.setItem('nop-token', 'fallback');
    expect(readPageToken()).toBe('fallback');
  });
});

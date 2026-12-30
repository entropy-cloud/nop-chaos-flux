import { useCallback, useEffect, useReducer, useState } from 'react';
import { t } from '@nop-chaos/flux-i18n';
import type { NopDebuggerGatewayApi, RecordingAvailability, RecordingActionResult } from '../gateway-controller.js';

/**
 * R2.1 (plan 2715): Recording control-plane tab. Renders the explicit availability
 * contract — when the gateway does not echo `recording.v1` (disabled, no permission,
 * recorder SPI missing) the tab says so and disables every action instead of faking a
 * recording session.
 */
export function RecordingTab(props: { gateway?: NopDebuggerGatewayApi }) {
  const gateway = props.gateway;
  // gateway.snapshot() returns a fresh object per call — subscribe via a version bump
  // and read the snapshot imperatively (same shape as other gateway-backed consumers).
  const [, bump] = useReducer((c: number) => c + 1, 0);
  const snapshot = gateway
    ? gateway.snapshot()
    : null;
  let subscribeEffect: (() => void) | undefined;
  if (gateway) subscribeEffect = gateway.subscribe(bump);
  void subscribeEffect;

  const availability: RecordingAvailability = snapshot?.recording?.availability ?? { available: false, reason: 'not-connected' };
  const sessionId = snapshot?.recording?.recordingSessionId ?? null;

  // R3.1（plan 2719）：动作结果/错误可见化——导出 bundle 路径等产物需要面板可读。
  const [lastAction, setLastAction] = useState<{ action: string; ok: boolean; text: string } | null>(null);
  // R5.1（plan 2729）：export 产物 bundleDir 可见 + 页面 GraphQL 回放入口。
  const [bundleDir, setBundleDir] = useState<string | null>(null);
  const [replayResult, setReplayResult] = useState<string | null>(null);
  // R5.1（plan 2729）：record.status 状态条（currentSeq/droppedCount/truncated/limitWarning）。
  const [captureStatus, setCaptureStatus] = useState<Record<string, unknown> | null>(null);

  const refreshStatus = useCallback(async (): Promise<void> => {
    if (!gateway) return;
    const fresh = gateway.snapshot();
    const id = fresh.recording.recordingSessionId ?? fresh.recording.lastSealedRecordingSessionId ?? null;
    if (!id) return;
    try {
      const result = await gateway.recording.status(id);
      const payload = (result as { available?: boolean; result?: unknown } | undefined) ?? null;
      const inner = payload && 'result' in payload ? payload.result : payload;
      if (inner && typeof inner === 'object') setCaptureStatus(inner as Record<string, unknown>);
    } catch {
      // 状态查询失败不打断主流程——状态条保持上次数据。
    }
  }, [gateway]);

  // 轻量轮询：仅在有已知会话时进行（5s），卸载即停。
  useEffect(() => {
    if (!gateway) return undefined;
    const timer = window.setInterval(() => void refreshStatus(), 5000);
    return () => window.clearInterval(timer);
  }, [gateway, refreshStatus]);

  async function run(action: 'start' | 'stop' | 'mark' | 'abort' | 'export'): Promise<void> {
    if (!gateway) return;
    let _result: RecordingActionResult<unknown>;
    try {
    if (action === 'start') _result = await gateway.recording.start();
    else if (action === 'stop') {
      const id = sessionId;
      if (!id) return;
      _result = await gateway.recording.stop(id);
    } else if (action === 'mark') {
      const id = sessionId;
      if (!id) return;
      _result = await gateway.recording.mark({ recordingSessionId: id, label: `mark-${Date.now()}` });
    } else if (action === 'abort') {
      const id = sessionId;
      if (!id) return;
      _result = await gateway.recording.abort({ recordingSessionId: id, reason: 'client-abort' });
    } else {
      // R3.1（plan 2719）：stop 后会话 SEALED——export 使用最近的 SEALED 会话 id（实时快照）
      const fresh = gateway.snapshot();
      const id = fresh.recording.recordingSessionId ?? fresh.recording.lastSealedRecordingSessionId ?? null;
      if (!id) return;
      _result = await gateway.recording.export({ recordingSessionId: id });
    }
    const payload = (_result as { available?: boolean; result?: unknown } | undefined) ?? null;
    const inner = payload && 'result' in payload ? payload.result : payload;
    if (action === 'export') {
      const dir = extractBundleDir(inner);
      setBundleDir(dir);
      if (dir) {
        setReplayResult(null);
        void refreshStatus();
      }
    }
    setLastAction({
      action,
      ok: !payload || payload.available !== false,
      text: JSON.stringify(inner ?? payload ?? {}).slice(0, 300),
    });
    } catch (error) {
      setLastAction({ action, ok: false, text: String(error).slice(0, 300) });
    }
  }

  // R5.1（plan 2729）：回放——经页面登录态 token POST <origin>/graphql 发起 ReplayDriver__replay。
  async function startReplay(): Promise<void> {
    if (!bundleDir) return;
    const token = readPageToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const query = `mutation{ ReplayDriver__replay(bundleDir:"${bundleDir.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}") }`;
    try {
      const resp = await fetch(`${window.location.origin}/graphql`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ query }),
      });
      const body = (await resp.json()) as unknown;
      setReplayResult(describeReplayResult(body));
    } catch (error) {
      setReplayResult(`回放请求失败: ${String(error).slice(0, 200)}`);
    }
  }

  const reasonText: Record<string, string> = {
    'not-connected': '网关未连接',
    'capability-missing': '网关未回显 recording.v1（功能关闭、无权限或 recorder 未装配）',
    'spi-missing': '服务端 recorder SPI 未装配',
    'attach-unavailable': 'attach 不可用',
  };

  if (!snapshot) {
    return (
      <div data-testid="recording-tab">
        <div>{t('flux.debugger.recordingGateway')}: {t('flux.debugger.recordingNotConfigured')}</div>
        <div data-testid="recording-availability">
          {t('flux.debugger.recordingUnavailable')}（{t('flux.debugger.recordingNotConfigured')}）
        </div>
        <div data-testid="recording-session">{t('flux.debugger.recordingSessionLabel')}: {t('flux.debugger.recordingSessionNone')}</div>
      </div>
    );
  }
  const status = captureStatus;
  return (
    <div data-testid="recording-tab">
      <div>{t('flux.debugger.recordingGateway')}: {snapshot.state}</div>
      <div data-testid="recording-availability">
        {availability.available
          ? t('flux.debugger.recordingAvailable')
          : `${t('flux.debugger.recordingUnavailable')}（${reasonText[availability.reason ?? ''] ?? availability.reason}${availability.detail ? `: ${availability.detail}` : ''}）`}
      </div>
      <div data-testid="recording-session">{t('flux.debugger.recordingSessionLabel')}: {sessionId ?? t('flux.debugger.recordingSessionNone')}</div>
      <div>
        <button
          type="button"
          data-testid="recording-start"
          disabled={!availability.available || sessionId != null}
          onClick={() => void run('start')}
        >
          start
        </button>
        <button type="button" data-testid="recording-mark" disabled={!sessionId} onClick={() => void run('mark')}>
          mark
        </button>
        <button type="button" data-testid="recording-stop" disabled={!sessionId} onClick={() => void run('stop')}>
          stop
        </button>
        <button type="button" data-testid="recording-abort" disabled={!sessionId} onClick={() => void run('abort')}>
          abort
        </button>
        <button
          type="button"
          data-testid="recording-export"
          disabled={
            !sessionId &&
            !(gateway ? gateway.snapshot().recording.lastSealedRecordingSessionId : null)
          }
          onClick={() => void run('export')}
        >
          export
        </button>
      </div>
      {lastAction ? (
        <div data-testid="recording-action-result" data-ok={String(lastAction.ok)}>
          {lastAction.action}: {lastAction.text}
        </div>
      ) : null}
      {bundleDir ? (
        <>
          <div data-testid="recording-bundle-dir" title={bundleDir}>
            <code>bundleDir: {bundleDir}</code>
            <button
              type="button"
              data-testid="recording-bundle-copy"
              onClick={() => void navigator.clipboard?.writeText(bundleDir)}
            >
              <code>copy</code>
            </button>
            <button type="button" data-testid="recording-replay" onClick={() => void startReplay()}>
              <code>回放</code>
            </button>
          </div>
          {replayResult ? (
            <div data-testid="recording-replay-result" data-ok={String(!/失败/i.test(replayResult))}>
              {replayResult}
            </div>
          ) : null}
        </>
      ) : null}
      {status ? (
        <div data-testid="recording-status-bar">
          <code>
            seq: {String(status.currentSeq ?? '—')} · dropped: {String(status.droppedCount ?? 0)} ·{' '}
            {status.truncated ? '已截断' : '未截断'} · limitWarning: {String(status.limitWarning ?? false)}
          </code>
        </div>
      ) : null}
      <div data-testid="recording-capture-gaps">
        <code>
          {status
            ? `capture gaps: truncated=${String(status.truncated ?? false)} droppedCount=${String(status.droppedCount ?? 0)} limitWarning=${String(status.limitWarning ?? false)}`
            : 'capture gaps: 暂无 record.status 数据（start/export 后自动刷新）'}
        </code>
        <div>
          <code>录制限制（默认）：max-entries 10000 · memory-budget 64MB</code>
        </div>
      </div>
    </div>
  );
}

/** 容错提取 export 结果中的 bundleDir（服务端导出器实际键为 bundleDirRef，兼容 bundleDir/bundleRef 与嵌套）。 */
export function extractBundleDir(inner: unknown): string | null {
  if (!inner || typeof inner !== 'object') return null;
  const direct = inner as {
    bundleDir?: unknown;
    bundleDirRef?: unknown;
    bundleRef?: unknown;
    result?: { bundleDir?: unknown; bundleDirRef?: unknown; bundleRef?: unknown };
  };
  for (const candidate of [direct.bundleDir, direct.bundleDirRef, direct.bundleRef,
    direct.result?.bundleDir, direct.result?.bundleDirRef, direct.result?.bundleRef]) {
    if (typeof candidate === 'string' && candidate) return candidate;
  }
  return null;
}

/** 页面登录态 token：sessionStorage auth:v2 / auth:tokens:v1，兜底 localStorage nop-token。 */
export function readPageToken(): string | null {
  try {
    const raw = sessionStorage.getItem('auth:v2') || sessionStorage.getItem('auth:tokens:v1');
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const state = (parsed?.state ?? parsed) as Record<string, unknown> | undefined;
      const tokens = (state?.tokens ?? parsed?.tokens) as Record<string, unknown> | undefined;
      // state.token 可能是对象（如 {token:{accessToken}}）——递归取一层 accessToken。
      const unwrap = (v: unknown): string | null => {
        if (typeof v === 'string' && v) return v;
        if (v && typeof v === 'object') {
          const innerToken = (v as Record<string, unknown>).accessToken;
          if (typeof innerToken === 'string' && innerToken) return innerToken;
        }
        return null;
      };
      const token =
        unwrap(tokens?.accessToken) ??
        unwrap(state?.accessToken) ??
        unwrap(state?.token) ??
        unwrap(parsed?.accessToken) ??
        unwrap(parsed?.token);
      if (token) return token;
    }
  } catch {
    /* ignore */
  }
  try {
    return localStorage.getItem('nop-token');
  } catch {
    return null;
  }
}

/**
 * 容错解析 ReplayDriver__replay 返回：String（含 allMatched/stepCount 文本）或
 * JSON 对象两者皆可；GraphQL errors 数组映射为失败描述。
 */
export function describeReplayResult(body: unknown): string {
  const envelope = body as { data?: { ReplayDriver__replay?: unknown }; errors?: Array<{ message?: string }> };
  if (envelope?.errors?.length) {
    return `回放失败: ${envelope.errors.map((e) => e.message ?? String(e)).join('; ').slice(0, 200)}`;
  }
  const value = envelope?.data?.['ReplayDriver__replay'];
  let obj: Record<string, unknown> | null = null;
  let raw = '';
  if (typeof value === 'string') {
    raw = value;
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === 'object') obj = parsed as Record<string, unknown>;
    } catch {
      /* 纯文本结果 */
    }
  } else if (value && typeof value === 'object') {
    obj = value as Record<string, unknown>;
  }
  const source = obj ?? {};
  const allMatched = source.allMatched ?? source.all_matched;
  const stepCount = source.stepCount ?? source.step_count;
  if (allMatched !== undefined || stepCount !== undefined) {
    return `回放结果: allMatched=${String(allMatched)} stepCount=${String(stepCount ?? '—')}`;
  }
  if (raw) {
    const matched = raw.match(/allMatched\D{0,3}(true|false)/i);
    const steps = raw.match(/stepCount\D{0,3}(\d+)/i);
    if (matched || steps) {
      return `回放结果: allMatched=${matched?.[1] ?? '—'} stepCount=${steps?.[1] ?? '—'}`;
    }
    return `回放结果: ${raw.slice(0, 200)}`;
  }
  return `回放结果: ${JSON.stringify(value ?? body).slice(0, 200)}`;
}

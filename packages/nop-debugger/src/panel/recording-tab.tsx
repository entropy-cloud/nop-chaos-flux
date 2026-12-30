import { useReducer, useState } from 'react';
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
    setLastAction({
      action,
      ok: !payload || payload.available !== false,
      text: JSON.stringify(inner ?? payload ?? {}).slice(0, 300),
    });
    } catch (error) {
      setLastAction({ action, ok: false, text: String(error).slice(0, 300) });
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
    </div>
  );
}

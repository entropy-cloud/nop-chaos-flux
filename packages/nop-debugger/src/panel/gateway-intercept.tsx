import { useSyncExternalStore } from 'react';
import { useState } from 'react';
import { Badge, Button, Input } from '@nop-chaos/ui';
import type { GatewayAuditEntry, InterceptFramePayload } from '../protocol/types.js';
import type { NopDebuggerGatewayApi } from '../types.js';

export function GatewayInterceptSection(props: { gateway: NopDebuggerGatewayApi }) {
  const { gateway } = props;
  const snapshot = useSyncExternalStore(gateway.subscribe, gateway.snapshot);
  const [patchDrafts, setPatchDrafts] = useState<Record<string, string>>({});
  const [responseDrafts, setResponseDrafts] = useState<Record<string, string>>({});
  const [audit, setAudit] = useState<{ entries: GatewayAuditEntry[]; droppedAuditCount: number } | null>(null);
  const [patchError, setPatchError] = useState<string | null>(null);

  const resolve = async (frame: InterceptFramePayload, action: 'continue' | 'modify' | 'shortCircuit') => {
    if (action === 'modify') {
      const raw = patchDrafts[frame.eventId]?.trim();
      if (!raw) return;
      let patch: Array<{ op: string; path: string; value?: unknown }>;
      try {
        patch = JSON.parse(raw) as Array<{ op: string; path: string; value?: unknown }>;
      } catch (error) {
        setPatchError(`invalid patch JSON: ${error instanceof Error ? error.message : String(error)}`);
        return;
      }
      await gateway.intercept.resolve(frame.eventId, 'modify', { patch });
      return;
    }
    if (action === 'shortCircuit') {
      const raw = responseDrafts[frame.eventId]?.trim();
      let response: unknown;
      if (raw) {
        try {
          response = JSON.parse(raw);
        } catch (error) {
          setPatchError(`invalid response JSON: ${error instanceof Error ? error.message : String(error)}`);
          return;
        }
      }
      await gateway.intercept.resolve(frame.eventId, 'shortCircuit', response !== undefined ? { response } : undefined);
      return;
    }
    await gateway.intercept.resolve(frame.eventId, 'continue');
  };

  const runAuditQuery = () => {
    void gateway
      .auditQuery()
      .then(setAudit)
      .catch(() => setAudit(null));
  };

  if (snapshot.state !== 'connected' || snapshot.frames.length === 0) {
    return null;
  }

  return (
    <section className="ndbg-preview-scrub" data-testid="ndbg-gateway-intercept">
      <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.12em] text-white/40 font-bold">
        <span>{'gateway intercept frames'}</span>
        <Badge variant="outline" data-testid="ndbg-gateway-frame-count">
          {snapshot.frames.length}
        </Badge>
        <Button type="button" variant="ghost" size="sm" data-testid="ndbg-gateway-audit" onClick={runAuditQuery}>
          {'audit'}
        </Button>
      </div>
      {patchError ? (
        <div className="mt-1 text-[11px] text-red-300" data-testid="ndbg-gateway-patch-error">
          {patchError}
        </div>
      ) : null}
      {snapshot.degraded.length > 0 ? (
        <ul className="mt-1 text-[11px] text-amber-300/80" data-testid="ndbg-gateway-degraded">
          {snapshot.degraded.map((entry) => (
            <li key={`${entry.eventId}:${entry.at}`}>
              degraded {entry.eventId} ({entry.reason})
              {entry.detail ? `: ${entry.detail}` : ''}
            </li>
          ))}
        </ul>
      ) : null}
      <ul className="mt-1.5 max-h-48 overflow-auto">
        {snapshot.frames.map((frame) => {
          const degraded = snapshot.degraded.some((entry) => entry.eventId === frame.eventId);
          return (
            <li key={frame.eventId} className="mt-1 rounded border border-white/10 px-2 py-1.5" data-testid="ndbg-gateway-frame" data-degraded={degraded ? '' : undefined}>
              <div className="flex items-center gap-2 text-[11px] font-mono text-white/70">
                <span className="ndbg-badge" data-group="api">
                  {frame.phase}
                </span>
                <span data-testid="ndbg-gateway-frame-service">{frame.service}</span>
                <span className="text-white/40">req {frame.requestId}</span>
                <span className="text-white/40">timeout {frame.timeoutMs}ms</span>
                {degraded ? <span className="text-amber-300">degraded</span> : null}
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                <Button type="button" variant="ghost" size="sm" data-testid={`ndbg-gateway-continue-${frame.eventId}`} onClick={() => void resolve(frame, 'continue')}>
                  {'continue'}
                </Button>
                <Button type="button" variant="ghost" size="sm" data-testid={`ndbg-gateway-shortcircuit-${frame.eventId}`} onClick={() => void resolve(frame, 'shortCircuit')}>
                  {'shortCircuit'}
                </Button>
              </div>
              <Input
                size="sm"
                className="ndbg-search mt-1"
                placeholder='modify JSON patch, e.g. [{"op":"replace","path":"/id","value":8}]'
                value={patchDrafts[frame.eventId] ?? ''}
                onChange={(event) => setPatchDrafts((current) => ({ ...current, [frame.eventId]: event.target.value }))}
                data-testid={`ndbg-gateway-patch-${frame.eventId}`}
              />
              {patchDrafts[frame.eventId]?.trim() ? (
                <Button type="button" variant="ghost" size="sm" data-testid={`ndbg-gateway-modify-${frame.eventId}`} onClick={() => void resolve(frame, 'modify')}>
                  {'modify'}
                </Button>
              ) : null}
              <Input
                size="sm"
                className="ndbg-search mt-1"
                placeholder="shortCircuit response JSON (optional)"
                value={responseDrafts[frame.eventId] ?? ''}
                onChange={(event) => setResponseDrafts((current) => ({ ...current, [frame.eventId]: event.target.value }))}
                data-testid={`ndbg-gateway-response-${frame.eventId}`}
              />
            </li>
          );
        })}
      </ul>
      {audit ? (
        <div className="mt-1.5 text-[11px]" data-testid="ndbg-gateway-audit-result">
          <div className="text-white/40">
            {`audit entries: ${audit.entries.length} · droppedAuditCount: `}
            <span data-testid="ndbg-gateway-dropped-audit">{audit.droppedAuditCount}</span>
          </div>
          <ul className="font-mono text-white/60">
            {audit.entries.slice(0, 20).map((entry) => (
              <li key={`${entry.eventId}:${entry.at ?? ''}`}>
                {entry.eventId} {entry.service ?? ''} {entry.action ?? ''}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { CorrelateSpansQueryResult } from '../protocol/types.js';
import type { NopDebuggerGatewayApi } from '../types.js';

export function GatewaySpanLanes(props: {
  gateway: NopDebuggerGatewayApi;
  interactionId: string;
  /** FT1.2（plan 2608）：span 行点击回调（互跳：高亮宿主事件）。 */
  onSpanClick?: () => void;
}) {
  const { gateway, interactionId } = props;
  const snapshotState = useSyncExternalStore(gateway.subscribe, gateway.snapshot).state;
  const [result, setResult] = useState<CorrelateSpansQueryResult | null>(null);

  useEffect(() => {
    if (snapshotState !== 'connected') {
      return;
    }
    let cancelled = false;
    void gateway
      .spansQuery(interactionId)
      .then((data) => {
        if (!cancelled) setResult(data);
      })
      .catch(() => {
        if (!cancelled) setResult(null);
      });
    return () => {
      cancelled = true;
    };
  }, [gateway, interactionId, snapshotState]);

  if (snapshotState !== 'connected' || !result || result.spans.length === 0) {
    return null;
  }

  const maxDuration = Math.max(...result.spans.map((span) => span.durationMs), 1);

  return (
    <div className="mt-1.5" data-testid="ndbg-gateway-lanes">
      <div className="text-[11px] uppercase tracking-[0.12em] text-white/40 font-bold">{'gateway spans'}</div>
      <ul className="mt-1">
        {result.spans.map((span) => (
          <li
            key={span.spanId}
            className="flex cursor-pointer items-center gap-2 text-[11px] font-mono text-white/70"
            data-testid="ndbg-gateway-span"
            role="button"
            tabIndex={0}
            onKeyDown={(keyboardEvent) => {
              if (keyboardEvent.key === 'Enter' || keyboardEvent.key === ' ') {
                props.onSpanClick?.();
                keyboardEvent.preventDefault();
              }
            }}
            onClick={() => props.onSpanClick?.()}
          >
            <span className="ndbg-badge" data-group="api">
              span
            </span>
            <span>{span.service}</span>
            <span className="text-white/40">{span.durationMs}ms</span>
            <span className="inline-block h-1.5 rounded bg-sky-400/60" style={{ width: `${Math.max(4, (span.durationMs / maxDuration) * 120)}px` }} />
          </li>
        ))}
      </ul>
      {result.droppedSpanCount > 0 ? (
        <div className="mt-1 text-[11px] text-amber-300/80" data-testid="ndbg-gateway-dropped-spans">
          {`${result.droppedSpanCount} span(s) dropped by gateway downsampling`}
        </div>
      ) : null}
    </div>
  );
}

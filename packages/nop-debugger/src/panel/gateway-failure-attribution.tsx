import { useEffect, useState, useSyncExternalStore } from 'react';
import type { CorrelateSpansQueryResult, GatewaySpan } from '../protocol/types.js';
import type { NopDebuggerGatewayApi } from '../types.js';

/**
 * FT5.2（plan 2608）：服务端失败归因区块——节点详情挂载，节点关联 interactionId 时
 * 异步拉取 gateway spans 并渲染 service / errorSummary / durationMs（R1 Blocker B1
 * 修订设计：explainNodeFailure 同步 API 零变更，异步归因由面板侧组件承载）。
 *
 * 查询失败 / 无会话连接静默降级为不渲染（与 GatewaySpanLanes 同款防竞态模式）。
 */
export function GatewayFailureAttribution(props: {
  gateway: NopDebuggerGatewayApi;
  interactionId: string;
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

  return (
    <div className="mt-1.5" data-testid="ndbg-gateway-attribution">
      <div className="text-[11px] uppercase tracking-[0.12em] text-white/40 font-bold">
        {'server attribution'}
      </div>
      <ul className="mt-1">
        {result.spans.map((span) => (
          <GatewayAttributionRow key={span.spanId} span={span} />
        ))}
      </ul>
    </div>
  );
}

function GatewayAttributionRow(props: { span: GatewaySpan }) {
  const { span } = props;
  const rawSummary = span.errorSummary;
  const summary =
    typeof rawSummary === 'string' && rawSummary.length > 0 ? rawSummary : 'ok';
  return (
    <li className="flex items-center gap-2 text-[11px] font-mono text-white/70" data-testid="ndbg-gateway-attribution-span">
      <span className="ndbg-badge" data-group="api">
        {typeof rawSummary === 'string' && rawSummary.length > 0 ? 'error' : 'span'}
      </span>
      <span>{span.service}</span>
      <span className="text-white/40">{summary}</span>
      <span className="text-white/40">{span.durationMs}ms</span>
    </li>
  );
}

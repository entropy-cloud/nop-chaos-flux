import { t } from '@nop-chaos/flux-i18n';
import type { NopDebugEvent, NopInteractionTrace } from '../types.js';

export type MergedRequest = {
  key: string;
  requestKey: string;
  requestInstanceId?: string;
  startEvent?: NopDebugEvent;
  endEvent?: NopDebugEvent;
  abortEvent?: NopDebugEvent;
  status: 'pending' | 'completed' | 'failed' | 'aborted';
  durationMs?: number;
  summary: string;
};

export type ErrorGroup = {
  source: string;
  count: number;
  latestTimestamp: number;
  events: NopDebugEvent[];
};

export function formatTraceSummary(trace: NopInteractionTrace | undefined) {
  if (!trace || trace.totalEvents === 0) {
    return {
      headline: t('flux.debugger.noTraceYet'),
      detail: t('flux.debugger.noTraceHint'),
    };
  }

  const anchor =
    trace.anchorEvent?.summary ??
    trace.latestError?.summary ??
    trace.latestApi?.summary ??
    trace.latestAction?.summary ??
    t('flux.debugger.recentInteraction');
  const relatedBits = [
    trace.resolvedQuery.nodeId ? `node ${trace.resolvedQuery.nodeId}` : undefined,
    trace.resolvedQuery.actionType ? `action ${trace.resolvedQuery.actionType}` : undefined,
    trace.resolvedQuery.requestInstanceId
      ? `request ${trace.resolvedQuery.requestInstanceId}`
      : trace.resolvedQuery.requestKey
        ? 'request linked'
        : undefined,
  ].filter(Boolean);

  return {
    headline: anchor,
    detail: `${trace.totalEvents} correlated event${trace.totalEvents === 1 ? '' : 's'}${relatedBits.length ? ` | ${relatedBits.join(' | ')}` : ''}`,
  };
}

export function mergeNetworkRequests(events: NopDebugEvent[]): MergedRequest[] {
  const map = new Map<string, MergedRequest>();

  for (const event of events) {
    const key = event.requestKey ?? event.summary;
    const instanceKey = event.requestInstanceId ?? key;
    const existing = map.get(instanceKey);

    if (event.kind === 'api:start') {
      if (!existing) {
        map.set(instanceKey, {
          key: instanceKey,
          requestKey: key,
          requestInstanceId: event.requestInstanceId,
          startEvent: event,
          status: 'pending',
          summary: event.summary,
        });
      } else if (!existing.startEvent) {
        map.set(instanceKey, { ...existing, startEvent: event, summary: event.summary });
      }
    } else if (event.kind === 'api:end') {
      const base = existing ?? {
        key: instanceKey,
        requestKey: key,
        requestInstanceId: event.requestInstanceId,
        status: 'pending' as const,
        summary: event.summary,
      };
      const ok = event.level === 'success' || event.level === 'info';
      map.set(instanceKey, {
        ...base,
        endEvent: event,
        status: ok ? 'completed' : 'failed',
        durationMs: event.durationMs,
        summary: base.summary ?? event.summary,
      });
    } else if (event.kind === 'api:abort') {
      const base = existing ?? {
        key: instanceKey,
        requestKey: key,
        requestInstanceId: event.requestInstanceId,
        status: 'pending' as const,
        summary: event.summary,
      };
      map.set(instanceKey, {
        ...base,
        abortEvent: event,
        status: 'aborted',
        summary: base.summary ?? event.summary,
      });
    }
  }

  const results = Array.from(map.values());
  results.sort((left, right) => {
    if (left.status === 'pending' && right.status !== 'pending') return -1;
    if (right.status === 'pending' && left.status !== 'pending') return 1;
    const leftTime = left.endEvent?.timestamp ?? left.startEvent?.timestamp ?? 0;
    const rightTime = right.endEvent?.timestamp ?? right.startEvent?.timestamp ?? 0;
    return rightTime - leftTime;
  });

  return results;
}

export type ParallelRequestGroup = {
  /** 同操作 requestKey（聚合键）。 */
  requestKey: string;
  count: number;
  statuses: MergedRequest['status'][];
  /** R2 口径：attempt 序号区间与时间戳区间（面板事件模型无 clientSeq/serverSeq）。 */
  minAttempt?: number;
  maxAttempt?: number;
  firstTimestamp: number;
  lastTimestamp: number;
  requests: MergedRequest[];
};

/**
 * FT5.1（plan 2608）：同操作多请求聚合（并行分支折叠）——按 requestKey 二次聚合
 * mergeNetworkRequests 产物（其按 requestInstanceId 逐实例合并），仅返回
 * count ≥ 2 的组（单请求无折叠价值）。
 */
export function aggregateParallelRequests(merged: MergedRequest[]): ParallelRequestGroup[] {
  const map = new Map<string, ParallelRequestGroup>();
  for (const request of merged) {
    const attempts = [request.startEvent?.attempt, request.endEvent?.attempt, request.abortEvent?.attempt]
      .filter((value): value is number => typeof value === 'number');
    const minAttempt = attempts.length > 0 ? Math.min(...attempts) : undefined;
    const maxAttempt = attempts.length > 0 ? Math.max(...attempts) : undefined;
    const start = request.startEvent?.timestamp ?? 0;
    const end = request.endEvent?.timestamp ?? request.abortEvent?.timestamp ?? start;
    const existing = map.get(request.requestKey);
    if (!existing) {
      map.set(request.requestKey, {
        requestKey: request.requestKey,
        count: 1,
        statuses: [request.status],
        minAttempt,
        maxAttempt,
        firstTimestamp: start,
        lastTimestamp: end,
        requests: [request],
      });
      continue;
    }
    existing.count += 1;
    existing.statuses.push(request.status);
    existing.requests.push(request);
    if (minAttempt != null && (existing.minAttempt == null || minAttempt < existing.minAttempt))
      existing.minAttempt = minAttempt;
    if (maxAttempt != null && (existing.maxAttempt == null || maxAttempt > existing.maxAttempt))
      existing.maxAttempt = maxAttempt;
    existing.firstTimestamp = Math.min(existing.firstTimestamp, start);
    existing.lastTimestamp = Math.max(existing.lastTimestamp, end);
  }
  return Array.from(map.values()).filter((group) => group.count >= 2);
}

export function groupErrors(events: NopDebugEvent[]): ErrorGroup[] {
  const groups = new Map<string, ErrorGroup>();

  for (const event of events) {
    if (event.group !== 'error' && event.level !== 'error' && event.level !== 'warning') {
      continue;
    }

    const key = event.source ?? 'unknown';
    const existing = groups.get(key);
    if (existing) {
      existing.count++;
      existing.events.push(event);
      if (event.timestamp > existing.latestTimestamp) {
        existing.latestTimestamp = event.timestamp;
      }
    } else {
      groups.set(key, {
        source: key,
        count: 1,
        latestTimestamp: event.timestamp,
        events: [event],
      });
    }
  }

  return Array.from(groups.values()).sort(
    (left, right) => right.latestTimestamp - left.latestTimestamp,
  );
}

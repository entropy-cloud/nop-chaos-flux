import type { InstanceFrame, ScopeSnapshot } from '@nop-chaos/flux-core';

export type NopDebugEventKind =
  | 'assertion'
  | 'compile:start'
  | 'compile:end'
  | 'render:start'
  | 'render:end'
  | 'action:start'
  | 'action:end'
  | 'api:start'
  | 'api:end'
  | 'api:abort'
  | 'state:snapshot'
  | 'notify'
  | 'intercept'
  | 'error';

export type NopDebugEventLevel = 'info' | 'success' | 'warning' | 'error';

export type NopDebuggerFilterKind =
  | 'assertion'
  | 'render'
  | 'action'
  | 'api'
  | 'compile'
  | 'notify'
  | 'error'
  | 'node';

export interface NopDebugEventQuery {
  kind?: NopDebugEventKind | NopDebugEventKind[];
  group?: NopDebuggerFilterKind | NopDebuggerFilterKind[];
  level?: NopDebugEventLevel | NopDebugEventLevel[];
  source?: string | string[];
  nodeId?: string;
  path?: string;
  rendererType?: string;
  actionType?: string;
  requestKey?: string;
  requestInstanceId?: string;
  interactionId?: string;
  parentEventId?: number;
  screenshotId?: string;
  text?: string;
  sinceTimestamp?: number;
  untilTimestamp?: number;
  limit?: number;
}

export interface NopDebugEventNetworkSummary {
  method: string;
  url: string;
  status?: number;
  aborted?: boolean;
  requestDataKeys?: string[];
  responseDataKeys?: string[];
  responseType?: string;
}

export interface NopDebugEvent {
  id: number;
  sessionId: string;
  timestamp: number;
  kind: NopDebugEventKind;
  group: NopDebuggerFilterKind;
  level: NopDebugEventLevel;
  source: string;
  summary: string;
  detail?: string;
  instancePath?: readonly InstanceFrame[];
  nodeId?: string;
  path?: string;
  rendererType?: string;
  actionType?: string;
  requestKey?: string;
  requestInstanceId?: string;
  interactionId?: string;
  parentEventId?: number;
  executionId?: string;
  parentExecutionId?: string;
  attempt?: number;
  settlementScope?: import('@nop-chaos/flux-core').ActionSettlementScope;
  executionStatus?: import('@nop-chaos/flux-core').ActionExecutionStatus;
  executionReason?: import('@nop-chaos/flux-core').ActionExecutionReason;
  sourceOrigin?: import('@nop-chaos/flux-core').ActionSourceOrigin;
  schemaRevision?: string;
  transportAttempts?: number;
  lateResult?: boolean;
  screenshotId?: string;
  durationMs?: number;
  network?: NopDebugEventNetworkSummary;
  exportedData?: unknown;
}

/** @deprecated Use `ScopeSnapshot` from `@nop-chaos/flux-core` instead. */
export type NopScopeChainEntry = ScopeSnapshot;

export interface NopDebuggerPinnedErrors {
  earliest: NopDebugEvent[];
  latest: NopDebugEvent[];
}

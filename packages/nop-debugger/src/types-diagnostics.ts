import type { DevSession } from './protocol/types.js';
import type { NopDebuggerAnyTab, DebuggerWindowDock } from './types-tabs.js';
import type {
  NopDebugEvent,
  NopDebugEventKind,
  NopDebugEventQuery,
  NopDebuggerFilterKind,
  NopDebuggerPinnedErrors,
} from './types-events.js';

export interface NopDebuggerSnapshot {
  enabled: boolean;
  panelOpen: boolean;
  minimized: boolean;
  paused: boolean;
  strictMode: boolean;
  activeTab: NopDebuggerAnyTab;
  position: { x: number; y: number };
  /** launcher 停靠模式（ux-r6）：bottom-left = 无拖拽持久化位置时的默认停靠；拖拽落点即转 floating。 */
  dock: DebuggerWindowDock;
  events: NopDebugEvent[];
  filters: NopDebuggerFilterKind[];
  pinnedErrors: NopDebuggerPinnedErrors;
}

export interface NopDebuggerOverview {
  latestCompile?: NopDebugEvent;
  latestAction?: NopDebugEvent;
  latestApi?: NopDebugEvent;
  latestError?: NopDebugEvent;
  errorCount: number;
  totalEvents: number;
  countsByGroup: Record<NopDebuggerFilterKind, number>;
   renderCommitCount: number;
   renderBurstCount: number;
   renderUniqueNodeCount: number;
  slowestRenderMs?: number;
}

export interface NopNodeDiagnosticsOptions {
  nodeId?: string;
  path?: string;
  limit?: number;
}

export interface NopNodeDiagnostics {
  nodeId?: string;
  path?: string;
  rendererTypes: string[];
  totalEvents: number;
  countsByGroup: Partial<Record<NopDebuggerFilterKind, number>>;
  countsByKind: Partial<Record<NopDebugEventKind, number>>;
   renderCommitCount: number;
   renderBurstCount: number;
   latestRender?: NopDebugEvent;
  latestAction?: NopDebugEvent;
  latestApi?: NopDebugEvent;
  latestError?: NopDebugEvent;
  recentEvents: NopDebugEvent[];
}

export type NopInteractionTraceMode = 'exact' | 'related';

export interface NopInteractionTraceQuery {
  eventId?: number;
  requestKey?: string;
  requestInstanceId?: string;
  interactionId?: string;
  actionType?: string;
  nodeId?: string;
  path?: string;
  sinceTimestamp?: number;
  untilTimestamp?: number;
  limit?: number;
  mode?: NopInteractionTraceMode;
  inferFromLatest?: boolean;
}

export interface NopInteractionTrace {
  query: NopInteractionTraceQuery;
  resolvedQuery: NopInteractionTraceQuery;
  anchorEvent?: NopDebugEvent;
  totalEvents: number;
  matchedEvents: NopDebugEvent[];
  relatedErrors: NopDebugEvent[];
  latestAction?: NopDebugEvent;
  latestApi?: NopDebugEvent;
  latestError?: NopDebugEvent;
  requestKeys: string[];
  requestInstanceIds: string[];
  interactionIds: string[];
  actionTypes: string[];
  nodeIds: string[];
  paths: string[];
}

export interface NopDebuggerSessionExportOptions {
  query?: NopDebugEventQuery;
  eventLimit?: number;
}

export interface NopDebuggerRedactionMatchContext {
  key: string;
  path: string[];
  value: unknown;
}

export interface NopDebuggerRedactionOptions {
  enabled?: boolean;
  redactKeys?: string[];
  mask?: string;
  maxDepth?: number;
  redactValue?(context: NopDebuggerRedactionMatchContext): unknown;
  allowValue?(context: NopDebuggerRedactionMatchContext): boolean;
}

export interface NopDebuggerSessionExport {
  controllerId: string;
  sessionId: string;
  generatedAt: number;
  snapshot: NopDebuggerSnapshot;
  overview: NopDebuggerOverview;
  latestError?: NopDebugEvent;
  latestAction?: NopDebugEvent;
  latestApi?: NopDebugEvent;
  events: NopDebugEvent[];
  pinnedErrors: NopDebuggerPinnedErrors;
}

export interface NopDiagnosticReport {
  controllerId: string;
  sessionId: string;
  generatedAt: number;
  snapshot: Pick<NopDebuggerSnapshot, 'enabled' | 'panelOpen' | 'paused' | 'activeTab' | 'filters'>;
  overview: NopDebuggerOverview;
  latestError?: NopDebugEvent;
  latestAction?: NopDebugEvent;
  latestApi?: NopDebugEvent;
  latestInteractionTrace?: NopInteractionTrace;
  recentEvents: NopDebugEvent[];
  pinnedErrors: NopDebuggerPinnedErrors;
}

export interface NopDiagnosticReportOptions {
  query?: NopDebugEventQuery;
  eventLimit?: number;
  includeLatestInteractionTrace?: boolean;
  latestInteractionTraceQuery?: NopInteractionTraceQuery;
}

export interface NopWaitForEventOptions extends NopDebugEventQuery {
  timeoutMs?: number;
}

export interface NopDebuggerFailureSummary {
  event?: NopDebugEvent;
  requestInstanceId?: string;
  interactionId?: string;
  nodeId?: string;
  path?: string;
  actionType?: string;
  requestKey?: string;
  hints: string[];
}

export interface NopNodeAnomalySummary {
  nodeId?: string;
  path?: string;
  recentEvents: NopDebugEvent[];
  hints: string[];
}

export interface DiagnosticBundle {
  version: 1;
  sessionId: string;
  createdAt: number;
  session: DevSession;
  keyframes: Array<{ tag: string; screenshotId?: string }>;
  patchAudit: Array<{ at: number; summary: string }>;
  uploadPath: 'gateway' | 'local';
  /** M7-WI2 channel A: high-fidelity CDP supplement frames; present only when a host hook is registered. */
  cdpFrames?: Array<{ tag: 'diag:cdp'; keyframe: string; base64: string; mime: string }>;
  /** M7-WI2 channel A: per-keyframe skip reasons (hook error/timeout); present only on degradation. */
  degraded?: string[];
  /**
   * FW-13: kernel perf diagnostics section — real read edges, per-path
   * fanout ranking and per-node formula-eval counts, snapshotted from the
   * flux-runtime kernel diagnostic surfaces. Present only when the host
   * provides a kernel surface hook.
   */
  kernelPerf?: {
    readEdges?: {
      graphTrack: boolean;
      degraded: boolean;
      edges: ReadonlyArray<{ fromPath: string; entrySeq: number; roots: readonly string[]; armedGraphEdge: boolean }>;
    };
    fanoutRanking?: ReadonlyArray<{ path: string; flushes: number; candidates: number; rechecks: number; hits: number }>;
    formulaEval?: { enabled: boolean; status: 'ok' | 'disabled'; counts: ReadonlyArray<{ nodeId: number; evals: number }> };
  };
  /**
   * FW-9: commit-profile section — `diag:commit` samples aligned to the
   * kernel per-write timeline. Gate off (sample bridge never installed) →
   * explicit disabled marker; kernel surfaces missing → attribution degrades
   * to `unattributed` (never fabricated).
   */
  commitProfile?: import('./commit-profile.js').CommitProfileSection;
}

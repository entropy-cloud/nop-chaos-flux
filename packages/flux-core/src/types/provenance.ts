export interface AuthorSourceSpan {
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
}

export type MissingRevisionReason = 'unprovided' | 'import-unpinned';

export interface ActionSourceLocation {
  assetId?: string;
  schemaRevision?: string;
  missingRevisionReason?: MissingRevisionReason;
  authorPointer?: string;
  compiledPath?: string;
  position?: AuthorSourceSpan;
}

export interface ActionSourceOrigin {
  compiledPath?: string;
  callSite?: ActionSourceLocation;
  definitionSite?: ActionSourceLocation;
  recompiledByPlugin?: string;
}

export interface ExecutionAttemptRef {
  executionId: string;
  parentExecutionId?: string;
  attempt: number;
  interactionId?: string;
}

export type ActionExecutionStatus =
  | 'queued'
  | 'running'
  | 'success'
  | 'failed'
  | 'skipped'
  | 'cancelled'
  | 'timed-out';

export type ActionSettlementScope = 'step' | 'composed';

export type ActionExecutionReason =
  | 'guard-skipped'
  | 'debounce-superseded'
  | 'runtime-disposed'
  | 'abort-signal'
  | 'timeout'
  | 'recovered-by-onError'
  | 'error';

export interface ActionExecutionProvenance {
  executionId: string;
  parentExecutionId?: string;
  interactionId?: string;
  attempt: number;
  actionType: string;
  phase: 'queued' | 'start' | 'attempt-end' | 'settled';
  scope: ActionSettlementScope;
  status: ActionExecutionStatus;
  reason?: ActionExecutionReason;
  durationMs?: number;
  source?: ActionSourceOrigin;
  transportAttempts?: number;
  lateResult?: boolean;
}

export type CommitWriteOrigin = 'action' | 'native-edit' | 'resource' | 'host-sync' | 'unknown';

export type PathAttributionEntry = ExecutionAttemptRef | 'unattributed' | 'mixed';

export interface ScopeWriteMeta {
  origin?: CommitWriteOrigin;
  execution?: ExecutionAttemptRef;
  pathAttributions?: Readonly<Record<string, PathAttributionEntry>>;
  lateWrite?: boolean;
}

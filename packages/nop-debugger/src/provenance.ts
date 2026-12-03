import type {
  ActionExecutionProvenance,
  ActionSourceOrigin,
  CommitWriteOrigin,
  ExecutionAttemptRef,
  PathAttributionEntry,
  StoreWriteObserverEvent,
} from '@nop-chaos/flux-core';
import type { ShareProvenanceInput } from './share-evidence.js';

export interface ProvenanceExecutionRecord {
  executionId: string;
  parentExecutionId?: string;
  interactionId?: string;
  actionType: string;
  attempt: number;
  scope: ActionExecutionProvenance['scope'];
  status: ActionExecutionProvenance['status'];
  reason?: ActionExecutionProvenance['reason'];
  durationMs?: number;
  source?: ActionSourceOrigin;
  transportAttempts?: number;
  lateResult?: boolean;
  kernelEventId?: number;
}

export interface ProvenanceCommitRecord {
  commitId: string;
  runtimeId?: string;
  ownerKind: 'scope' | 'form';
  ownerId: string;
  paths: readonly string[];
  origin: CommitWriteOrigin;
  execution?: ExecutionAttemptRef;
  pathAttributions?: Readonly<Record<string, PathAttributionEntry>>;
  mixed?: boolean;
  lateWrite?: boolean;
}

export interface ProvenanceQuery {
  executionId?: string;
  interactionId?: string;
  runtimeId?: string;
  commitId?: string;
  ownerId?: string;
  path?: string;
}

export type ProvenanceResolutionStatus =
  | 'attributed'
  | 'unattributed'
  | 'evicted'
  | 'unresolvable-source';

export interface ProvenanceQueryResult {
  status: ProvenanceResolutionStatus;
  executions: ProvenanceExecutionRecord[];
  commits: ProvenanceCommitRecord[];
  evictedExecutions: number;
  evictedCommits: number;
}

export interface ProvenanceIndex {
  recordExecution(event: ActionExecutionProvenance, kernelEventId?: number): void;
  recordCommit(event: StoreWriteObserverEvent): void;
  query(query: ProvenanceQuery): ProvenanceQueryResult;
  clear(): void;
}

export function createProvenanceIndex(options: {
  maxExecutions?: number;
  maxCommits?: number;
} = {}): ProvenanceIndex {
  const maxExecutions = Math.max(1, options.maxExecutions ?? 200);
  const maxCommits = Math.max(1, options.maxCommits ?? 400);
  const executions: ProvenanceExecutionRecord[] = [];
  const executionOrder: string[] = [];
  const evictedExecutionIds = new Set<string>();
  const commits: ProvenanceCommitRecord[] = [];
  const evictedCommitIds = new Set<string>();
  let evictedExecutions = 0;
  let evictedCommits = 0;

  function trackEvictedId(set: Set<string>, id: string) {
    set.add(id);
    if (set.size > 1000) {
      const first = set.values().next().value;
      if (first !== undefined) {
        set.delete(first);
      }
    }
  }

  return {
    recordExecution(event, kernelEventId) {
      if (event.phase !== 'settled' && !event.lateResult) {
        return;
      }
      if (!executionOrder.includes(event.executionId)) {
        executionOrder.push(event.executionId);
        while (executionOrder.length > maxExecutions) {
          const evictedId = executionOrder.shift()!;
          evictedExecutions += 1;
          trackEvictedId(evictedExecutionIds, evictedId);
          for (let i = executions.length - 1; i >= 0; i -= 1) {
            if (executions[i]!.executionId === evictedId) {
              executions.splice(i, 1);
            }
          }
        }
      }
      executions.push({
        executionId: event.executionId,
        parentExecutionId: event.parentExecutionId,
        interactionId: event.interactionId,
        actionType: event.actionType,
        attempt: event.attempt,
        scope: event.scope,
        status: event.status,
        reason: event.reason,
        durationMs: event.durationMs,
        source: event.source,
        transportAttempts: event.transportAttempts,
        lateResult: event.lateResult,
        kernelEventId,
      });
    },

    recordCommit(event) {
      const commitId = event.commitId ?? event.change.commitId ?? `c-${commits.length + evictedCommits + 1}`;
      commits.push({
        commitId,
        runtimeId: event.runtimeId ?? event.change.runtimeId,
        ownerKind: 'scope',
        ownerId: event.scopeId ?? event.change.sourceScopeId ?? '__anonymous__',
        paths: event.change.paths,
        origin: event.change.origin ?? 'unknown',
        execution: event.change.execution,
        pathAttributions: event.change.pathAttributions,
        lateWrite: event.change.lateWrite,
      });
      while (commits.length > maxCommits) {
        const dropped = commits.shift()!;
        evictedCommits += 1;
        trackEvictedId(evictedCommitIds, dropped.commitId);
      }
    },

    query(q) {
      if (q.executionId && evictedExecutionIds.has(q.executionId)) {
        return {
          status: 'evicted',
          executions: [],
          commits: [],
          evictedExecutions,
          evictedCommits,
        };
      }
      if (q.commitId && evictedCommitIds.has(q.commitId)) {
        return {
          status: 'evicted',
          executions: [],
          commits: [],
          evictedExecutions,
          evictedCommits,
        };
      }

      const matchedExecutions = executions.filter((rec) => {
        if (q.executionId && rec.executionId !== q.executionId) return false;
        if (q.interactionId && rec.interactionId !== q.interactionId) return false;
        return true;
      });
      const executionIds = new Set(matchedExecutions.map((rec) => rec.executionId));

      const matchedCommits = commits.filter((rec) => {
        if (q.commitId && rec.commitId !== q.commitId) return false;
        if (q.runtimeId && rec.runtimeId !== q.runtimeId) return false;
        if (q.ownerId && rec.ownerId !== q.ownerId) return false;
        if (q.path && !rec.paths.includes(q.path)) return false;
        if (q.executionId) {
          return rec.execution?.executionId === q.executionId;
        }
        if (q.interactionId && executionIds.size > 0) {
          return rec.execution !== undefined && executionIds.has(rec.execution.executionId);
        }
        return true;
      });

      const hasAttributedCommit = matchedCommits.some((c) => c.execution !== undefined);
      const hasMissingSource =
        matchedExecutions.length > 0 &&
        matchedExecutions.every(
          (e) => e.source?.callSite?.missingRevisionReason !== undefined,
        );

      let status: ProvenanceResolutionStatus = 'unattributed';
      if (hasAttributedCommit || (matchedExecutions.length > 0 && !q.ownerId && !q.path && !q.commitId)) {
        status = hasMissingSource && !hasAttributedCommit ? 'unresolvable-source' : 'attributed';
      }

      return {
        status,
        executions: matchedExecutions,
        commits: matchedCommits,
        evictedExecutions,
        evictedCommits,
      };
    },

    clear() {
      executions.length = 0;
      executionOrder.length = 0;
      evictedExecutionIds.clear();
      commits.length = 0;
      evictedCommitIds.clear();
      evictedExecutions = 0;
      evictedCommits = 0;
    },
  };
}

export function buildShareProvenanceInput(
  prov: ProvenanceQueryResult | undefined,
): ShareProvenanceInput | undefined {
  if (
    !prov ||
    (prov.executions.length === 0 &&
      prov.commits.length === 0 &&
      prov.evictedExecutions === 0 &&
      prov.evictedCommits === 0)
  ) {
    return undefined;
  }
  return {
    executions: prov.executions.map((exec) => ({
      executionId: exec.executionId,
      parentExecutionId: exec.parentExecutionId,
      eventId: exec.kernelEventId,
      attempt: exec.attempt,
      scope: exec.scope,
      status: exec.status,
      reason: exec.reason,
      transportAttempts: exec.transportAttempts,
      lateResult: exec.lateResult,
      source:
        exec.source?.callSite?.assetId && exec.source?.callSite?.schemaRevision
          ? {
              assetId: exec.source.callSite.assetId,
              revision: exec.source.callSite.schemaRevision,
              locator: exec.source.callSite.authorPointer ?? exec.source.callSite.compiledPath ?? '',
            }
          : undefined,
      definitionSource:
        exec.source?.definitionSite?.assetId && exec.source?.definitionSite?.schemaRevision
          ? {
              assetId: exec.source.definitionSite.assetId,
              revision: exec.source.definitionSite.schemaRevision,
              locator:
                exec.source.definitionSite.authorPointer ??
                exec.source.definitionSite.compiledPath ??
                '',
            }
          : undefined,
    })),
    commits: prov.commits.map((commit) => ({
      commitId: commit.commitId,
      executionId: commit.execution?.executionId,
      attempt: commit.execution?.attempt,
      ownerKind: commit.ownerKind,
      origin: commit.origin,
      attribution: commit.mixed ? 'mixed' : commit.execution ? 'attributed' : 'unattributed',
      pathCount: commit.paths.length,
      lateWrite: commit.lateWrite,
    })),
    evictedExecutions: prov.evictedExecutions,
    evictedCommits: prov.evictedCommits,
  };
}

export function queryProvenanceOrEmpty(
  index: ProvenanceIndex | undefined,
  query: ProvenanceQuery = {},
): ProvenanceQueryResult {
  return (
    index?.query(query) ?? {
      status: 'unattributed',
      executions: [],
      commits: [],
      evictedExecutions: 0,
      evictedCommits: 0,
    }
  );
}

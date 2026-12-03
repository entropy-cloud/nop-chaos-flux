import type {
  FormStoreCommitDiagnostic,
  FormStoreCommitDiagnosticKind,
  FormStoreDiagnosticsOptions,
  FormStoreDiagnosticsSnapshot,
} from '@nop-chaos/flux-core';

const DEFAULT_MAX_RECENT_COMMITS = 50;

export interface FormStoreDiagnosticsState {
  enabled: boolean;
  sequence: number;
  commitCount: number;
  droppedCommitCount: number;
  maxRecentCommits: number;
  recentCommits: FormStoreCommitDiagnostic[];
}
export function clampMaxRecentCommits(value: number | undefined): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_MAX_RECENT_COMMITS;
  }

  return Math.max(1, Math.trunc(value as number));
}

export function createDiagnosticsSnapshot(state: FormStoreDiagnosticsState): FormStoreDiagnosticsSnapshot {
  return {
    enabled: state.enabled,
    commitCount: state.commitCount,
    recentCommits: state.recentCommits.slice(),
    droppedCommitCount: state.droppedCommitCount,
  };
}

export function createDiagnosticsState(options?: FormStoreDiagnosticsOptions): FormStoreDiagnosticsState {
  return {
    enabled: false,
    sequence: 0,
    commitCount: 0,
    droppedCommitCount: 0,
    maxRecentCommits: clampMaxRecentCommits(options?.maxRecentCommits),
    recentCommits: [],
  };
}

export function buildChangedPaths(input: Iterable<string>): readonly string[] {
  return Array.from(new Set(input));
}

export function buildChangedKinds(input: Iterable<FormStoreCommitDiagnosticKind>): readonly FormStoreCommitDiagnosticKind[] {
  return Array.from(new Set(input));
}

import type { FieldState } from '@nop-chaos/flux-core';

export interface FormStoreSummaryState {
  errorCount: number;
  dirtyCount: number;
  touchedCount: number;
  visitedCount: number;
  validatingCount: number;
}

export function countFieldStateErrors(fieldState: FieldState | undefined): number {
  return fieldState?.errors?.length ?? 0;
}

export function getFieldStateCounterFlags(fieldState: FieldState | undefined) {
  return {
    dirty: fieldState?.dirty === true ? 1 : 0,
    touched: fieldState?.touched === true ? 1 : 0,
    visited: fieldState?.visited === true ? 1 : 0,
    validating: fieldState?.validating === true ? 1 : 0,
  } as const;
}

export function diffSummaryCounters(
  before: FieldState | undefined,
  after: FieldState | undefined,
): FormStoreSummaryState {
  const beforeFlags = getFieldStateCounterFlags(before);
  const afterFlags = getFieldStateCounterFlags(after);

  return {
    errorCount: countFieldStateErrors(after) - countFieldStateErrors(before),
    dirtyCount: afterFlags.dirty - beforeFlags.dirty,
    touchedCount: afterFlags.touched - beforeFlags.touched,
    visitedCount: afterFlags.visited - beforeFlags.visited,
    validatingCount: afterFlags.validating - beforeFlags.validating,
  };
}

export function addSummaryDelta(
  summary: FormStoreSummaryState,
  delta: FormStoreSummaryState,
): FormStoreSummaryState {
  return {
    errorCount: summary.errorCount + delta.errorCount,
    dirtyCount: summary.dirtyCount + delta.dirtyCount,
    touchedCount: summary.touchedCount + delta.touchedCount,
    visitedCount: summary.visitedCount + delta.visitedCount,
    validatingCount: summary.validatingCount + delta.validatingCount,
  };
}

export function emptySummary(): FormStoreSummaryState {
  return {
    errorCount: 0,
    dirtyCount: 0,
    touchedCount: 0,
    visitedCount: 0,
    validatingCount: 0,
  };
}
export function computeSummaryFromFieldStates(
  fieldStates: Record<string, FieldState>,
): FormStoreSummaryState {
  let summary = {
    errorCount: 0,
    dirtyCount: 0,
    touchedCount: 0,
    visitedCount: 0,
    validatingCount: 0,
  };

  for (const fieldState of Object.values(fieldStates)) {
    summary = addSummaryDelta(summary, diffSummaryCounters(undefined, fieldState));
  }

  return summary;
}

// Truthy-counting fallback (form-status read path): flags are counted by
// truthiness, NOT by strict `=== true` — deliberately different from
// getFieldStateCounterFlags above; the two semantics must not be unified.
export function summarizeFieldStates(
  fieldStates: Record<string, FieldState>,
): FormStoreSummaryState {
  let errorCount = 0;
  let dirtyCount = 0;
  let touchedCount = 0;
  let visitedCount = 0;
  let validatingCount = 0;

  for (const fieldState of Object.values(fieldStates)) {
    errorCount += fieldState.errors?.length ?? 0;
    if (fieldState.dirty) dirtyCount += 1;
    if (fieldState.touched) touchedCount += 1;
    if (fieldState.visited) visitedCount += 1;
    if (fieldState.validating) validatingCount += 1;
  }

  return {
    errorCount,
    dirtyCount,
    touchedCount,
    visitedCount,
    validatingCount,
  };
}

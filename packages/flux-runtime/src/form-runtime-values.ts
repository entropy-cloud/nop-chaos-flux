import type { FieldState, ScopeChange, ValidationError } from '@nop-chaos/flux-core';
import { cancelValidationDebounce } from './form-runtime-validation.js';
import { applyFieldValuePatch } from './form-runtime-field-ops.js';
import { mergeFieldStateErrorsWithGuard } from './form-runtime-owner-field-states.js';
import type { ManagedFormRuntimeSharedState } from './form-runtime-types.js';

export interface SetValuesContext {
  sharedState: ManagedFormRuntimeSharedState;
  formId: string;
  setLastChange: (change: ScopeChange) => void;
  clearExternalErrorsForPath: (path: string) => boolean;
  rebuildStoreErrorsFromExternal: (
    fieldStates: Record<string, FieldState>,
  ) => Record<string, ValidationError[]>;
  revalidateDependents: (
    path: string,
    reason?: import('@nop-chaos/flux-core').ValidationReason,
  ) => Promise<void>;
  reportDependentRevalidationFailure?: (path: string, error: unknown) => void;
}

export function defaultReportDependentRevalidationFailure(path: string, error: unknown): void {
  console.error(`[form-runtime] dependent revalidation failed for "${path}"`, error instanceof Error ? error.cause ?? error : error);
}

export function createDependentRevalidationFailureHandler(input: {
  notify?: (level: 'info' | 'success' | 'warning' | 'error', message: string) => void;
  onError?: (payload: import('@nop-chaos/flux-core').ErrorMonitorPayload) => void;
  source?: string;
}): (path: string, error: unknown) => void {
  return (path, error) => {
    const message = `Dependent revalidation failed for "${path}".`;
    input.onError?.({
      phase: 'action',
      error,
      details: {
        source: input.source ?? 'form-runtime',
        operation: 'dependent-revalidation',
        path,
      },
    });
    input.notify?.('error', message);

    if (!input.onError && !input.notify) {
      defaultReportDependentRevalidationFailure(path, error);
    }
  };
}

export function attachDependentRevalidationFailureHandler(
  path: string,
  result: Promise<void> | void,
  reportFailure: (path: string, error: unknown) => void,
): void {
  if (!result || typeof (result as Promise<void>).catch !== 'function') {
    return;
  }

  result.catch((error: unknown) => {
    reportFailure(path, error);
  });
}

export async function executeSetValues(
  ctx: SetValuesContext,
  values: Record<string, unknown>,
  meta?: import('@nop-chaos/flux-core').ScopeWriteMeta,
): Promise<void> {
  const {
    sharedState,
    formId,
    setLastChange,
    clearExternalErrorsForPath,
    rebuildStoreErrorsFromExternal,
    revalidateDependents,
    reportDependentRevalidationFailure = defaultReportDependentRevalidationFailure,
  } = ctx;
  const { store, lifecycleState, validationRuns, initialFieldState } = sharedState;

  if (lifecycleState === 'disposed') return;

  const entries = Object.entries(values);

  if (entries.length === 0) {
    return;
  }

  const state = store.getState();
  let nextValues = state.values;
  let nextFieldStates = state.fieldStates;
  const changedPaths: string[] = [];

  for (const [name, value] of entries) {
    validationRuns.set(name, (validationRuns.get(name) ?? 0) + 1);
    cancelValidationDebounce(sharedState, name);

    const baseline = initialFieldState.initialValues[name];
    const patch = applyFieldValuePatch(
      sharedState,
      { values: nextValues, fieldStates: nextFieldStates },
      name,
      value,
      !Object.is(baseline, value),
    );

    nextValues = patch.nextValues;
    nextFieldStates = patch.nextFieldStates;

    changedPaths.push(name);
  }

  setLastChange({
    paths: changedPaths.length > 0 ? changedPaths : ['*'],
    sourceScopeId: formId,
    kind: 'update',
    origin: meta?.origin ?? 'native-edit',
    ...(meta?.execution ? { execution: meta.execution } : {}),
  });

  store.batchUpdate(
    {
      values: nextValues,
      fieldStates: nextFieldStates,
    },
    meta,
  );

  let externalChanged = false;
  for (const changedPath of changedPaths) {
    if (clearExternalErrorsForPath(changedPath)) {
      externalChanged = true;
    }
  }

  if (externalChanged) {
    const currentFieldStates = store.getState().fieldStates;
    const nextErrors = rebuildStoreErrorsFromExternal(currentFieldStates);

    const { fieldStates: updatedFieldStates } = mergeFieldStateErrorsWithGuard({
      currentFieldStates,
      nextErrors,
    });
    store.batchUpdate({ fieldStates: updatedFieldStates });
  }

  for (const changedPath of changedPaths) {
    try {
      await revalidateDependents(changedPath, 'change');
    } catch (error) {
      reportDependentRevalidationFailure(changedPath, error);
    }
  }
}

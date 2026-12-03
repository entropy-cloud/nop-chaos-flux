import type { FieldState, ScopeRef } from '@nop-chaos/flux-core';
import { setIn } from '@nop-chaos/flux-core';
import { patchFieldStateInMap } from './form-field-state-patch.js';
import { remapFieldStates, transformArrayIndexedPath } from './form-path-state.js';
import { remapExternalErrors } from './form-runtime-owner-external-errors.js';
import type {
  FormRuntimeInitialStateSlice,
  FormRuntimeStoreScopeState,
  FormRuntimeValidationRunState,
  PendingValidationDebounce,
} from './form-runtime-types.js';
import type { ExternalErrorEntry } from './form-runtime-types.js';
import {
  attachDependentRevalidationFailureHandler,
  defaultReportDependentRevalidationFailure,
} from './form-runtime-values.js';

type ArrayMutationState = FormRuntimeStoreScopeState &
  FormRuntimeInitialStateSlice &
  FormRuntimeValidationRunState & {
    hiddenFields: Set<string>;
    externalErrors: Map<string, ExternalErrorEntry>;
  };

export function remapValidationRunState(
  sharedState: FormRuntimeValidationRunState,
  arrayPath: string,
  transformIndex: (index: number) => number | undefined,
  cancelValidationDebounce: (path: string) => void,
) {
  const prefix = `${arrayPath}.`;

  // P1-MA2.1-022: remapping must be a two-phase write. The old implementation
  // did `delete(path); set(nextPath, value)` per entry while walking chained
  // transforms (prepend/insert/swap/move), so entry `i+1` was overwritten by
  // the shifted value of entry `i` before it was ever read — silently
  // destroying validation runs, debounce timers, and abort controllers for
  // all but the last shifted item. Now: snapshot the affected entries first,
  // delete ALL old keys, then write ALL new keys (and abort/cancel entries
  // whose transform drops them) — the Map identity is preserved for callers
  // holding a reference.
  const validationRuns = sharedState.validationRuns;
  const validationRunMoves: Array<{ from: string; to: string; value: number }> = [];
  const validationRunDeletes: string[] = [];

  for (const [path, value] of Array.from(validationRuns.entries())) {
    if (!path.startsWith(prefix)) {
      continue;
    }

    const nextPath = transformArrayIndexedPath(path, arrayPath, transformIndex);

    if (!nextPath) {
      validationRunDeletes.push(path);
      continue;
    }

    if (nextPath !== path) {
      validationRuns.delete(path);
      if (value !== undefined) {
        validationRunMoves.push({ from: path, to: nextPath, value });
      }
    }
  }

  for (const path of validationRunDeletes) {
    validationRuns.delete(path);
  }
  for (const move of validationRunMoves) {
    validationRuns.set(move.to, move.value);
  }

  const pendingValidationDebounces = sharedState.pendingValidationDebounces;
  const pendingMoves: Array<{ from: string; to: string; pending: PendingValidationDebounce }> = [];
  const pendingDeletes: string[] = [];

  for (const [path, pending] of Array.from(pendingValidationDebounces.entries())) {
    if (!path.startsWith(prefix)) {
      continue;
    }

    const nextPath = transformArrayIndexedPath(path, arrayPath, transformIndex);

    if (!nextPath) {
      pendingDeletes.push(path);
      cancelValidationDebounce(path);
      continue;
    }

    if (!pending) {
      continue;
    }

    if (nextPath !== path) {
      pendingDeletes.push(path);
      pendingMoves.push({ from: path, to: nextPath, pending });
    }
  }

  for (const path of pendingDeletes) {
    pendingValidationDebounces.delete(path);
  }
  for (const move of pendingMoves) {
    pendingValidationDebounces.set(move.to, move.pending);
  }

  const validationAbortControllers = sharedState.validationAbortControllers;

  if (!validationAbortControllers) {
    return;
  }

  const abortDeletes: string[] = [];
  const abortMoves: Array<{ from: string; to: string; controller: AbortController }> = [];

  for (const [path, controller] of Array.from(validationAbortControllers.entries())) {
    if (!path.startsWith(prefix)) {
      continue;
    }

    const nextPath = transformArrayIndexedPath(path, arrayPath, transformIndex);

    if (!controller) {
      continue;
    }

    if (!nextPath) {
      abortDeletes.push(path);
      controller.abort();
      continue;
    }

    if (nextPath !== path) {
      abortDeletes.push(path);
      abortMoves.push({ from: path, to: nextPath, controller });
    }
  }

  for (const path of abortDeletes) {
    validationAbortControllers.delete(path);
  }
  for (const move of abortMoves) {
    validationAbortControllers.set(move.to, move.controller);
  }
}

export function remapInitialFieldState(
  sharedState: FormRuntimeInitialStateSlice,
  arrayPath: string,
  transformIndex: (index: number) => number | undefined,
) {
  const nextInitialValues: Record<string, unknown> = {};
  const nextDirty: Record<string, boolean> = {};

  for (const [path, value] of Object.entries(sharedState.initialFieldState.initialValues)) {
    const nextPath = transformArrayIndexedPath(path, arrayPath, transformIndex);

    if (nextPath) {
      nextInitialValues[nextPath] = value;
    }
  }

  for (const [path, value] of Object.entries(sharedState.initialFieldState.dirty)) {
    const nextPath = transformArrayIndexedPath(path, arrayPath, transformIndex);

    if (nextPath && value) {
      nextDirty[nextPath] = true;
    }
  }

  sharedState.initialFieldState.initialValues = nextInitialValues;
  sharedState.initialFieldState.dirty = nextDirty;
}

export function remapHiddenFields(
  hiddenFields: Set<string>,
  arrayPath: string,
  transformIndex: (index: number) => number | undefined,
) {
  const nextHiddenFields = new Set<string>();

  for (const path of hiddenFields) {
    const nextPath = transformArrayIndexedPath(path, arrayPath, transformIndex);

    if (nextPath) {
      nextHiddenFields.add(nextPath);
    }
  }

  hiddenFields.clear();

  for (const path of nextHiddenFields) {
    hiddenFields.add(path);
  }
}

export function remapArrayFieldState(
  arrayPath: string,
  transformIndex: (index: number) => number | undefined,
  state: { fieldStates: Record<string, FieldState> },
): { fieldStates: Record<string, FieldState> } {
  return {
    fieldStates: remapFieldStates(state.fieldStates, arrayPath, transformIndex),
  };
}

export function replaceManagedArrayValue(input: {
  arrayPath: string;
  nextValue: unknown[];
  state: { values: Record<string, any>; fieldStates: Record<string, FieldState> };
  initialFieldState: FormRuntimeInitialStateSlice['initialFieldState'];
  remappedState: { fieldStates: Record<string, FieldState> };
}) {
  const baseline = input.initialFieldState.initialValues[input.arrayPath];
  const isDirty = !Object.is(baseline, input.nextValue);

  // Pre-clears validating/errors and re-grafts dirty on the existing entry;
  // a fresh graft ({ dirty: true }) is created when the array path had no
  // field state and the new value is dirty.
  const nextFieldStates = patchFieldStateInMap({
    fieldStates: input.remappedState.fieldStates,
    path: input.arrayPath,
    patch: {
      validating: undefined,
      errors: undefined,
      dirty: isDirty ? true : undefined,
    },
  });

  return {
    values: setIn(input.state.values, input.arrayPath, input.nextValue),
    fieldStates: nextFieldStates,
  };
}

export function executeArrayMutation(ctx: {
  sharedState: ArrayMutationState;
  scope: ScopeRef;
  formId?: string;
  setLastChange?: (change: import('@nop-chaos/flux-core').ScopeChange) => void;
  getArrayValue: (path: string) => unknown;
  arrayPath: string;
  arrayOperation: (current: unknown[]) => unknown[];
  indexTransform: (candidateIndex: number) => number | undefined;
  cancelValidationDebounce: (path: string) => void;
  revalidateDependents: (
    path: string,
    reason?: import('@nop-chaos/flux-core').ValidationReason,
  ) => Promise<void>;
  reportDependentRevalidationFailure?: (path: string, error: unknown) => void;
}): void {
  const currentValue = ctx.getArrayValue(ctx.arrayPath);
  const currentArray = Array.isArray(currentValue) ? currentValue : [];
  const nextValue = ctx.arrayOperation(currentArray);

  ctx.sharedState.validationRuns.set(
    ctx.arrayPath,
    (ctx.sharedState.validationRuns.get(ctx.arrayPath) ?? 0) + 1,
  );
  ctx.cancelValidationDebounce(ctx.arrayPath);

  const state = ctx.sharedState.store.getState();
  const remappedState = remapArrayFieldState(ctx.arrayPath, ctx.indexTransform, state);
  const nextStoreState = replaceManagedArrayValue({
    arrayPath: ctx.arrayPath,
    nextValue,
    state,
    initialFieldState: ctx.sharedState.initialFieldState,
    remappedState,
  });

  ctx.setLastChange?.({
    paths: [ctx.arrayPath],
    sourceScopeId: ctx.formId ?? ctx.scope.id,
    kind: 'update',
  });
  ctx.sharedState.store.batchUpdate(nextStoreState);
  remapValidationRunState(
    ctx.sharedState,
    ctx.arrayPath,
    ctx.indexTransform,
    ctx.cancelValidationDebounce,
  );
  remapInitialFieldState(ctx.sharedState, ctx.arrayPath, ctx.indexTransform);
  remapHiddenFields(ctx.sharedState.hiddenFields, ctx.arrayPath, ctx.indexTransform);
  remapExternalErrors(ctx.sharedState.externalErrors, ctx.arrayPath, ctx.indexTransform);
  attachDependentRevalidationFailureHandler(
    ctx.arrayPath,
    ctx.revalidateDependents(ctx.arrayPath, 'change'),
    ctx.reportDependentRevalidationFailure ?? defaultReportDependentRevalidationFailure,
  );
  // AUDIT-07 contract: a structural array mutation does NOT self-validate the
  // array root's aggregate rules (uniqueBy / atLeastOneFilled / minItems / max).
  // `revalidateDependents` deliberately skips `path === arrayPath`, so aggregate
  // rules are only re-checked when the caller explicitly validates the root.
  // All composite-editor callers (combo / key-value / input-table / array-editor
  // / array-field) comply: they call `validateField(name)` / `validateSubtree
  // (name)` (gated on validateOn) right after the mutation. Validating here
  // unconditionally would publish errors on mutation regardless of validateOn,
  // breaking submit-only validation. Any NEW caller of the runtime array API
  // must validate the root itself.
}

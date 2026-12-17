import type {
  ApplyExternalErrorsInput,
  ApplyScopeChangesInput,
  FieldState,
  FormRuntime,
  FormValidationResult,
  ScopeChange,
  ScopeValidationStateSnapshot,
  ValidationError,
  ValidationReason,
} from '@nop-chaos/flux-core';
import {
  getCompiledValidationDependents,
  setIn,
} from '@nop-chaos/flux-core';
import {
  clearExternalErrorsForPath,
  rebuildStoreErrorsFromExternal,
  storeOwnedExternalErrors,
} from './form-runtime-owner-external-errors.js';
import {
  mergeFieldStateErrors,
} from './form-runtime-owner-field-states.js';
import { patchFieldStateInMap } from './form-field-state-patch.js';
import { disposeOwnerState, refreshCompiledModelState } from './form-runtime-owner-lifecycle.js';
import { isAbortError } from '@nop-chaos/flux-core';
import {
  cancelValidationDebounce,
} from './form-runtime-validation.js';
import { defaultReportDependentRevalidationFailure } from './form-runtime-values.js';
import {
  runOwnerValidationForm,
  runOwnerValidationSubtree,
} from './form-runtime-owner-traversal.js';
import type { ManagedFormRuntimeSharedState } from './form-runtime-types.js';
import {
  computeScopeState as computeScopeStateImpl,
  createLifecycleBlockedValidationResult as createLifecycleBlockedValidationResultImpl,
  supersedeLowerPriorityWork as supersedeLowerPriorityWorkImpl,
} from './form-runtime-owner-validation-utils.js';

export function buildFormOwnerRuntime(input: {
  sharedState: ManagedFormRuntimeSharedState;
  formId: string;
  getCurrentValidation: () => FormRuntime['validation'];
  setCurrentValidation: (validation: FormRuntime['validation']) => void;
  getIsSubmitting: () => boolean;
  getThisForm: () => FormRuntime;
  setLastChange: (change: ScopeChange) => void;
}) {
  function computeScopeState(): ScopeValidationStateSnapshot {
    return computeScopeStateImpl(input.sharedState);
  }

  function createLifecycleBlockedValidationResult(): FormValidationResult {
    return createLifecycleBlockedValidationResultImpl(input.sharedState);
  }

  async function revalidateDependents(path: string, reason: ValidationReason = 'system') {
    const model = input.getCurrentValidation();
    const queue = [...getCompiledValidationDependents(model, path)];
    const dependentPaths: string[] = [];
    const visited = new Set<string>([path]);

    while (queue.length > 0) {
      const dependentPath = queue.shift();
      if (!dependentPath || visited.has(dependentPath)) {
        continue;
      }

      visited.add(dependentPath);
      dependentPaths.push(dependentPath);

      for (const nestedDependent of getCompiledValidationDependents(model, dependentPath)) {
        if (!visited.has(nestedDependent)) {
          queue.push(nestedDependent);
        }
      }
    }

    for (const dependentPath of dependentPaths) {
      if (dependentPath === path) {
        continue;
      }

      input.sharedState.validationRuns.set(
        dependentPath,
        (input.sharedState.validationRuns.get(dependentPath) ?? 0) + 1,
      );
      cancelValidationDebounce(input.sharedState, dependentPath);

      const currentDependentValue = input.sharedState.scope.get(dependentPath);
      const dependentBaseline = input.sharedState.initialFieldState.initialValues[dependentPath];
      const isDirty = !Object.is(dependentBaseline, currentDependentValue);

      const fieldStates = input.sharedState.store.getState().fieldStates;

      // AUDIT-15: do NOT pre-clear `validating` here (the patch touches the
      // dirty key only). Clearing it before batchUpdate opened a microtask
      // flicker where async fields briefly showed not-validating before
      // validateField (below) re-entered its validating lifecycle.
      // validateField owns the validating flag for the whole run.
      const nextFieldStates = patchFieldStateInMap({
        fieldStates,
        path: dependentPath,
        patch: { dirty: isDirty ? true : undefined },
      });

      input.setLastChange({
        paths: ['*'],
        sourceScopeId: input.formId,
        kind: 'update',
      });
      input.sharedState.store.batchUpdate({ fieldStates: nextFieldStates });

      const currentFieldState = input.sharedState.store.getState().fieldStates[dependentPath];
      if (currentFieldState?.touched || currentFieldState?.visited || input.getIsSubmitting()) {
        await input.getThisForm().validateField(dependentPath, reason);
      } else {
        await input.getThisForm().validateField(dependentPath, 'system');
      }
    }
  }

  function applyExternalErrors(inputValue: ApplyExternalErrorsInput): ScopeValidationStateSnapshot {
    storeOwnedExternalErrors({
      inputValue,
      sharedState: input.sharedState,
      isPathOwned: (path) => input.getThisForm().isPathOwned(path),
    });

    const fieldStates = input.sharedState.store.getState().fieldStates;
    const nextErrors = rebuildStoreErrorsFromExternal(input.sharedState, fieldStates);

    const nextFieldStates = mergeFieldStateErrors({ currentFieldStates: fieldStates, nextErrors });
    input.setLastChange({
      paths: ['*'],
      sourceScopeId: input.formId,
      kind: 'update',
    });
    input.sharedState.store.batchUpdate({ fieldStates: nextFieldStates });

    return computeScopeState();
  }

  function supersedeLowerPriorityWork(prefix?: string): void {
    supersedeLowerPriorityWorkImpl(input.sharedState, prefix);
  }

  async function applyChangesAndRevalidate(
    inputValue: ApplyScopeChangesInput,
  ): Promise<FormValidationResult> {
    if (input.sharedState.lifecycleState === 'disposed') {
      return createLifecycleBlockedValidationResult();
    }

    const { writes, changedPaths, reason } = inputValue;
    const invalidPaths = Array.from(
      new Set([
        ...Object.keys(writes).filter((path) => !input.getThisForm().isPathOwned(path)),
        ...changedPaths.filter((path) => !input.getThisForm().isPathOwned(path)),
      ]),
    );

    if (invalidPaths.length > 0) {
      const errors = invalidPaths.map((path) => ({
        path,
        ownerPath: path,
        rule: 'required' as const,
        message: `Path "${path}" is not owned by form "${input.formId}".`,
        sourceKind: 'form' as const,
      }));

      const fieldErrors = Object.fromEntries(errors.map((error) => [error.path, [error]]));
      return { ok: false, errors, fieldErrors };
    }

    const state = input.sharedState.store.getState();
    let nextValues = state.values;

    for (const [path, value] of Object.entries(writes)) {
      nextValues = setIn(nextValues, path, value);
      input.sharedState.validationRuns.set(
        path,
        (input.sharedState.validationRuns.get(path) ?? 0) + 1,
      );
      cancelValidationDebounce(input.sharedState, path);
    }

    input.setLastChange({
      paths: changedPaths.length > 0 ? changedPaths : ['*'],
      sourceScopeId: input.formId,
      kind: 'update',
    });
    input.sharedState.store.batchUpdate({ values: nextValues });

    let externalErrorsChanged = false;
    for (const path of new Set([...Object.keys(writes), ...changedPaths])) {
      if (clearExternalErrorsForPath({ name: path, sharedState: input.sharedState, getThisForm: input.getThisForm })) {
        externalErrorsChanged = true;
      }
    }

    if (externalErrorsChanged) {
      const currentFieldStates = input.sharedState.store.getState().fieldStates;
      const nextErrors = rebuildStoreErrorsFromExternal(input.sharedState, currentFieldStates);
      const nextFieldStates = mergeFieldStateErrors({ currentFieldStates, nextErrors });
      input.setLastChange({
        paths: ['*'],
        sourceScopeId: input.formId,
        kind: 'update',
      });
      input.sharedState.store.batchUpdate({ fieldStates: nextFieldStates });
    }

    const changedPathResults = new Map<string, ValidationError[]>();

    // M-09: the third dependent-revalidation entry. A throwing dependent
    // revalidation is routed through the same owner diagnostics seam as
    // `validateForm`/`validateFormPath` (and `executeSetValues`'s
    // attachDependentRevalidationFailureHandler) instead of rejecting this
    // entry bare. The failure is reported via reportDependentRevalidationFailure
    // and surfaced as a form-level error so submit stays blocked, mirroring the
    // other two entries.
    const reportFailure =
      input.sharedState.inputValue.reportDependentRevalidationFailure ??
      defaultReportDependentRevalidationFailure;
    const dependentRevalidationErrors: ValidationError[] = [];

    // FM-010: the fifth convergence entry. The change branch awaited
    // `validateField` bare — a throwing async validator rejected this whole
    // entry. Same containment as the dependent pass below: AbortError
    // rethrown, everything else reported and surfaced as a form-level error.
    if (reason === 'change') {
      for (const path of changedPaths) {
        try {
          const result = await input.getThisForm().validateField(path, reason);

          if (!result.ok) {
            changedPathResults.set(path, result.errors);
          }
        } catch (error) {
          if (isAbortError(error)) {
            throw error;
          }

          reportFailure(path, error);
          dependentRevalidationErrors.push({
            path,
            ownerPath: path,
            message: 'Field validation failed due to an internal error',
            rule: 'async' as const,
            sourceKind: 'form' as const,
            cause: error,
          });
        }
      }
    }

    for (const path of changedPaths) {
      try {
        await revalidateDependents(path, reason);
      } catch (error) {
        if (isAbortError(error)) {
          throw error;
        }

        reportFailure(path, error);
        dependentRevalidationErrors.push({
          path,
          ownerPath: path,
          message: 'Dependent revalidation failed due to an internal error',
          rule: 'async' as const,
          sourceKind: 'form' as const,
          cause: error,
        });
      }
    }

    if (reason === 'change') {
      const fieldStates = input.sharedState.store.getState().fieldStates;
      const fieldErrors: Record<string, ValidationError[]> = {};
      const errors: ValidationError[] = [...dependentRevalidationErrors];

       for (const [path, pathErrors] of changedPathResults.entries()) {
        if (pathErrors.length > 0) {
          fieldErrors[path] = pathErrors;
          errors.push(...pathErrors);
        }
      }

      for (const [path, fs] of Object.entries(fieldStates)) {
        if (changedPathResults.has(path)) {
          continue;
        }

        if (fs.errors && fs.errors.length > 0) {
          fieldErrors[path] = fs.errors;
          errors.push(...fs.errors);
        }
      }

      return { ok: errors.length === 0, errors, fieldErrors };
    }

    if (dependentRevalidationErrors.length > 0) {
      const formResult = await input.getThisForm().validateForm(reason);
      return {
        ...formResult,
        ok: false,
        errors: [...formResult.errors, ...dependentRevalidationErrors],
      };
    }

    return input.getThisForm().validateForm(reason);
  }

  async function validateForm(reason?: ValidationReason, options?: { signal?: AbortSignal }) {
    return runOwnerValidationForm({
      sharedState: input.sharedState,
      formId: input.formId,
      reason,
      options,
      getCurrentValidation: input.getCurrentValidation,
      setLastChange: input.setLastChange,
      createLifecycleBlockedValidationResult,
      supersedeLowerPriorityWork,
    });
  }

  async function validateSubtree(
    path: string,
    reason?: ValidationReason,
    options?: { signal?: AbortSignal },
  ) {
    return runOwnerValidationSubtree(
      {
        sharedState: input.sharedState,
        formId: input.formId,
        reason,
        options,
        getCurrentValidation: input.getCurrentValidation,
        setLastChange: input.setLastChange,
        createLifecycleBlockedValidationResult,
        supersedeLowerPriorityWork,
      },
      path,
    );
  }

  function refreshCompiledModel(newModel: FormRuntime['validation']) {
    refreshCompiledModelState({
      sharedState: input.sharedState,
      getCurrentValidation: input.getCurrentValidation,
      setCurrentValidation: input.setCurrentValidation,
      newModel,
      formId: input.formId,
      setLastChange: input.setLastChange,
    });
  }

  function dispose() {
    disposeOwnerState({
      sharedState: input.sharedState,
      formId: input.formId,
      setLastChange: input.setLastChange,
    });
  }

  return {
    computeScopeState,
    revalidateDependents,
    rebuildStoreErrorsFromExternal: (fieldStates: Record<string, FieldState>) =>
      rebuildStoreErrorsFromExternal(input.sharedState, fieldStates),
    clearExternalErrorsForPath: (name: string) =>
      clearExternalErrorsForPath({
        name,
        sharedState: input.sharedState,
        getThisForm: input.getThisForm,
      }),
    applyExternalErrors,
    supersedeLowerPriorityWork,
    applyChangesAndRevalidate,
    validateForm,
    validateSubtree,
    refreshCompiledModel,
    dispose,
  };
}

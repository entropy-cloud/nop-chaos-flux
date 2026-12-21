import type {
  FormRuntime,
  FormValidationResult,
  ScopeChange,
  ValidationError,
  ValidationReason,
} from '@nop-chaos/flux-core';
import {
  getCompiledValidationField,
  getCompiledValidationTraversalOrder,
  isAbortError,
  validationErrorsEqual,
} from '@nop-chaos/flux-core';
import type { FieldState } from '@nop-chaos/flux-core';
import { mergeFieldStateErrorsWithGuard } from './form-runtime-owner-field-states.js';
import {
  isLifecycleTransitional,
  validatePath,
  validateSubtreeByNode,
  waitForActiveLifecycle,
} from './form-runtime-validation.js';
import { assignValidatedPathErrors } from './form-runtime-validation-array-template.js';
import { defaultReportDependentRevalidationFailure } from './form-runtime-values.js';
import { collectSubtreeValidationTargets } from './form-runtime-subtree.js';
import type { ManagedFormRuntimeSharedState } from './form-runtime-types.js';

/**
 * Explicit context seam for the owner validation traversals extracted from
 * `buildFormOwnerRuntime` (code-health wave 1, plan
 * 2026-12-16-code-health-wave-1-plan Phase 4). The owner closure carries
 * shared mutable aggregation state — errors/fieldErrors/validatedPaths/
 * captureSideEffectErrors scan caches (the GV-4a oversized-exemption
 * rationale) — that state stays LOCAL to `runOwnerValidationForm` below; the
 * seam only carries the closure's external dependencies.
 */
interface OwnerTraversalContext {
  sharedState: ManagedFormRuntimeSharedState;
  formId: string;
  reason: ValidationReason | undefined;
  options: { signal?: AbortSignal } | undefined;
  getCurrentValidation: () => FormRuntime['validation'];
  setLastChange: (change: ScopeChange) => void;
  createLifecycleBlockedValidationResult: () => FormValidationResult;
  supersedeLowerPriorityWork: (prefix?: string) => void;
}

/**
 * DUP-2: the two dependent-validation catch blocks (validateFormPath and
 * validateRegisteredChildren) published the identical error object — one
 * publisher so they cannot drift.
 */
function pushDependentValidationFailure(
  ctx: Pick<OwnerTraversalContext, 'sharedState'>,
  errors: ValidationError[],
  path: string,
  ownerPath: string,
  error: unknown,
): void {
  const reportFailure =
    ctx.sharedState.inputValue.reportDependentRevalidationFailure ??
    defaultReportDependentRevalidationFailure;
  reportFailure(path, error);
  errors.push({
    path,
    ownerPath,
    message: `Validation failed due to an internal error: ${error instanceof Error ? error.message : String(error)}`,
    rule: 'async' as const,
    sourceKind: 'form' as const,
    cause: error,
  });
}

export async function runOwnerValidationForm(
  ctx: OwnerTraversalContext,
): Promise<FormValidationResult> {
  const { reason, options } = ctx;

  if (reason === 'submit' || reason === 'commit') {
    ctx.supersedeLowerPriorityWork();
  }

  let currentValidation = ctx.getCurrentValidation();

  // AUDIT-14: gate on lifecycle even when a compiled model already exists,
  // mirroring validatePath (which always checks isLifecycleTransitional).
  // Previously this waited only when no model was compiled yet.
  if (!currentValidation || isLifecycleTransitional(ctx.sharedState)) {
    const lifecycleActive = await waitForActiveLifecycle(ctx.sharedState);
    if (!lifecycleActive) {
      return ctx.createLifecycleBlockedValidationResult();
    }

    currentValidation = ctx.getCurrentValidation();
  }

  if (!currentValidation && ctx.sharedState.runtimeFieldRegistrations.size === 0) {
    return {
      ok: true,
      errors: [],
      fieldErrors: {},
    } as FormValidationResult;
  }

  const fieldErrors: Record<string, ValidationError[]> = {};
  const errors: ValidationError[] = [];
  const validatedPaths = new Set<string>();
  const pathsToPreserve = new Set<string>();
  // Plan 550 / IS-combo-editor-001: an array-template child validation
  // reports one error per instance under the instance path. The same
  // logical error can reach this aggregate twice through clone boundaries
  // (template-path result + the instance fieldState tail-scan below);
  // dedupe on the error identity triple so each finding is reported once.
  const reportedValidationErrorKeys = new Set<string>();

  const validationErrorDedupeKey = (error: ValidationError) =>
    `${error.path}\u0000${error.ruleId ?? ''}\u0000${error.message}`;

  function pushAggregateErrors(pathErrors: ValidationError[] | undefined) {
    if (!pathErrors || pathErrors.length === 0) {
      return;
    }
    const fresh = pathErrors.filter(
      (error) => !reportedValidationErrorKeys.has(validationErrorDedupeKey(error)),
    );
    if (fresh.length === 0) {
      return;
    }
    for (const error of fresh) {
      reportedValidationErrorKeys.add(validationErrorDedupeKey(error));
    }
    errors.push(...fresh);
  }

  const validationPaths = getCompiledValidationTraversalOrder(currentValidation);

  let scannedFieldStates: Record<string, FieldState> | undefined;
  let scannedPathsWithErrors: string[] = [];

  function captureSideEffectErrors(validatedPath: string) {
    const currentFieldStates = ctx.sharedState.store.getState().fieldStates;
    if (currentFieldStates !== scannedFieldStates) {
      scannedPathsWithErrors = [];
      for (const path in currentFieldStates) {
        if (currentFieldStates[path]?.errors) {
          scannedPathsWithErrors.push(path);
        }
      }
      scannedFieldStates = currentFieldStates;
    }

    for (const path of scannedPathsWithErrors) {
      if (validatedPaths.has(path)) {
        continue;
      }

      if (path === validatedPath || path.startsWith(`${validatedPath}.`)) {
        pathsToPreserve.add(path);
      }
    }
  }

  async function validateFormPath(path: string) {
    validatedPaths.add(path);

    try {
      if (options?.signal?.aborted) {
        throw Object.assign(new Error('Validation aborted'), { name: 'AbortError' });
      }

      const result = await validatePath(ctx.sharedState, path, reason, options);
      if (!result.ok) {
        assignValidatedPathErrors(ctx.sharedState, fieldErrors, path, result.errors);
        pushAggregateErrors(result.errors);
      }
    } catch (error) {
      if (isAbortError(error)) {
        throw error;
      }

      console.error(`[flux-runtime] Field validation threw for path "${path}":`, error);
      // V18 / M-09: a failure (async transport/infrastructure failure or a
      // validator programming error) reaching the aggregate `validateForm`
      // entry is routed through the same owner diagnostics seam as the
      // dependent-revalidation path (`reportDependentRevalidationFailure` ->
      // env.monitor.onError + env.notify). It is NOT converted into a
      // field-addressed error: such a failure is not a value problem the
      // user can fix by editing the field, so a field red text would be
      // misleading. All three dependent-revalidation entries now converge on
      // this seam: this `validateForm`/`validateFormPath` entry, the
      // `executeSetValues` entry (via attachDependentRevalidationFailureHandler),
      // and the `applyChangesAndRevalidate` entry (via its revalidateDependents
      // family). The form result is still marked not-ok (form-level error
      // below) so submit does not silently proceed on unknown validation state.
      pushDependentValidationFailure(ctx, errors, path, path, error);
    }

    captureSideEffectErrors(path);
  }

  for (const path of validationPaths) {
    await validateFormPath(path);
  }

  async function validateRegisteredChildren(
    registration: import('@nop-chaos/flux-core').RuntimeFieldRegistration,
  ) {
    if (!registration.validateChild || !registration.childPaths?.length) return;
    // FM-2 plan 643 P1-2: this is the fourth dependent-validation entry and
    // used to `await validatePath` bare — a throwing user validator (or
    // async-rule transport failure) rejected validateForm /
    // applyChangesAndRevalidate outright, breaking the V18/M-09 three-entry
    // convergence contract. Same containment as validateFormPath: AbortError
    // passes through, everything else routes through the
    // reportDependentRevalidationFailure seam and becomes a form-level error
    // so submit stays blocked on unknown validation state.
    for (const childPath of registration.childPaths) {
      validatedPaths.add(childPath);
      try {
        const result = await validatePath(ctx.sharedState, childPath, reason, options);
        if (!result.ok) {
          fieldErrors[childPath] = result.errors;
          errors.push(...result.errors);
        }
      } catch (error) {
        if (isAbortError(error)) {
          throw error;
        }
        console.error(`[flux-runtime] Child validation threw for path "${childPath}":`, error);
        pushDependentValidationFailure(ctx, errors, childPath, registration.path, error);
      }
      captureSideEffectErrors(childPath);
    }
  }

  for (const entry of ctx.sharedState.runtimeFieldRegistrations.values()) {
    const { registration } = entry;
    const path = registration.path;
    validatedPaths.add(path);

    if (options?.signal?.aborted) {
      throw Object.assign(new Error('Validation aborted'), { name: 'AbortError' });
    }

    if (getCompiledValidationField(currentValidation, path)) {
      await validateRegisteredChildren(registration);
      captureSideEffectErrors(path);
      continue;
    }

    if (!registration.validate) {
      await validateRegisteredChildren(registration);
      captureSideEffectErrors(path);
      continue;
    }

    await validateFormPath(path);

    await validateRegisteredChildren(registration);
    captureSideEffectErrors(path);
  }

  const currentFieldStates = ctx.sharedState.store.getState().fieldStates;
  const preservedErrors: Record<string, ValidationError[]> = {};

  for (const [path, fs] of Object.entries(currentFieldStates)) {
    const pathErrors = fs.errors;
    if (!pathErrors) continue;

    if (!validatedPaths.has(path) && !pathsToPreserve.has(path)) {
      preservedErrors[path] = pathErrors;
      continue;
    }

    const nextFieldErrors = fieldErrors[path];
    if (nextFieldErrors) {
      preservedErrors[path] = nextFieldErrors;
      continue;
    }

    preservedErrors[path] = pathErrors;
  }

  const mergedErrors = {
    ...preservedErrors,
    ...fieldErrors,
  };

  const nextFieldStatesResult = mergeFieldStateErrorsWithGuard({
    currentFieldStates,
    nextErrors: mergedErrors,
    errorsEqualGuard: validationErrorsEqual,
  });
  if (nextFieldStatesResult.changed) {
    ctx.setLastChange({
      paths: ['*'],
      sourceScopeId: ctx.formId,
      kind: 'update',
    });
    ctx.sharedState.store.batchUpdate({ fieldStates: nextFieldStatesResult.fieldStates });
  }

  const finalFieldStates = ctx.sharedState.store.getState().fieldStates;

  for (const path of validatedPaths) {
    if (fieldErrors[path]) {
      continue;
    }

    const pathErrors = finalFieldStates[path]?.errors;
    if (!pathErrors || pathErrors.length === 0) {
      continue;
    }

    fieldErrors[path] = pathErrors;
    pushAggregateErrors(pathErrors);
  }

  for (const path of pathsToPreserve) {
    if (fieldErrors[path]) {
      continue;
    }

    const pathErrors = finalFieldStates[path]?.errors;
    if (!pathErrors || pathErrors.length === 0) {
      continue;
    }

    fieldErrors[path] = pathErrors;
    pushAggregateErrors(pathErrors);
  }

  return {
    ok: errors.length === 0,
    errors,
    fieldErrors,
  } as FormValidationResult;
}

export async function runOwnerValidationSubtree(
  ctx: OwnerTraversalContext,
  path: string,
): Promise<FormValidationResult> {
  const { reason, options } = ctx;

  if (reason === 'submit' || reason === 'commit') {
    ctx.supersedeLowerPriorityWork(path);
  }

  let currentValidation = ctx.getCurrentValidation();

  // AUDIT-14: gate on lifecycle even when a compiled model exists, mirroring
  // validatePath (which always checks isLifecycleTransitional). Previously
  // this waited only when no model was compiled yet.
  if (!currentValidation || isLifecycleTransitional(ctx.sharedState)) {
    const lifecycleActive = await waitForActiveLifecycle(ctx.sharedState);
    if (!lifecycleActive) {
      return ctx.createLifecycleBlockedValidationResult();
    }

    currentValidation = ctx.getCurrentValidation();
  }

  if (!currentValidation) {
    const targetPaths = collectSubtreeValidationTargets(ctx.sharedState, path);
    if (targetPaths.length === 0) {
      return {
        ok: true,
        errors: [],
        fieldErrors: {},
      } as FormValidationResult;
    }

    const errors: ValidationError[] = [];
    const fieldErrors: Record<string, ValidationError[]> = {};

    for (const targetPath of targetPaths) {
      if (options?.signal?.aborted) {
        throw Object.assign(new Error('Validation aborted'), { name: 'AbortError' });
      }

      const result = await validatePath(ctx.sharedState, targetPath, reason, options);

      if (!result.ok) {
        fieldErrors[targetPath] = result.errors;
        errors.push(...result.errors);
      }
    }

    return {
      ok: errors.length === 0,
      errors,
      fieldErrors,
    } as FormValidationResult;
  }

  const nodeResult = await validateSubtreeByNode(ctx.sharedState, path, reason, options);

  if (nodeResult) {
    return nodeResult;
  }

  const targetPaths = collectSubtreeValidationTargets(ctx.sharedState, path);
  const errors: ValidationError[] = [];
  const fieldErrors: Record<string, ValidationError[]> = {};

  for (const targetPath of targetPaths) {
    if (options?.signal?.aborted) {
      throw Object.assign(new Error('Validation aborted'), { name: 'AbortError' });
    }

    const result = await validatePath(ctx.sharedState, targetPath, reason, options);

    if (!result.ok) {
      fieldErrors[targetPath] = result.errors;
      errors.push(...result.errors);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    fieldErrors,
  } as FormValidationResult;
}

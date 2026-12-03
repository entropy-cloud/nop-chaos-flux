import type {
  ApplyExternalErrorsInput,
  ApplyScopeChangesInput,
  ChildValidationContractRegistration,
  FieldRegistrationHandle,
  FormLifecycleHandlers,
  FormRuntime,
  FormValidationResult,
  RuntimeFieldRegistration,
  ScopeChange,
  ScopeValidationStateSnapshot,
} from '@nop-chaos/flux-core';
import {
  getCompiledValidationDependents,
  getCompiledValidationField,
  getCompiledValidationTraversalOrder,
  getCompiledValidationNode,
} from '@nop-chaos/flux-core';
import { createFormStore } from './form-store.js';
import { createOwnedFormStore } from './form-store-owned.js';
import { createAsyncGovernanceStore } from './async-data/async-governance.js';
import { buildFormOwnerRuntime } from './form-runtime-owner.js';
import {
  buildArrayMutationContext,
  computeCanSubmitState,
  createAllTouchedComputer,
} from './form-runtime-derived-state.js';
import { buildInitialFieldState } from './form-runtime-state.js';
import {
  buildFormStatusSummary,
  createInitialFormScopeChange,
  createFormScopeWithBinding,
} from './form-runtime-status.js';
import { mergeFieldStateErrors } from './form-runtime-owner-field-states.js';
import {
  cancelAllValidationDebounces,
  cancelValidationDebounce,
  validatePath,
} from './form-runtime-validation.js';
import type {
  CreateManagedFormRuntimeInput,
  ManagedFormRuntimeSharedState,
} from './form-runtime-types.js';
import {
  applyFieldValuePatch,
  notifyFieldHidden,
  registerField,
  updateFieldRegistration,
} from './form-runtime-field-ops.js';
import { executeFormSubmit } from './form-runtime-submit-flow.js';
import {
  executeSetValues,
  attachDependentRevalidationFailureHandler,
  defaultReportDependentRevalidationFailure,
} from './form-runtime-values.js';
import {
  appendValueOp,
  prependValueOp,
  insertValueOp,
  removeValueOp,
  moveValueOp,
  swapValueOp,
  replaceValueOp,
  type ArrayMutationContext,
} from './form-runtime-array-ops.js';
import { createStoreBackedScopeAdapter } from './store-backed-scope-adapter.js';
import { toRecord } from './scope.js';
import { markPublicationOwner, publishOwnerStatus, releasePublicationOwner } from './status-owner.js';

function formStatusSummaryEqual(
  left: import('@nop-chaos/flux-core').FormStatusSummary | undefined,
  right: import('@nop-chaos/flux-core').FormStatusSummary,
): boolean {
  return (
    left !== undefined &&
    left.id === right.id &&
    left.name === right.name &&
    left.submitting === right.submitting &&
    left.validating === right.validating &&
    left.dirty === right.dirty &&
    left.touched === right.touched &&
    left.visited === right.visited &&
    left.valid === right.valid &&
    left.invalid === right.invalid &&
    left.hasErrors === right.hasErrors &&
    left.errorCount === right.errorCount
  );
}

export function createManagedFormRuntime(inputValue: CreateManagedFormRuntimeInput): FormRuntime {
  const formId = inputValue.id ?? `${inputValue.parentScope?.id ?? 'scope'}-form`;
  const store =
    inputValue.existingStore !== undefined
      ? createOwnedFormStore(inputValue.existingStore, formId)
      : createFormStore(inputValue.initialValues ?? {}, { runtimeId: inputValue.runtimeId });
  const formName = inputValue.name;
  const validationRuns = new Map<string, number>();
  const pendingValidationDebounces = new Map<
    string,
    {
      timer: ReturnType<typeof setTimeout>;
      resolve: (run: boolean) => void;
      reject: (error: unknown) => void;
    }
  >();
  const runtimeFieldRegistrations = new Map<
    string,
    import('./form-runtime-types.js').RegisteredFieldEntry
  >();
  const pathToRegistrationId = new Map<string, string>();
  const childPathToRegistrationId = new Map<string, string>();
  const validationAsyncGovernance = createAsyncGovernanceStore();
  // plan 549 (IS-component-handles-002): creation-time defaults — the anchor
  // for reset() without explicit values (resetting to {} wiped every field).
  const creationInitialValues = inputValue.initialValues ?? {};
  const initialFieldState = buildInitialFieldState(
    creationInitialValues,
    inputValue.validation,
  );
  const defaultValidationTriggers = inputValue.validation?.behavior.triggers ?? ['blur'];
  const submittingDelay = inputValue.submittingDelay ?? 0;
  let lifecycleHandlers: FormLifecycleHandlers | undefined = inputValue.lifecycle;

  let isSubmittingInternal = false;
  let lastChange: ScopeChange = createInitialFormScopeChange(formId);
  let currentValidation = inputValue.validation;
  let nextChangeRevision = lastChange.revision ?? 0;
  let clearExternalPublication: (() => void) | undefined;
  let refreshHandler: (() => Promise<void>) | undefined;

  function setLastChange(change: ScopeChange) {
    nextChangeRevision += 1;
    lastChange = {
      ...change,
      revision: change.revision ?? nextChangeRevision,
    };
  }

  const scope =
    inputValue.existingScope ??
    createStoreBackedScopeAdapter({
      id: formId,
      path: inputValue.scopePath ?? `${inputValue.parentScope?.path ?? '$root'}.form`,
      ...(inputValue.runtimeId !== undefined ? { runtimeId: inputValue.runtimeId } : {}),
      parent: inputValue.parentScope,
      getLastChange: () => lastChange,
      setLastChange,
      getSnapshot: () => store.getState().values,
      commitSnapshot: (next) => store.setValues(next),
      subscribeStore: (listener) => store.subscribe(listener),
      readSignal: () => store.getState(),
      subscriptionGate: (nextState, previousState) => {
        // Plan 552 (IS-lab-input-password-001): values-only gating left
        // fieldState-only transitions (validation errors attached on
        // submit) invisible to scope subscribers — `${$form.valid}` /
        // `${$form.errorCount}` templates latched their first evaluation.
        // FieldState transitions are low-frequency (first edit/blur,
        // validation runs), so replaying them as a wildcard change keeps
        // the $form binding honest without widening per-keystroke churn.
        if (
          nextState.values === previousState.values &&
          nextState.fieldStates === previousState.fieldStates
        ) {
          return 'skip';
        }
        if (nextState.values === previousState.values) {
          return 'wildcard-replace-emit';
        }
        return 'emit';
      },
      applyUpdate: (path, value) => store.setValue(path, value),
    });

  const runtimeScope =
    inputValue.scopeBinding === 'none'
      ? scope
      : createFormScopeWithBinding({
          scope,
          formId,
          formName,
          getStoreState: () => store.getState(),
          getPendingValidationDebounceCount: () => pendingValidationDebounces.size,
        });

  const sharedState: ManagedFormRuntimeSharedState = {
    inputValue,
    store,
    scope: runtimeScope,
    initialFieldState,
    validationRuns,
    pendingValidationDebounces,
    validationAbortControllers: new Map(),
    validationAsyncGovernance,
    runtimeFieldRegistrations,
    pathToRegistrationId,
    childPathToRegistrationId,
    hiddenFields: new Set(),
    lifecycleState: inputValue.initialLifecycleState ?? 'active',
    modelGeneration: 1,
    modelGenerationListeners: new Set(),
    lifecycleWaiters: new Set(),
    externalErrors: new Map(),
    childContracts: new Map(),
  };

  const formRuntimeRef: { current?: FormRuntime } = {};
  const ownerRuntime = buildFormOwnerRuntime({
    sharedState,
    formId,
    getCurrentValidation: () => currentValidation,
    setCurrentValidation: (validation) => {
      currentValidation = validation;
    },
    getIsSubmitting: () => isSubmittingInternal,
    getThisForm: () => formRuntimeRef.current as FormRuntime,
    setLastChange,
  });
  const computeAllTouched = createAllTouchedComputer({
    store,
    getCurrentValidation: () => currentValidation,
  });

  function buildArrayCtx(): ArrayMutationContext {
    return buildArrayMutationContext({
      sharedState,
      scope,
      store,
      formId,
      setLastChange,
      revalidateDependents: ownerRuntime.revalidateDependents,
      reportDependentRevalidationFailure: inputValue.reportDependentRevalidationFailure,
    });
  }

  function setupExternalPublication() {
    const parentScope = inputValue.parentScope;
    const { statusPath, valuesPath } = inputValue;

    if (!parentScope || (!statusPath && !valuesPath)) {
      return;
    }

    let lastStatusSummary: import('@nop-chaos/flux-core').FormStatusSummary | undefined;
    let lastPublishedValues: Record<string, unknown> | undefined;
    const publicationOwner = {};

    const publish = () => {
      if (statusPath) {
        const summary = buildFormStatusSummary(
          store.getState(),
          formId,
          formName,
          pendingValidationDebounces.size,
        );

        if (!formStatusSummaryEqual(lastStatusSummary, summary)) {
          lastStatusSummary = summary;
          publishOwnerStatus(parentScope, statusPath, summary);
          markPublicationOwner(parentScope, statusPath, publicationOwner);
        }
      }

      if (valuesPath) {
        const values = store.getState().values as Record<string, unknown>;
        if (!Object.is(lastPublishedValues, values)) {
          lastPublishedValues = values;
          parentScope.update(valuesPath, values);
          markPublicationOwner(parentScope, valuesPath, publicationOwner);
        }
      }
    };

    // Plan 550 / IS-form-wizard-001: createManagedFormRuntime runs inside
    // FormRenderer's render (useMemo). The initial publish() writes status/
    // values into the parent scope, which synchronously notifies scope
    // subscribers — a React "setState during render" contract violation in the
    // host tree (observed as "Cannot update a component (NodeRendererResolved)
    // while rendering a different component (FormRenderer)" on wizard step
    // mount). Defer the FIRST publication to a microtask; the subscription
    // below keeps later publications on the store's own (event-time) schedule.
    let publicationActive = true;
    queueMicrotask(() => {
      if (publicationActive) {
        publish();
      }
    });

    const unsubscribe = store.subscribe(publish);
    // Plan 860 (B1): withdraw only what this runtime still owns. A successor
    // runtime (same path, created before this one's deferred dispose) or a
    // third-party writer may have replaced the published value; clearing it
    // unconditionally would blank their data for every sibling reader.
    clearExternalPublication = () => {
      unsubscribe();
      publicationActive = false;
      if (
        statusPath &&
        releasePublicationOwner(parentScope, statusPath, publicationOwner, lastStatusSummary)
      ) {
        publishOwnerStatus(parentScope, statusPath, undefined);
      }
      if (
        valuesPath &&
        releasePublicationOwner(parentScope, valuesPath, publicationOwner, lastPublishedValues)
      ) {
        parentScope.update(valuesPath, undefined);
      }
      clearExternalPublication = undefined;
    };
  }

  const thisForm: FormRuntime = {
    id: formId,
    name: formName,
    store,
    scope: runtimeScope,

    get validation() {
      return currentValidation;
    },

    get lifecycleState() {
      return sharedState.lifecycleState;
    },

    get modelGeneration() {
      return sharedState.modelGeneration;
    },

    get scopeId() {
      return formId;
    },

    get rootPath() {
      return currentValidation?.rootPath ?? '';
    },

    subscribeToModelGeneration(listener) {
      sharedState.modelGenerationListeners.add(listener);
      return () => {
        sharedState.modelGenerationListeners.delete(listener);
      };
    },

    get canSubmit() {
      return computeCanSubmitState({ ownerRuntime: thisForm, sharedState });
    },

    get allTouched() {
      return computeAllTouched();
    },

    getScopeState() {
      return ownerRuntime.computeScopeState();
    },

    getAsyncOwnerDebugSnapshot() {
      return validationAsyncGovernance.getSnapshot();
    },

    getScopeRootErrors() {
      const rootPath = currentValidation?.rootPath ?? '';
      const state = store.getState();
      const rootErrors = state.fieldStates[rootPath]?.errors ?? [];
      return rootErrors.filter(
        (e: import('@nop-chaos/flux-core').ValidationError) => e.sourceKind === 'scope-root',
      );
    },

    isPathOwned(path: string): boolean {
      const rootPath = currentValidation?.rootPath ?? '';
      return path === rootPath || path.startsWith(`${rootPath}.`) || rootPath === '';
    },

    getFieldState(path: string) {
      const state = store.getState();
      const fs = state.fieldStates[path];
      return {
        ownerId: formId,
        path,
        errors: fs?.errors ?? [],
        validating: fs?.validating === true,
      };
    },

    applyExternalErrors(input: ApplyExternalErrorsInput): ScopeValidationStateSnapshot {
      return ownerRuntime.applyExternalErrors(input);
    },

    async applyChangesAndRevalidate(input: ApplyScopeChangesInput): Promise<FormValidationResult> {
      return ownerRuntime.applyChangesAndRevalidate(input);
    },

    refreshCompiledModel(newModel) {
      ownerRuntime.refreshCompiledModel(newModel);
    },

    dispose() {
      clearExternalPublication?.();
      ownerRuntime.dispose();
    },

    registerChildContract(contract: ChildValidationContractRegistration): void {
      sharedState.childContracts.set(contract.childOwnerId, contract);
    },

    unregisterChildContract(childOwnerId: string): void {
      sharedState.childContracts.delete(childOwnerId);
    },

    validateAt(path, reason, options?) {
      return thisForm.validateField(path, reason, options);
    },

    validateAll(reason, options?) {
      return thisForm.validateForm(reason, options);
    },

    setLifecycleHandlers(handlers) {
      lifecycleHandlers = handlers;
    },

    setRefreshHandler(handler) {
      refreshHandler = handler;
    },

    async refresh() {
      await refreshHandler?.();
    },

    registerField(registration: RuntimeFieldRegistration): FieldRegistrationHandle {
      return registerField(sharedState, registration);
    },

    updateFieldRegistration(registrationId, patch) {
      updateFieldRegistration(sharedState, registrationId, patch);
    },

    notifyFieldHidden(path, hidden) {
      notifyFieldHidden(sharedState, path, hidden, currentValidation, (p, v) =>
        thisForm.setValue(p, v),
        (targetPath, reason) => thisForm.validateSubtree(targetPath, reason),
      );
    },

    async validateField(path, reason?, options?) {
      return validatePath(sharedState, path, reason, options);
    },

    async validateForm(reason?, options?) {
      return ownerRuntime.validateForm(reason, options);
    },

    async validateSubtree(path, reason?, options?) {
      return ownerRuntime.validateSubtree(path, reason, options);
    },

    getError(path) {
      return store.getState().fieldStates[path]?.errors;
    },

    isValidating(path) {
      return store.getState().fieldStates[path]?.validating === true;
    },

    isTouched(path) {
      return store.getState().fieldStates[path]?.touched === true;
    },

    isDirty(path) {
      return store.getState().fieldStates[path]?.dirty === true;
    },

    isVisited(path) {
      return store.getState().fieldStates[path]?.visited === true;
    },

    touchField(path) {
      store.setTouched(path, true);
    },

    visitField(path) {
      store.setVisited(path, true);
    },

    clearErrors(path) {
      if (!path) {
        const currentFieldStates = store.getState().fieldStates;
        const clearedFieldStates: Record<string, import('@nop-chaos/flux-core').FieldState> = {};
        for (const [p, fs] of Object.entries(currentFieldStates) as Array<
          [string, import('@nop-chaos/flux-core').FieldState]
        >) {
          if (fs.errors) {
            const { errors: _removed, ...rest } = fs;
            if (Object.keys(rest).length > 0) {
              clearedFieldStates[p] = rest;
            }
          } else {
            clearedFieldStates[p] = fs;
          }
        }
        store.batchUpdate({ fieldStates: clearedFieldStates });
        return;
      }

      store.setPathErrors(path);
    },

    async submit(options?: { interactionId?: string; signal?: AbortSignal }) {
      return executeFormSubmit(
        {
          sharedState,
          ownerRuntime,
          defaultValidationTriggers,
          submittingDelay,
          getIsSubmitting: () => isSubmittingInternal,
          setIsSubmitting: (v) => {
            isSubmittingInternal = v;
          },
          getLifecycleHandlers: () => lifecycleHandlers,
          getCurrentValidation: () => currentValidation,
          validateForm: (reason, submitOptions) =>
            thisForm.validateForm(
              reason as import('@nop-chaos/flux-core').ValidationReason | undefined,
              submitOptions,
            ),
        },
        options,
      );
    },

    reset(values) {
      // No explicit values → restore the creation-time defaults (an
      // argumentless component:reset used to wipe every field to empty).
      const nextValues = values === undefined ? creationInitialValues : toRecord(values);
      const nextInitialFieldState = buildInitialFieldState(nextValues, currentValidation);

      initialFieldState.initialValues = nextInitialFieldState.initialValues;
      cancelAllValidationDebounces(sharedState);
      setLastChange({
        paths: ['*'],
        sourceScopeId: formId,
        kind: 'replace',
      });
      store.batchUpdate({
        values: nextValues,
        fieldStates: {},
        submitting: false,
        submitAttempted: false,
      });
    },

    setValue(name, value, meta) {
      if (sharedState.lifecycleState === 'disposed') return;

      validationRuns.set(name, (validationRuns.get(name) ?? 0) + 1);
      cancelValidationDebounce(sharedState, name);

      const state = store.getState();
      const baseline = initialFieldState.initialValues[name];
      const patch = applyFieldValuePatch(
        sharedState,
        state,
        name,
        value,
        !Object.is(baseline, value),
      );

      setLastChange({
        paths: [name || '*'],
        sourceScopeId: formId,
        kind: 'update',
        origin: meta?.origin ?? 'native-edit',
        ...(meta?.execution ? { execution: meta.execution } : {}),
      });

      store.batchUpdate(
        {
          values: patch.nextValues,
          fieldStates: patch.nextFieldStates,
        },
        meta,
      );

      if (ownerRuntime.clearExternalErrorsForPath(name)) {
        const currentFieldStates = store.getState().fieldStates;
        const nextErrors = ownerRuntime.rebuildStoreErrorsFromExternal(currentFieldStates);

        const updatedFieldStates = mergeFieldStateErrors({ currentFieldStates, nextErrors });
        store.batchUpdate({ fieldStates: updatedFieldStates });
      }

      attachDependentRevalidationFailureHandler(
        name,
        ownerRuntime.revalidateDependents(name, 'change'),
        inputValue.reportDependentRevalidationFailure ?? defaultReportDependentRevalidationFailure,
      );
    },

    setValues(values, meta) {
      executeSetValues(
        {
          sharedState,
          formId,
          setLastChange,
          clearExternalErrorsForPath: ownerRuntime.clearExternalErrorsForPath,
          rebuildStoreErrorsFromExternal: ownerRuntime.rebuildStoreErrorsFromExternal,
          revalidateDependents: ownerRuntime.revalidateDependents,
          reportDependentRevalidationFailure: inputValue.reportDependentRevalidationFailure,
        },
        values,
        meta,
      ).catch((error) => {
        console.error('[form-runtime] executeSetValues unexpected error:', error);
      });
    },

    appendValue(path, value) {
      appendValueOp(buildArrayCtx(), path, value);
    },

    prependValue(path, value) {
      prependValueOp(buildArrayCtx(), path, value);
    },

    insertValue(path, index, value) {
      insertValueOp(buildArrayCtx(), path, index, value);
    },

    removeValue(path, index) {
      removeValueOp(buildArrayCtx(), path, index);
    },

    moveValue(path, from, to) {
      moveValueOp(buildArrayCtx(), path, from, to);
    },

    swapValue(path, a, b) {
      swapValueOp(buildArrayCtx(), path, a, b);
    },

    replaceValue(path, value) {
      replaceValueOp(buildArrayCtx(), path, value);
    },

    getField(path) {
      return getCompiledValidationField(currentValidation, path);
    },

    getDependents(path) {
      return getCompiledValidationDependents(currentValidation, path);
    },

    findByPrefix(prefix) {
      const order = getCompiledValidationTraversalOrder(currentValidation);
      return order.filter((p) => p === prefix || p.startsWith(`${prefix}.`));
    },

    getChildren(path) {
      const node = getCompiledValidationNode(currentValidation, path);
      return node?.children ?? [];
    },
  };

  formRuntimeRef.current = thisForm;
  setupExternalPublication();

  return thisForm;
}

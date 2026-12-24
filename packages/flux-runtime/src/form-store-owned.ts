import type {
  FieldState,
  FormStoreCommitDiagnostic,
  FormStoreDiagnosticsOptions,
  FormStoreDiagnosticsSnapshot,
  FormPathState,
  FormStoreApi,
  FormStoreState,
} from '@nop-chaos/flux-core';
import { validationErrorsEqual } from '@nop-chaos/flux-core';
import {
  computeSummaryFromFieldStates,
  type FormStoreSummaryState,
} from './form-store.js';
import { createStateKernel } from './state-kernel/kernel.js';
import type { LocalCell } from './state-kernel/kernel-contract.js';

type InternalFormStoreState = FormStoreState & {
  summary: FormStoreSummaryState;
};

const ownedFormStoreMetadata = new WeakMap<FormStoreApi, { baseStore: FormStoreApi; ownerId: string }>();
const OWNED_FIELD_STATE_SEPARATOR = '::';

/**
 * D4 (WI3, design §3 mapping row): the owned fieldState region
 * (`ownerId::path` namespace) is held in a kernel `local` cell — writable state
 * outside the base business snapshot — instead of a hand-rolled cache. The
 * encode/decode semantics and the `FormStoreApi` surface are unchanged.
 */
interface OwnedRegionState {
  fieldStates: Record<string, FieldState>;
  summary: FormStoreSummaryState;
}

function createOwnedRegionCell(): LocalCell<OwnedRegionState> {
  return createStateKernel().local<OwnedRegionState>({
    fieldStates: {},
    summary: computeSummaryFromFieldStates({}),
  });
}

function fieldStateEqual(left: FieldState | undefined, right: FieldState | undefined): boolean {
  if (left === right) {
    return true;
  }

  if (!left || !right) {
    return false;
  }

  return (
    left.touched === right.touched &&
    left.dirty === right.dirty &&
    left.visited === right.visited &&
    left.validating === right.validating &&
    validationErrorsEqual(left.errors, right.errors)
  );
}

function fieldStatesEqual(
  left: Record<string, FieldState>,
  right: Record<string, FieldState>,
): boolean {
  if (left === right) {
    return true;
  }

  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);

  if (leftKeys.length !== rightKeys.length) {
    return false;
  }

  for (const key of leftKeys) {
    if (!(key in right) || !fieldStateEqual(left[key], right[key])) {
      return false;
    }
  }

  return true;
}

function visibleFormStateEqual(left: FormStoreState, right: FormStoreState): boolean {
  return (
    left.values === right.values &&
    left.submitting === right.submitting &&
    left.submitAttempted === right.submitAttempted &&
    fieldStatesEqual(left.fieldStates, right.fieldStates)
  );
}

function encodeOwnedFieldStatePath(ownerId: string, path: string): string {
  return `${ownerId}${OWNED_FIELD_STATE_SEPARATOR}${path}`;
}

function decodeOwnedFieldStates(
  fieldStates: Record<string, FieldState>,
  ownerId: string,
): Record<string, FieldState> {
  const prefix = `${ownerId}${OWNED_FIELD_STATE_SEPARATOR}`;
  const next: Record<string, FieldState> = {};

  for (const [key, fieldState] of Object.entries(fieldStates)) {
    if (!key.startsWith(prefix)) {
      continue;
    }

    next[key.slice(prefix.length)] = fieldState;
  }

  return next;
}

function replaceOwnedFieldStates(
  fieldStates: Record<string, FieldState>,
  ownerId: string,
  ownedFieldStates: Record<string, FieldState>,
): Record<string, FieldState> {
  const prefix = `${ownerId}${OWNED_FIELD_STATE_SEPARATOR}`;
  const next: Record<string, FieldState> = {};

  for (const [key, fieldState] of Object.entries(fieldStates)) {
    if (!key.startsWith(prefix)) {
      next[key] = fieldState;
    }
  }

  for (const [path, fieldState] of Object.entries(ownedFieldStates)) {
    next[encodeOwnedFieldStatePath(ownerId, path)] = fieldState;
  }

  return next;
}

function unwrapOwnedFormStore(store: FormStoreApi): FormStoreApi {
  return ownedFormStoreMetadata.get(store)?.baseStore ?? store;
}

function translateOwnedDiagnosticsSnapshot(
  snapshot: FormStoreDiagnosticsSnapshot,
  ownerId: string,
): FormStoreDiagnosticsSnapshot {
  if (!snapshot.enabled) {
    return snapshot;
  }

  const prefix = `${ownerId}${OWNED_FIELD_STATE_SEPARATOR}`;

  return {
    ...snapshot,
    recentCommits: snapshot.recentCommits.map((commit): FormStoreCommitDiagnostic => ({
      ...commit,
      ownerId,
      changedPaths: commit.changedPaths
        .map((path) => {
          if (path === '*' || !path.startsWith(prefix)) {
            return path;
          }

          return path.slice(prefix.length);
        })
        .filter((path) => path === '*' || !path.includes(OWNED_FIELD_STATE_SEPARATOR)),
    })),
  };
}

export function createOwnedFormStore(baseStore: FormStoreApi, ownerId: string): FormStoreApi {
  const resolvedBaseStore = unwrapOwnedFormStore(baseStore);
  const ownedRegionCell = createOwnedRegionCell();
  let cachedBaseFieldStates: Record<string, FieldState> | undefined;
  let cachedOwnedFieldStates: Record<string, FieldState> | undefined;
  let cachedOwnedSummary: FormStoreSummaryState | undefined;
  let cachedComposedState: InternalFormStoreState | undefined;
  let cachedComposedValues: FormStoreState['values'];
  let cachedComposedFieldStates: Record<string, FieldState> | undefined;
  let cachedComposedSubmitting: boolean | undefined;
  let cachedComposedSubmitAttempted: boolean | undefined;

  function getOwnedFieldStates(baseFieldStates: Record<string, FieldState>): Record<string, FieldState> {
    if (cachedBaseFieldStates === baseFieldStates && cachedOwnedFieldStates) {
      return cachedOwnedFieldStates;
    }

    const ownedFieldStates = decodeOwnedFieldStates(baseFieldStates, ownerId);
    cachedBaseFieldStates = baseFieldStates;
    cachedOwnedFieldStates = ownedFieldStates;
    cachedOwnedSummary = computeSummaryFromFieldStates(ownedFieldStates);
    ownedRegionCell.set({ fieldStates: ownedFieldStates, summary: cachedOwnedSummary });
    return ownedFieldStates;
  }

  function getOwnedState(): InternalFormStoreState {
    const state = resolvedBaseStore.getState() as InternalFormStoreState;
    const fieldStates = getOwnedFieldStates(state.fieldStates);
    const ownedRegion = ownedRegionCell.get();

    if (
      cachedComposedState &&
      cachedComposedValues === state.values &&
      cachedComposedFieldStates === fieldStates &&
      cachedComposedSubmitting === state.submitting &&
      cachedComposedSubmitAttempted === state.submitAttempted
    ) {
      return cachedComposedState;
    }

    cachedComposedState = {
      values: state.values,
      fieldStates: ownedRegion.fieldStates,
      submitting: state.submitting,
      submitAttempted: state.submitAttempted,
      summary: ownedRegion.summary,
    };
    cachedComposedValues = state.values;
    cachedComposedFieldStates = ownedRegion.fieldStates;
    cachedComposedSubmitting = state.submitting;
    cachedComposedSubmitAttempted = state.submitAttempted;
    return cachedComposedState;
  }

  const ownedStore: FormStoreApi = {
    getState() {
      return getOwnedState();
    },
    subscribe(listener) {
      let previousState = getOwnedState();

      return resolvedBaseStore.subscribe(() => {
        const nextState = getOwnedState();
        if (visibleFormStateEqual(previousState, nextState)) {
          return;
        }

        previousState = nextState;
        listener();
      });
    },
    subscribeToPath(path, listener) {
      return resolvedBaseStore.subscribeToPaths(
        [path, encodeOwnedFieldStatePath(ownerId, path)],
        listener,
      );
    },
    subscribeToPaths(paths, listener) {
      const ownedPaths = paths.map((path) => encodeOwnedFieldStatePath(ownerId, path));
      return resolvedBaseStore.subscribeToPaths([...paths, ...ownedPaths], listener);
    },
    subscribeToSubmitting(listener) {
      return resolvedBaseStore.subscribeToSubmitting(listener);
    },
    getPathState(path): FormPathState {
      const fieldState = getOwnedState().fieldStates[path];
      return {
        errors: fieldState?.errors,
        validating: fieldState?.validating === true,
        touched: fieldState?.touched === true,
        dirty: fieldState?.dirty === true,
        visited: fieldState?.visited === true,
      };
    },
    getFieldState(path) {
      return getOwnedState().fieldStates[path];
    },
    setFieldState(path, state) {
      resolvedBaseStore.setFieldState(encodeOwnedFieldStatePath(ownerId, path), state);
    },
    setValues(values, meta) {
      resolvedBaseStore.setValues(values, meta);
    },
    setValue(path, value, meta) {
      resolvedBaseStore.setValue(path, value, meta);
    },
    setPathErrors(path, errors) {
      resolvedBaseStore.setPathErrors(encodeOwnedFieldStatePath(ownerId, path), errors);
    },
    setValidating(path, validating) {
      resolvedBaseStore.setValidating(encodeOwnedFieldStatePath(ownerId, path), validating);
    },
    setTouched(path, touched) {
      resolvedBaseStore.setTouched(encodeOwnedFieldStatePath(ownerId, path), touched);
    },
    setDirty(path, dirty) {
      resolvedBaseStore.setDirty(encodeOwnedFieldStatePath(ownerId, path), dirty);
    },
    setVisited(path, visited) {
      resolvedBaseStore.setVisited(encodeOwnedFieldStatePath(ownerId, path), visited);
    },
    setSubmitting(submitting) {
      resolvedBaseStore.setSubmitting(submitting);
    },
    setSubmitAttempted(submitAttempted) {
      resolvedBaseStore.setSubmitAttempted(submitAttempted);
    },
    batchUpdate(updates, meta) {
      if (updates.fieldStates === undefined) {
        resolvedBaseStore.batchUpdate(updates, meta);
        return;
      }

      const currentState = resolvedBaseStore.getState();
      resolvedBaseStore.batchUpdate(
        {
          ...updates,
          fieldStates: replaceOwnedFieldStates(currentState.fieldStates, ownerId, updates.fieldStates),
        },
        meta,
      );
    },
    startDiagnosticsSession(options?: FormStoreDiagnosticsOptions) {
      resolvedBaseStore.startDiagnosticsSession(options);
    },
    stopDiagnosticsSession() {
      resolvedBaseStore.stopDiagnosticsSession();
    },
    clearDiagnosticsSession() {
      resolvedBaseStore.clearDiagnosticsSession();
    },
    getDiagnosticsSnapshot() {
      return translateOwnedDiagnosticsSnapshot(resolvedBaseStore.getDiagnosticsSnapshot(), ownerId);
    },
  };

  ownedFormStoreMetadata.set(ownedStore, { baseStore: resolvedBaseStore, ownerId });
  return ownedStore;
}

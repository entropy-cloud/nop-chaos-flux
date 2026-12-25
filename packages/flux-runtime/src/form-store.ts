import type {
  FieldState,
  FormStoreCommitDiagnostic,
  FormStoreCommitDiagnosticKind,
  FormStoreDiagnosticsSnapshot,
  FormPathState,
  FormStoreApi,
  FormStoreState,
} from '@nop-chaos/flux-core';
import { getIn, parsePath, setIn } from '@nop-chaos/flux-core';
import { mergeFieldStatePatch } from './form-field-state-patch.js';
import {
  addSummaryDelta,
  computeSummaryFromFieldStates,
  diffSummaryCounters,
  emptySummary,
  type FormStoreSummaryState,
} from './form-store-summary.js';
import {
  buildChangedKinds,
  buildChangedPaths,
  clampMaxRecentCommits,
  createDiagnosticsSnapshot,
  createDiagnosticsState,
} from './form-store-commit-diagnostics.js';
import { createKernelRecordStore } from './state-kernel/kernel-record-store.js';
import {
  collectChangedValuePaths,
  collectWriteSpineChangedPaths,
  fieldStateEqual,
} from './form-store-value-diff.js';

export type { FormStoreSummaryState };
export { computeSummaryFromFieldStates, summarizeFieldStates } from './form-store-summary.js';

type InternalFormStoreState = FormStoreState & {
  summary: FormStoreSummaryState;
};

function mergeFieldState(
  existing: FieldState | undefined,
  patch: Partial<FieldState>,
): FieldState | undefined {
  return mergeFieldStatePatch(existing, patch);
}

export function createFormStore(
  initialValues: Record<string, any>,
  options?: { runtimeId?: string },
): FormStoreApi {
  const store = createKernelRecordStore<InternalFormStoreState>({
    values: initialValues,
    fieldStates: {},
    submitting: false,
    submitAttempted: false,
    summary: {
      ...emptySummary(),
    },
  });

  const pathListeners = new Map<string, Set<() => void>>();
  const descendantPathListeners = new Map<string, Set<() => void>>();
  const submittingListeners = new Set<() => void>();
  const diagnostics = createDiagnosticsState();

  function captureCommit(input: {
    changedPaths: Iterable<string>;
    changedKinds: Iterable<FormStoreCommitDiagnosticKind>;
    meta?: import('@nop-chaos/flux-core').ScopeWriteMeta;
  }) {
    if (!diagnostics.enabled) {
      return;
    }

    const changedPaths = buildChangedPaths(input.changedPaths);
    const changedKinds = buildChangedKinds(input.changedKinds);

    if (changedPaths.length === 0 && changedKinds.length === 0) {
      return;
    }

    diagnostics.sequence += 1;
    diagnostics.commitCount += 1;

    const meta = input.meta;
    const commit: FormStoreCommitDiagnostic = {
      timestamp: Date.now(),
      sequence: diagnostics.sequence,
      ownerId: 'form-store',
      commitId: `fc-${diagnostics.sequence}`,
      ...(options?.runtimeId !== undefined ? { runtimeId: options.runtimeId } : {}),
      origin: meta?.origin ?? 'native-edit',
      ...(meta?.execution ? { execution: meta.execution } : {}),
      ...(meta?.pathAttributions ? { pathAttributions: meta.pathAttributions } : {}),
      ...(meta?.lateWrite ? { lateWrite: true } : {}),
      changedPaths,
      changedKinds,
    };

    if (diagnostics.recentCommits.length >= diagnostics.maxRecentCommits) {
      diagnostics.recentCommits.shift();
      diagnostics.droppedCommitCount += 1;
    }

    diagnostics.recentCommits.push(commit);
  }

  function getDiagnosticsSnapshot(): FormStoreDiagnosticsSnapshot {
    return createDiagnosticsSnapshot(diagnostics);
  }

  function notifyPathListeners(listeners: Set<() => void> | undefined) {
    if (!listeners) {
      return;
    }

    for (const listener of listeners) {
      listener();
    }
  }

  // P1-MA1.2-001: schema paths may arrive in bracket notation (`items[0].name`)
  // while setIn/parsePath already accept both forms; registry/diff/notify keys
  // must collapse to the canonical dot form so bracket writes and dot writes
  // notify the same listeners.
  function normalizeValuePath(path: string): string {
    return parsePath(path).join('.');
  }

  function notifyPath(path: string) {
    notifyPathListeners(pathListeners.get(normalizeValuePath(path)));
  }

  function pathPrefixes(path: string): readonly string[] {
    const normalized = normalizeValuePath(path);
    const prefixes = [normalized];
    let index = normalized.lastIndexOf('.');

    while (index >= 0) {
      prefixes.push(normalized.slice(0, index));
      index = normalized.lastIndexOf('.', index - 1);
    }

    return prefixes;
  }

  function subscribeToPaths(paths: readonly string[], listener: () => void): () => void {
    if (paths.length === 0) {
      return () => undefined;
    }

    const unsubscribers = paths.map((rawPath) => {
      const path = normalizeValuePath(rawPath);
      let listeners = pathListeners.get(path);
      if (!listeners) {
        listeners = new Set();
        pathListeners.set(path, listeners);
      }
      listeners.add(listener);

      const descendantUnsubscribers = pathPrefixes(path)
        .slice(1)
        .map((prefix) => {
          let descendantListeners = descendantPathListeners.get(prefix);
          if (!descendantListeners) {
            descendantListeners = new Set();
            descendantPathListeners.set(prefix, descendantListeners);
          }
          const descendantSet = descendantListeners;
          descendantSet.add(listener);

          return () => {
            descendantSet.delete(listener);
            if (descendantSet.size === 0) {
              descendantPathListeners.delete(prefix);
            }
          };
        });

      const pathSet = listeners;
      return () => {
        pathSet.delete(listener);
        if (pathSet.size === 0) {
          pathListeners.delete(path);
        }

        for (const unsubscribeDescendant of descendantUnsubscribers) {
          unsubscribeDescendant();
        }
      };
    });

    return () => {
      for (const unsubscribe of unsubscribers) {
        unsubscribe();
      }
    };
  }

  function diffAndNotifyValuePathWrite(
    before: Record<string, any>,
    after: Record<string, any>,
    path: string,
    options?: { capture?: boolean },
  ) {
    const changedPaths = new Set<string>();
    collectWriteSpineChangedPaths(before, after, path, changedPaths);

    if (changedPaths.size === 0 && before !== after) {
      collectSubscribedChangedPaths(before, after, changedPaths);
    }

    notifyValuePathListeners(changedPaths);
    if (options?.capture !== false) {
      captureCommit({ changedPaths, changedKinds: ['values'] });
    }

    return changedPaths;
  }

  function notifyValuePathListeners(changedPaths: Set<string>) {
    if (changedPaths.size === 0) {
      return;
    }

    const notified = new Set<() => void>();

    for (const rawChangedPath of changedPaths) {
      const changedPath = normalizeValuePath(rawChangedPath);
      for (const prefix of pathPrefixes(changedPath)) {
        const listeners = pathListeners.get(prefix);
        if (!listeners) {
          continue;
        }

        for (const listener of listeners) {
          if (notified.has(listener)) {
            continue;
          }

          notified.add(listener);
          listener();
        }
      }

      const descendantListeners = descendantPathListeners.get(changedPath);
      if (!descendantListeners) {
        continue;
      }

      for (const listener of descendantListeners) {
        if (notified.has(listener)) {
          continue;
        }

        notified.add(listener);
        listener();
      }
    }
  }

  function collectSubscribedChangedPaths(
    before: Record<string, any>,
    after: Record<string, any>,
    changedPaths: Set<string>,
  ) {
    const candidatePaths = new Set<string>([
      ...pathListeners.keys(),
      ...descendantPathListeners.keys(),
    ]);

    for (const path of candidatePaths) {
      if (getIn(before, path) !== getIn(after, path)) {
        changedPaths.add(path);
      }
    }
  }

  function diffAndNotifyValuePaths(
    before: Record<string, any>,
    after: Record<string, any>,
    options?: { capture?: boolean },
  ) {
    const changedPaths = new Set<string>();
    collectChangedValuePaths(before, after, changedPaths);

    if (changedPaths.size === 0 && before !== after) {
      collectSubscribedChangedPaths(before, after, changedPaths);
    }

    notifyValuePathListeners(changedPaths);
    if (options?.capture !== false) {
      captureCommit({ changedPaths, changedKinds: ['values'] });
    }

    return changedPaths;
  }

  function notifySubmitting() {
    for (const listener of submittingListeners) {
      listener();
    }
  }

  function diffAndNotifyFieldStates(
    before: Record<string, FieldState>,
    after: Record<string, FieldState>,
    changed: Set<string>,
  ) {
    for (const key of Object.keys(before)) {
      if (!(key in after)) {
        changed.add(key);
      }
    }
    for (const key of Object.keys(after)) {
      if (!fieldStateEqual(before[key], after[key])) {
        changed.add(key);
      }
    }
  }

  function updateFieldState(path: string, patch: Partial<FieldState>) {
    const currentState = store.getState();
    const current = currentState.fieldStates;
    const existing = current[path];
    const next = mergeFieldState(existing, patch);

    if (fieldStateEqual(existing, next)) {
      return;
    }

    const nextSummary = addSummaryDelta(
      currentState.summary ?? emptySummary(),
      diffSummaryCounters(existing, next),
    );

    if (next === undefined) {
      const { [path]: _removed, ...rest } = current;
      store.setState({ fieldStates: rest, summary: nextSummary });
    } else {
      store.setState({ fieldStates: { ...current, [path]: next }, summary: nextSummary });
    }
    notifyPath(path);
    captureCommit({ changedPaths: [path], changedKinds: ['fieldStates'] });
  }

  return {
    getState() {
      return store.getState();
    },
    subscribe(listener) {
      return store.subscribe(listener);
    },
    subscribeToPath(path, listener) {
      return subscribeToPaths([path], listener);
    },
    subscribeToPaths(paths, listener) {
      return subscribeToPaths(paths, listener);
    },
    subscribeToSubmitting(listener) {
      submittingListeners.add(listener);
      return () => {
        submittingListeners.delete(listener);
      };
    },
    getPathState(path): FormPathState {
      const fieldState = store.getState().fieldStates[path];
      return {
        errors: fieldState?.errors,
        validating: fieldState?.validating === true,
        touched: fieldState?.touched === true,
        dirty: fieldState?.dirty === true,
        visited: fieldState?.visited === true,
      };
    },
    getFieldState(path) {
      return store.getState().fieldStates[path];
    },
    setFieldState(path, state) {
      updateFieldState(path, state);
    },
    setValues(values, meta) {
      const before = store.getState().values;
      store.setState({ values });
      const changed = diffAndNotifyValuePaths(before, values, { capture: false });
      if (changed.size > 0) {
        captureCommit({ changedPaths: changed, changedKinds: ['values'], meta });
      }
    },
    setValue(path, value, meta) {
      const current = store.getState().values;
      const nextValues = setIn(current, path, value);
      store.setState({ values: nextValues });
      const changed = diffAndNotifyValuePathWrite(current, nextValues, path, { capture: false });
      if (changed.size > 0) {
        captureCommit({ changedPaths: changed, changedKinds: ['values'], meta });
      }
    },
    setPathErrors(path, errors) {
      updateFieldState(path, { errors: errors && errors.length > 0 ? errors : undefined });
    },
    setValidating(path, validating) {
      updateFieldState(path, { validating: validating ? true : undefined });
    },
    setTouched(path, touched) {
      updateFieldState(path, { touched: touched ? true : undefined });
    },
    setDirty(path, dirty) {
      updateFieldState(path, { dirty: dirty ? true : undefined });
    },
    setVisited(path, visited) {
      updateFieldState(path, { visited: visited ? true : undefined });
    },
    setSubmitting(submitting) {
      if (store.getState().submitting === submitting) {
        return;
      }
      store.setState({ submitting });
      notifySubmitting();
      captureCommit({ changedPaths: ['*'], changedKinds: ['submitting'] });
    },
    setSubmitAttempted(submitAttempted) {
      if (store.getState().submitAttempted === submitAttempted) {
        return;
      }
      store.setState({ submitAttempted });
      notifySubmitting();
      captureCommit({ changedPaths: ['*'], changedKinds: ['submitAttempted'] });
    },
    batchUpdate(updates, meta) {
      const before = store.getState();
      const nextFieldStates = updates.fieldStates;
      store.setState({
        ...updates,
        ...(nextFieldStates !== undefined
          ? { summary: computeSummaryFromFieldStates(nextFieldStates) }
          : undefined),
      });
      const after = store.getState();
      const changedPaths = new Set<string>();
      const changedKinds = new Set<FormStoreCommitDiagnosticKind>();

      if (updates.values !== undefined && before.values !== after.values) {
        for (const path of diffAndNotifyValuePaths(before.values, after.values, { capture: false })) {
          changedPaths.add(path);
        }
        changedKinds.add('values');
      }

      if (updates.fieldStates !== undefined) {
        const changed = new Set<string>();
        diffAndNotifyFieldStates(before.fieldStates, after.fieldStates, changed);
        for (const path of changed) {
          notifyPath(path);
          changedPaths.add(path);
        }
        if (changed.size > 0) {
          changedKinds.add('fieldStates');
        }
      }

      if (
        (updates.submitting !== undefined && before.submitting !== after.submitting) ||
        (updates.submitAttempted !== undefined && before.submitAttempted !== after.submitAttempted)
      ) {
        notifySubmitting();
        if (updates.submitting !== undefined && before.submitting !== after.submitting) {
          changedKinds.add('submitting');
        }
        if (updates.submitAttempted !== undefined && before.submitAttempted !== after.submitAttempted) {
          changedKinds.add('submitAttempted');
        }
        changedPaths.add('*');
      }

      if (changedKinds.size > 0) {
        captureCommit({ changedPaths, changedKinds, meta });
      }
    },
    startDiagnosticsSession(options) {
      diagnostics.enabled = true;
      diagnostics.maxRecentCommits = clampMaxRecentCommits(options?.maxRecentCommits);
    },
    stopDiagnosticsSession() {
      diagnostics.enabled = false;
    },
    clearDiagnosticsSession() {
      diagnostics.sequence = 0;
      diagnostics.commitCount = 0;
      diagnostics.droppedCommitCount = 0;
      diagnostics.recentCommits = [];
    },
    getDiagnosticsSnapshot() {
      return getDiagnosticsSnapshot();
    },
  };
}

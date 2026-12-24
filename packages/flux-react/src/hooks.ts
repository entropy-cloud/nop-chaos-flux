import { useCallback, useContext, useLayoutEffect, useMemo, useRef } from 'react';
import type {
  DataSourceStatusSummary,
  RendererRuntime,
  ScopeRef,
} from '@nop-chaos/flux-core';
import { getIn, parsePath } from '@nop-chaos/flux-core';
import {
  FormLayoutContext,
  type FormLayoutContextValue,
} from './contexts.js';
import {
  useCurrentActionScope,
  useCurrentComponentRegistry,
  useCurrentImportFrame,
  useCurrentNodeInstance,
  useCurrentNodeMeta,
  useCurrentPage,
  usePageAmbientContexts,
  useRenderInstancePath,
  useCurrentSurfaceRuntime,
  useCurrentPickerRuntime,
  useStructuralLoopContext,
} from './context-hooks.js';
import {
  useRenderScopeContext,
  useRendererRuntimeContext,
  useRendererRuntimeOrNullContext,
} from './runtime-context-hooks.js';
export {
  useCurrentActionScope,
  useCurrentComponentRegistry,
  useCurrentImportFrame,
  useCurrentNodeInstance,
  useCurrentNodeMeta,
  useCurrentPage,
  usePageAmbientContexts,
  useRenderInstancePath,
  useCurrentSurfaceRuntime,
  useCurrentPickerRuntime,
  useStructuralLoopContext,
} from './context-hooks.js';
import {
  createFormModelGenerationSubscribe,
  createScopeSubscribe,
  createScopeOwnSubscribe,
  emptyUnsubscribe,
} from './hook-subscriptions.js';
import { useSyncExternalStoreWithSelector } from './use-sync-external-store-with-selector.js';
import {
  useCurrentForm,
  useCurrentValidationScope,
  useCurrentFormState,
  useCurrentValidationValues,
  useCurrentFormErrors,
  useCurrentFormError,
  useCurrentFormFieldState,
  useValidationNodeState,
  useFieldError,
  useOwnedFieldState,
  useChildFieldState,
  useAggregateError,
} from './hooks/use-form-hooks.js';

export {
  useCurrentForm,
  useCurrentValidationScope,
  useCurrentFormState,
  useCurrentValidationValues,
  useCurrentFormErrors,
  useCurrentFormError,
  useCurrentFormFieldState,
  useValidationNodeState,
  useFieldError,
  useOwnedFieldState,
  useChildFieldState,
  useAggregateError,
} from './hooks/use-form-hooks.js';

export function useRendererRuntime(): RendererRuntime {
  return useRendererRuntimeContext();
}

/**
 * WI7 internal structural view: the ScopeView `watch` extension attached by
 * flux-runtime's state-kernel module (design §2.2). Not a public export —
 * resolved structurally off the scope object; an `undefined` result means the
 * store carries no kernel and the caller falls back.
 */
interface ScopeWatchView {
  watch?<T>(
    fn: () => T,
    listener: (next: T, prev: T) => void,
    equals?: (a: T, b: T) => boolean,
  ): (() => void) | undefined;
}

export function useRendererRuntimeOrNull(): RendererRuntime | null {
  return useRendererRuntimeOrNullContext();
}

export function useRenderScope(): ScopeRef {
  return useRenderScopeContext();
}

export function useRendererEnv() {
  return useRendererRuntime().env;
}

export function useScopeSelector<T, S = Record<string, unknown>>(
  selector: (scopeData: S) => T,
  equalityFn: (a: T, b: T) => boolean = Object.is,
  options?: { enabled?: boolean; fallback?: T; paths?: readonly string[] },
): T {
  // 'use no memo' (P0-MA5.1-003 precedent): the watch-based subscribe memo
  // captures mutable refs and a hit-gate closure the React Compiler cannot
  // preserve; the hook's semantics are hand-memoized and compiler-safe.
  'use no memo';
  const scope = useRenderScope();
  const enabled = options?.enabled !== false;
  const pathsKey =
    options?.paths && options.paths.length > 0
      ? Array.from(
          new Set(
            options.paths
              .map((path) => parsePath(path.trim()).join('.'))
              .filter((path) => path.length > 0),
          ),
        )
          .sort()
          .join('\u0000') || undefined
      : undefined;

  // WI7 (design §2.1 semantics 3 / §2.4): the subscription moves onto the
  // ScopeView `watch` channel (auto dependency collection + equality pruning)
  // while the `paths` hint stays the optional PRE-subscription channel
  // (design D-3: stage-A kernel keying is snapshot-level, so the hint keeps
  // the precise hit semantics — a change that misses the hint paths never
  // notifies, exactly as before). Call-site signature and `options` are
  // unchanged.
  const selectorRef = useRef(selector);
  const equalityFnRef = useRef(equalityFn);
  useLayoutEffect(() => {
    selectorRef.current = selector;
    equalityFnRef.current = equalityFn;
  });

  // eslint-disable-next-line react-hooks/preserve-manual-memoization -- WI7: the watch-based subscribe memo captures mutable refs and the hint hit-gate closure; semantics are hand-memoized
  const subscribe = useMemo<(listener: () => void) => () => void>(() => {
    if (!enabled) {
      return () => emptyUnsubscribe;
    }
    const paths = pathsKey ? pathsKey.split('\u0000') : undefined;
    const watch = (scope as ScopeWatchView).watch;
    if (typeof watch !== 'function') {
      // No ScopeView watch (store without kernel): legacy subscription.
      return createScopeSubscribe(scope, paths);
    }
    return (listener: () => void) => {
      const readSnapshot = () =>
        (scope.store?.getSnapshot() ?? scope.readVisible()) as unknown as S;
      const unsubscribeChain: (() => void)[] = [];
      // Pre-subscription (hint): registered BEFORE the watch entry so, within
      // one kernel flush, the hit gate is set before the watch re-runs.
      let hitByLatestChange = !paths;
      if (paths) {
        unsubscribeChain.push(
          createScopeSubscribe(scope, paths)(() => {
            hitByLatestChange = true;
          }),
        );
      }
      const watchFn = watch as (
        this: ScopeRef,
        fn: () => T,
        listener: (next: T, prev: T) => void,
        equals?: (a: T, b: T) => boolean,
      ) => (() => void) | undefined;
      const stopWatch = watchFn.call(
        scope,
        () => selectorRef.current(readSnapshot()),
        () => {
          if (paths && !hitByLatestChange) {
            return;
          }
          hitByLatestChange = false;
          listener();
        },
        (a: T, b: T) => equalityFnRef.current(a, b),
      );
      if (!stopWatch) {
        // Watch attached but the store carries no kernel (composite child
        // scope): fall back to the legacy subscription surface.
        unsubscribeChain.forEach((unsubscribe) => unsubscribe());
        return createScopeSubscribe(scope, paths)(listener);
      }
      unsubscribeChain.push(stopWatch);
      return () => {
        unsubscribeChain.forEach((unsubscribe) => unsubscribe());
      };
    };
  }, [enabled, pathsKey, scope]);

  const getSnapshot = useMemo(
    () =>
      enabled
        ? () => (scope.store?.getSnapshot() ?? scope.readVisible()) as unknown as S
        : () => undefined as unknown as S,
    [enabled, scope],
  );
  const fallbackSelector = useCallback(() => options?.fallback as T, [options?.fallback]);

  return useSyncExternalStoreWithSelector(
    subscribe,
    getSnapshot,
    getSnapshot,
    enabled ? selector : fallbackSelector,
    equalityFn,
  );
}

export function useOwnScopeSelector<T, S = Record<string, unknown>>(
  selector: (scopeData: S) => T,
  equalityFn: (a: T, b: T) => boolean = Object.is,
): T {
  const scope = useRenderScope();
  const subscribe = useMemo(() => createScopeOwnSubscribe(scope), [scope]);
  const getSnapshot = useCallback(() => scope.readOwn() as unknown as S, [scope]);

  return useSyncExternalStoreWithSelector(
    subscribe,
    getSnapshot,
    getSnapshot,
    selector,
    equalityFn,
  );
}

export function useDataSourceStatus(
  path: string,
  options?: { enabled?: boolean },
): DataSourceStatusSummary | undefined {
  return useScopeSelector(
    (scopeData: Record<string, unknown>) => {
      if (!path) {
        return undefined;
      }

      return getIn(scopeData, path) as DataSourceStatusSummary | undefined;
    },
    Object.is,
    { enabled: options?.enabled !== false, fallback: undefined, paths: path ? [path] : undefined },
  );
}

export function useActionDispatcher() {
  return useRendererRuntime().dispatch;
}

export function useCurrentFormModelGeneration(): number {
  const form = useCurrentForm();
  const validationScope = useCurrentValidationScope();
  const owner = form ?? validationScope;
  const subscribe = useMemo(() => createFormModelGenerationSubscribe(owner), [owner]);
  const getSnapshot = useMemo(() => () => owner?.modelGeneration ?? 0, [owner]);

  return useSyncExternalStoreWithSelector(subscribe, getSnapshot, getSnapshot, (n) => n, Object.is);
}

export function useFormLayout(): FormLayoutContextValue {
  return useContext(FormLayoutContext) ?? {};
}

export function useStrictMode(): boolean {
  return useRendererRuntime().strictMode;
}

export const rendererHooks = {
  useRendererRuntime,
  useRenderScope,
  useRenderInstancePath,
  useCurrentActionScope,
  useCurrentComponentRegistry,
  useCurrentImportFrame,
  useScopeSelector,
  useOwnScopeSelector,
  useRendererEnv,
  useActionDispatcher,
  useCurrentForm,
  useCurrentValidationScope,
  useCurrentFormState,
  useCurrentValidationValues,
  useCurrentFormErrors,
  useCurrentFormError,
  useCurrentFormFieldState,
  useValidationNodeState,
  useFieldError,
  useDataSourceStatus,
  useOwnedFieldState,
  useChildFieldState,
  useAggregateError,
  useCurrentPage,
  useCurrentSurfaceRuntime,
  useCurrentPickerRuntime,
  useCurrentNodeMeta,
  useCurrentNodeInstance,
  useStructuralLoopContext,
  usePageAmbientContexts,
  useCurrentFormModelGeneration,
  useFormLayout,
  useStrictMode,
};

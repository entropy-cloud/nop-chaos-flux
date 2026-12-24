/**
 * WI12 unified subscription entry (plan 2026-12-24-0500-1, Decision D-1/D-5).
 *
 * `subscribeScopeDeps(scope, { deps, ignoreRoots? }, listener)` replaces the
 * per-module handwritten "store.subscribe + filter" blocks in the remaining
 * subscription consumers (reaction-runtime, source-registry,
 * renderer-reaction-handle, hook-subscriptions, node-resolution-fallback).
 * INTERNAL to `@nop-chaos/flux-runtime` `state-kernel/`: never exported from
 * the package barrel; consumers reach it either directly (flux-runtime
 * modules) or through the scope-attached `subscribeDeps` member installed by
 * `scope-kernel-extensions.ts` (flux-react modules).
 *
 * Store forms:
 * - kernel-backed store (`store.__kernel__` present): registers through the
 *   kernel's internal change channel (D-5). The effective change is the
 *   store-level business change (`getLastChange()`), identical to what
 *   `store.subscribe` delivered before the migration; `ignoreRoots` is
 *   additionally applied by the kernel flush loop per entry (D-5) and by the
 *   wrapper below against the effective change (idempotent — the filter
 *   returns the same object when nothing is trimmed).
 * - kernel-less store (form/page adapters until WI9/WI11): legacy
 *   `store.subscribe` + the kernel-internal hit/filter helpers — the exact
 *   semantics the handwritten consumer blocks had.
 *
 * Ordering contract preserved: ignore-roots filter → dependency hit test →
 * listener; synchronous, registration-ordered notification; the shared
 * change object is never mutated (the listener receives a local filtered
 * copy when trimming occurred).
 */
import type { ScopeChange, ScopeDependencySet, ScopeRef } from '@nop-chaos/flux-core';
import { filterScopeChangeByIgnoredRoots, scopeChangeHitsDependencies } from '../scope-change.js';
import type { KernelInternalChangeChannel, StateKernel } from './kernel-contract.js';

export interface SubscribeScopeDepsOptions {
  /**
   * Tri-state dependency set, same semantics as
   * `scopeChangeHitsDependencies(change, deps)`:
   * `undefined` → wildcard (hit on every change); `[]` → never hits;
   * `['*']`/`wildcard` → hits on every change; otherwise path/root matching.
   */
  deps?: ScopeDependencySet | undefined;
  /**
   * Roots removed from the change BEFORE the dependency hit test for this
   * entry only (pre-notify candidate filtering; D-5).
   */
  ignoreRoots?: readonly string[] | Set<string> | undefined;
}

/**
 * Kernel-internal dependency hit test, exposed to state-kernel-internal
 * consumers whose callback contract requires work to run BEFORE the hit test
 * (source-registry: dashboard-filter diagnostics precede the dependency hit,
 * so that source keeps a wildcard entry and gates inside the callback). The
 * `scopeChangeHitsDependencies` identifier stays confined to the kernel
 * internals per the WI12 source-text lock; this alias is the sanctioned
 * access channel (roadmap口径: the hit function remains a kernel-internal
 * implementation).
 */
export function scopeChangeHits(
  change: ScopeChange | undefined,
  dependencies: ScopeDependencySet | undefined,
): boolean {
  return scopeChangeHitsDependencies(change, dependencies);
}

function resolveKernel(store: unknown): (StateKernel & { __subscribeChange__?: KernelInternalChangeChannel }) | undefined {
  const kernel = (store as { __kernel__?: StateKernel } | undefined)?.__kernel__;
  if (kernel && typeof (kernel as { __subscribeChange__?: unknown }).__subscribeChange__ === 'function') {
    return kernel as StateKernel & { __subscribeChange__: KernelInternalChangeChannel };
  }
  return undefined;
}

export function subscribeScopeDeps(
  scope: ScopeRef,
  options: SubscribeScopeDepsOptions,
  listener: (change: ScopeChange) => void,
): () => void {
  const store = scope.store as
    | (ScopeRef['store'] & {
        __kernel__?: StateKernel & { __subscribeChange__?: KernelInternalChangeChannel };
        getLastChange?: () => ScopeChange | undefined;
        subscribe?: (listener: (change: ScopeChange) => void) => () => void;
      })
    | undefined;

  const kernel = resolveKernel(store);
  if (kernel && typeof store?.getLastChange === 'function') {
    const subscribeChange = kernel.__subscribeChange__ as KernelInternalChangeChannel;
    return subscribeChange({
      ...(options.ignoreRoots ? { ignoreRoots: options.ignoreRoots } : {}),
      onFlush: (kernelChange: ScopeChange) => {
        // The flush change is snapshot/lastChange-keyed; consumers subscribed
        // through the scope store to business-path changes, so apply the
        // filter and hit test against the same business change the legacy
        // store.subscribe delivered.
        const change = store.getLastChange?.() ?? kernelChange;
        const filtered = options.ignoreRoots
          ? filterScopeChangeByIgnoredRoots(change, options.ignoreRoots)
          : change;
        if (!filtered) {
          return;
        }
        if (!scopeChangeHitsDependencies(filtered, options.deps)) {
          return;
        }
        listener(filtered);
      },
    });
  }

  const subscribe = store?.subscribe;
  if (!subscribe) {
    return () => undefined;
  }
  return subscribe((change: ScopeChange) => {
    const filtered = options.ignoreRoots
      ? filterScopeChangeByIgnoredRoots(change, options.ignoreRoots)
      : change;
    if (!filtered) {
      return;
    }
    if (!scopeChangeHitsDependencies(filtered, options.deps)) {
      return;
    }
    listener(filtered);
  });
}

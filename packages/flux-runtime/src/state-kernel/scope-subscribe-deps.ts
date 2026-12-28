/**
 * WI12 unified subscription entry (plan 2026-12-24-0500-1, Decision D-1/D-5;
 * WI9 D-3 single-form convergence).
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
 * Store forms (WI9 D-3: single channel):
 * - every store presents the kernel internal change channel. Kernel-backed
 *   stores (`store.__kernel__` = state kernel) register through the kernel's
 *   `__subscribeChange__` channel directly. Stores whose notification surface
 *   is their own gated `subscribe` backplane (store-backed scope adapters,
 *   composite scopes, local-store projections) expose that backplane as their
 *   store-level change channel — the channel attach below is the store
 *   presenting its existing notification surface, not a second subscription
 *   form in this module.
 * - The effective change is the store-level business change
 *   (`getLastChange()`), identical to what `store.subscribe` delivered before
 *   the migration; `ignoreRoots` is applied per entry (D-5) and by the
 *   wrapper below against the effective change (idempotent — the filter
 *   returns the same object when nothing is trimmed).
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

const STORE_CHANGE_CHANNEL_KEY = Symbol.for('flux.state-kernel.store-change-channel');

type StoreChangeChannelHost = {
  [STORE_CHANGE_CHANNEL_KEY]?: KernelInternalChangeChannel;
  __kernel__?: StateKernel & { __subscribeChange__?: KernelInternalChangeChannel };
  getLastChange?: () => ScopeChange | undefined;
  subscribe?: (listener: (change: ScopeChange) => void) => () => void;
};

/**
 * Resolve the store's change channel (WI9 D-3): the native kernel channel
 * when the store is kernel-backed, otherwise the store's own `subscribe`
 * backplane presented as its change channel (attached once, non-enumerable,
 * so spread wrappers and identity stays stable).
 */
function resolveChangeChannel(
  store: StoreChangeChannelHost | undefined,
): {
  channel: KernelInternalChangeChannel;
  getLastChange: () => ScopeChange | undefined;
  /** FW-1: kernel channels carry the deps into the kernel flush hit test; backplane channels do not. */
  kind: 'kernel' | 'backplane';
} | undefined {
  const kernel = store?.__kernel__;
  if (kernel && typeof kernel.__subscribeChange__ === 'function') {
    return {
      channel: kernel.__subscribeChange__,
      getLastChange: () => store?.getLastChange?.(),
      kind: 'kernel',
    };
  }

  const subscribe = store?.subscribe;
  if (!subscribe) {
    return undefined;
  }

  let channel = store[STORE_CHANGE_CHANNEL_KEY];
  if (!channel) {
    channel = (spec: { onFlush: (change: ScopeChange) => void }): (() => void) =>
      subscribe((change: ScopeChange) => {
        spec.onFlush(change);
      });
    Object.defineProperty(store!, STORE_CHANGE_CHANNEL_KEY, {
      value: channel,
      enumerable: false,
      configurable: true,
      writable: true,
    });
  }
  return {
    channel,
    getLastChange: () => store?.getLastChange?.(),
    kind: 'backplane',
  };
}

export function subscribeScopeDeps(
  scope: ScopeRef,
  options: SubscribeScopeDepsOptions,
  listener: (change: ScopeChange) => void,
): () => void {
  const store = scope.store as StoreChangeChannelHost | undefined;

  const resolved = resolveChangeChannel(store);
  if (!resolved) {
    return () => undefined;
  }

  const kernelIndexed = resolved.kind === 'kernel' && options.deps !== undefined;
  return resolved.channel({
    ...(kernelIndexed ? { deps: options.deps } : {}),
    ...(options.ignoreRoots ? { ignoreRoots: options.ignoreRoots } : {}),
    onFlush: (flushChange: ScopeChange) => {
      // FW-1 (plan docs/plans/2026-12-28-fw1-store-channel-deps-index-plan.md,
      // D-5 supersession): when static deps were forwarded to the kernel
      // channel, the kernel flush loop already applied the ignore-roots
      // filter and performed the dependency hit test against the business
      // change (kernel-scope-store registers business paths in the flush
      // change) — the entry is root-bucket indexed, so reaching this callback
      // means the hit test passed and only delivery remains.
      if (kernelIndexed) {
        const delivered = resolved.getLastChange() ?? flushChange;
        const filtered = options.ignoreRoots
          ? filterScopeChangeByIgnoredRoots(delivered, options.ignoreRoots)
          : delivered;
        if (!filtered) {
          return;
        }
        listener(filtered);
        return;
      }
      // The flush change is snapshot/lastChange-keyed (or the store's own
      // delivered change); consumers subscribed to business-path changes, so
      // apply the filter and hit test against the business change the store
      // notification surface carries.
      const change = resolved.getLastChange() ?? flushChange;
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

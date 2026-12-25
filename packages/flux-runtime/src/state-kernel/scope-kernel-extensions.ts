/**
 * ScopeView internal kernel extensions (WI7, design §2.2 attachment mechanism).
 *
 * Attaches `computed(fn, equals)` and `watch(fn, listener, equals)` to scope
 * objects, resolving the backing kernel from `scopeStore.__kernel__` (WI2).
 * INTERNAL to `@nop-chaos/flux-runtime`: never exported from the package
 * barrel, never added to the public `ScopeRef` interface — callers
 * (renderers/hooks) reach the members structurally on the scope object.
 *
 * Store forms covered: plain kernel scopes (root / isolated child / item
 * scopes via `createScopeStore` → `createKernelScopeStore`), projected scopes
 * whose store forwards to a kernel-backed base (the wrapper exposes a
 * `__kernel__` passthrough), and composite (non-isolated child) scopes. When
 * the store is missing or carries no kernel (form/page adapter stores,
 * local-store projections), the members return `undefined` and the caller
 * falls back to its legacy subscription path.
 */
import type { ScopeChange, ScopeRef } from '@nop-chaos/flux-core';
import type { Computed, Equal, StateKernel } from './kernel-contract.js';
import { scopeChangeHitsDependencies } from '../scope-change.js';
import { subscribeScopeDeps } from './scope-subscribe-deps.js';
import type { SubscribeScopeDepsOptions } from './scope-subscribe-deps.js';

/** Internal structural view of a scope carrying the WI7 extensions. */
export interface ScopeKernelView extends ScopeRef {
  /** Kernel-backed derived cell; `undefined` when the store carries no kernel. */
  computed<T>(fn: () => T, equals?: Equal<T>): Computed<T> | undefined;
  /**
   * Kernel-backed auto-dependency watch; `undefined` when the store carries
   * no kernel.
   */
  watch<T>(
    fn: () => T,
    listener: (next: T, prev: T) => void,
    equals?: Equal<T>,
  ): (() => void) | undefined;
  /**
   * WI12 unified subscription entry (D-1): dependency-hit subscription with
   * optional entry-level ignore-roots. Always present on runtime scopes; all
   * store forms present the kernel internal change channel (WI9 D-3 single
   * form — store-backed stores expose their gated `subscribe` backplane as
   * the store-level change channel), resolved inside
   * `scope-subscribe-deps.ts`.
   */
  subscribeDeps(options: SubscribeScopeDepsOptions, listener: (change: ScopeChange) => void): () => void;
  /**
   * WI12 kernel-internal dependency hit test, exposed for consumers whose
   * dependency sets are replaced at runtime (node-resolution fallback: meta ∪
   * props re-collected per resolution) and therefore cannot bake a static set
   * into a subscription entry. INTERNAL — never exported from a barrel, never
   * part of the public `ScopeRef`.
   */
  hitsDependencies(change: ScopeChange | undefined, deps: import('@nop-chaos/flux-core').ScopeDependencySet | undefined): boolean;
}

function resolveScopeKernel(scope: ScopeRef): StateKernel | undefined {
  const kernel = (scope.store as { __kernel__?: StateKernel } | undefined)?.__kernel__;
  return typeof kernel?.computed === 'function' ? kernel : undefined;
}

export function attachKernelExtensions(scope: ScopeRef): void {
  const holder = scope as ScopeKernelView;
  if (
    typeof holder.computed === 'function' &&
    typeof holder.subscribeDeps === 'function' &&
    typeof holder.hitsDependencies === 'function'
  ) {
    return;
  }
  // Plain assignment (enumerable) mirrors the `project()`/`__createItemScope__`
  // attachment so the extensions survive `{ ...realScope, ...mock }` fixture
  // composition; `this`-based kernel resolution keeps copied members bound to
  // the store of the object they are invoked on.
  if (typeof holder.subscribeDeps !== 'function') {
    holder.subscribeDeps = function subscribeDeps(
      this: ScopeRef,
      options: SubscribeScopeDepsOptions,
      listener: (change: ScopeChange) => void,
    ) {
      return subscribeScopeDeps(this, options, listener);
    };
  }
  if (typeof holder.hitsDependencies !== 'function') {
    holder.hitsDependencies = function hitsDependencies(
      this: ScopeRef,
      change: ScopeChange | undefined,
      deps: SubscribeScopeDepsOptions['deps'],
    ) {
      return scopeChangeHitsDependencies(change, deps);
    };
  }
  if (typeof holder.computed !== 'function') {
    holder.computed = function computed<T>(this: ScopeRef, fn: () => T, equals?: Equal<T>) {
      const kernel = resolveScopeKernel(this);
      return kernel ? kernel.computed(fn, equals) : undefined;
    };
  }
  if (typeof holder.watch !== 'function') {
    holder.watch = function watch<T>(
      this: ScopeRef,
      fn: () => T,
      listener: (next: T, prev: T) => void,
      equals?: Equal<T>,
    ) {
      const kernel = resolveScopeKernel(this);
      return kernel ? kernel.watch(fn, listener, equals) : undefined;
    };
  }
}

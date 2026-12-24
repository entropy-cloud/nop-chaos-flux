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
import type { ScopeRef } from '@nop-chaos/flux-core';
import type { Computed, Equal, StateKernel } from './kernel-contract.js';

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
}

function resolveScopeKernel(scope: ScopeRef): StateKernel | undefined {
  const kernel = (scope.store as { __kernel__?: StateKernel } | undefined)?.__kernel__;
  return typeof kernel?.computed === 'function' ? kernel : undefined;
}

export function attachKernelExtensions(scope: ScopeRef): void {
  const holder = scope as ScopeKernelView;
  if (typeof holder.computed === 'function') {
    return;
  }
  // Plain assignment (enumerable) mirrors the `project()`/`__createItemScope__`
  // attachment so the extensions survive `{ ...realScope, ...mock }` fixture
  // composition; `this`-based kernel resolution keeps copied members bound to
  // the store of the object they are invoked on.
  holder.computed = function computed<T>(this: ScopeRef, fn: () => T, equals?: Equal<T>) {
    const kernel = resolveScopeKernel(this);
    return kernel ? kernel.computed(fn, equals) : undefined;
  };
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

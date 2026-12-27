import type { KernelPerfDiagnosticsInput } from './diagnostic-bundle.js';

/**
 * FW-13 (scope addendum 2026-12-28): kernel diagnostic-surface resolver for
 * the controller's `kernelPerf` bundle hook. Read-only lookups — never
 * mutates runtime state.
 */

type KernelLike = KernelPerfDiagnosticsInput['kernel'];

interface ScopeLike {
  store?: unknown;
  parent?: ScopeLike | undefined;
}

function kernelFromStore(store: unknown): KernelLike | undefined {
  return (store as { __kernel__?: unknown } | undefined)?.__kernel__ as KernelLike | undefined;
}

/** Walk a scope chain to its root: the root scope's own store is the page business kernel. */
function kernelFromScopeChain(scope: ScopeLike | undefined): KernelLike | undefined {
  let root = scope;
  while (root && root.parent) {
    root = root.parent;
  }
  return root ? kernelFromStore(root.store) : undefined;
}

interface KernelPerfSourceDeps {
  getTree(): ReadonlyArray<{ cid: number }>;
  getDebugData(cid: number): { scope?: ScopeLike } | undefined;
  getHandle(cid: number): { scope?: ScopeLike } | undefined;
  getActionRootScope(): { store?: unknown } | undefined;
}

export function resolveKernelPerfSource(deps: KernelPerfSourceDeps): KernelPerfDiagnosticsInput | undefined {
  for (const entry of deps.getTree()) {
    const kernel =
      kernelFromStore(deps.getDebugData(entry.cid)?.scope?.store) ??
      kernelFromStore(deps.getHandle(entry.cid)?.scope?.store) ??
      kernelFromScopeChain(deps.getDebugData(entry.cid)?.scope) ??
      kernelFromScopeChain(deps.getHandle(entry.cid)?.scope);
    if (kernel) {
      return { kernel };
    }
  }
  const kernel = kernelFromStore(deps.getActionRootScope()?.store);
  return kernel ? { kernel } : undefined;
}

/**
 * FW-9 (scope addendum 2026-12-28): resolve the kernel diagnostic surfaces
 * straight from a renderer runtime's action root scope — used by consumers
 * (why-bridge commit category) that hold a runtime handle but not the
 * controller's component-tree walk. Read-only; undefined when no kernel.
 */
export function resolveKernelProfileFromRuntime(runtime: unknown): KernelPerfDiagnosticsInput | undefined {
  const rootScope = (
    runtime as { getActionRootScope?: () => { store?: unknown } | undefined } | undefined
  )?.getActionRootScope?.();
  const kernel = kernelFromStore(rootScope?.store);
  return kernel ? { kernel } : undefined;
}

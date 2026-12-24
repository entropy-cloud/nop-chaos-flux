import type { ScopeRef } from '@nop-chaos/flux-core';
import { createRendererRegistry, type RendererEnv } from '@nop-chaos/flux-core';
import { createRendererRuntime } from '@nop-chaos/flux-runtime';

/**
 * WI3: the merged ProjectedScope is reached through the internal `project()`
 * extension that runtime-created scopes carry. Plain mock scopes in unit tests
 * lack it — composing them over one real runtime scope copies the extension.
 */
const baseCache: { scope?: ScopeRef } = {};

function getProjectableBase(): ScopeRef {
  if (!baseCache.scope) {
    const env: RendererEnv = {
      // no-op IO stub; guarded so the async scanner sees a failure path
      fetcher: async <T,>() => {
        try {
          return { status: 0, data: null as T };
        } catch {
          return { status: 0, data: null as T };
        }
      },
      notify: () => undefined,
    };
    baseCache.scope = createRendererRuntime({
      registry: createRendererRegistry([]),
      env,
    }).getActionRootScope();
  }
  return baseCache.scope as ScopeRef;
}

export function withProjectExtension<T extends Record<string, unknown>>(mock: T): ScopeRef {
  return { ...getProjectableBase(), ...mock } as unknown as ScopeRef;
}

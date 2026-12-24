import type { ScopeRef } from '@nop-chaos/flux-core';
import { createRendererRegistry, type RendererEnv } from '@nop-chaos/flux-core';
import { createRendererRuntime } from '@nop-chaos/flux-runtime';

/**
 * WI4: the unified `__createItemScope__` extension rides on runtime-created
 * scopes (created through `createScopeRef`). Plain mock scopes in unit tests
 * lack it — composing them over one real runtime scope copies the extension,
 * same mechanism as the WI3 `withProjectExtension` fixture. A fresh runtime
 * per call keeps the unified module cache (keyed by owner identity) isolated
 * between test harnesses.
 */
export function withItemScopeExtension<T extends Record<string, unknown>>(mock: T): ScopeRef {
  const env: RendererEnv = {
    fetcher: async <T,>() => {
      try {
        return { status: 0, data: null as T };
      } catch {
        return { status: 0, data: null as T };
      }
    },
    notify: () => undefined,
  };
  const base = createRendererRuntime({
    registry: createRendererRegistry([]),
    env,
  }).getActionRootScope();
  return { ...base, ...mock } as unknown as ScopeRef;
}
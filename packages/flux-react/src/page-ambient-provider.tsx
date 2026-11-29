import React, { useContext, useMemo } from 'react';
import type { PageRuntime, RendererRuntime, SurfaceRuntime } from '@nop-chaos/flux-core';
import { PageAmbientContext } from './contexts.js';
import type { PageAmbientContextsValue } from './contexts.js';

/**
 * mmr M4b (plan 2026-11-28-mmr-m4b-context-convergence-plan): layered merge
 * provider for the page-stable ambient channels. Each member resolves to the
 * local override when provided, otherwise the nearest parent member — so
 * re-providing at a narrower boundary (dialog surface) shadows only the
 * overridden channels and preserves nearest-boundary semantics for consumers.
 *
 * The aggregate value is rebuilt only when a member identity (or the parent
 * aggregate) changes — the discrimination net ③ in
 * `__tests__/ambient-context-convergence.test.tsx` carries this invariant on
 * both the compiler-active build and the plain unit transform, which is why
 * this one `useMemo` is load-bearing rather than by-default manual memoization.
 */
export function PageAmbientProvider(
  props: React.PropsWithChildren<{
    runtime?: RendererRuntime;
    page?: PageRuntime;
    surfaceRuntime?: SurfaceRuntime;
  }>,
) {
  const parent = useContext(PageAmbientContext);
  const value = useMemo<PageAmbientContextsValue>(
    () => ({
      runtime: props.runtime ?? parent?.runtime,
      page: props.page ?? parent?.page,
      surfaceRuntime: props.surfaceRuntime ?? parent?.surfaceRuntime,
    }),
    [props.runtime, props.page, props.surfaceRuntime, parent],
  );
  return <PageAmbientContext value={value}>{props.children}</PageAmbientContext>;
}

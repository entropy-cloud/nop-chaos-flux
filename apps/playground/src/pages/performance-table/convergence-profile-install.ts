import { useEffect } from 'react';
import type { RefObject } from 'react';
import type { RenderMetrics } from './types.js';

/**
 * mmr M4b Phase 1 (plan 2026-11-28-mmr-m4b-context-convergence-plan): mounts
 * the convergence profiling channel onto `window.__NOP_PERF_CONVERGENCE__`.
 * P9 default-safe — the module is only fetched under `import.meta.env.DEV`;
 * production builds never issue the dynamic import and the window API stays
 * absent.
 */
export function useConvergenceProfiler(metricsRef: RefObject<RenderMetrics>): void {
  useEffect(() => {
    if (!import.meta.env.DEV) {
      return;
    }
    let disposed = false;
    let installed: typeof import('./convergence-profile.js') | null = null;
    void (async () => {
      try {
        const mod = await import('./convergence-profile.js');
        if (disposed) {
          return;
        }
        installed = mod;
        mod.installConvergenceProfile({ getMetrics: () => metricsRef.current });
      } catch (error) {
        console.warn('[performance-table] convergence profiling channel failed to load', {
          cause: error,
        });
      }
    })();
    return () => {
      disposed = true;
      installed?.uninstallConvergenceProfile();
    };
  }, [metricsRef]);
}

import { useEffect } from 'react';
import type { RefObject } from 'react';
import type { RenderMetrics } from './types.js';
import { getActiveDiagnosticsPageRuntime } from './runtime.js';
import { installM5Bench, uninstallM5Bench } from './m5-bench.js';

/**
 * mmr M5 Phase 1 (plan 2026-11-28-mmr-m5-static-analysis-perf-plan): mounts
 * the M5-prereq benchmark bench onto `window.__NOP_M5_BENCH__` (contract
 * surface: docs/architecture/performance-design-requirements.md "M5-prereq
 * Benchmark Contract"). DEV-gated (P9 default-safe); layout-phase arming
 * happens inside installM5Bench so same-commit passive subscribers are
 * counted with zero leak.
 */
export function useM5BenchProfiler(metricsRef: RefObject<RenderMetrics>): void {
  useEffect(() => {
    if (!import.meta.env.DEV) {
      return;
    }
    installM5Bench({
      getMetrics: () => metricsRef.current,
      getPageRuntime: () => getActiveDiagnosticsPageRuntime(),
    });
    return () => {
      uninstallM5Bench();
    };
  }, [metricsRef]);
}

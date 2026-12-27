import { useEffect } from 'react';
import {
  installCommitSampleBridge,
  recordCommitSample,
  type CommitPhase,
} from '@nop-chaos/nop-debugger';

/**
 * FW-9 (plan 2026-12-28-fw9-commit-profile-why-verdict-plan): page-level DEV
 * install module — mounts the nop-debugger `diag:commit` capture channel and
 * forwards the existing `<Profiler id="performance-table-page" onRender>`
 * samples (runtime.tsx) into it. P9 default-safe: the bridge only installs
 * under `import.meta.env.DEV`; production builds never record.
 *
 * P8 caliber: `actualDurationMs` is React `<Profiler>` actualDuration — the
 * commit render time of the committed subtree, NOT the scheduling wait. The
 * channel stamps the caliber annotation on every sample.
 */
export function useFw9CommitSampleBridge(): void {
  useEffect(() => {
    if (!import.meta.env.DEV) {
      return;
    }
    return installCommitSampleBridge(() => {});
  }, []);
}

export function recordFw9CommitSample(actualDurationMs: number, phase: CommitPhase): void {
  if (!import.meta.env.DEV) {
    return;
  }
  recordCommitSample({ actualDurationMs, phase });
}

/**
 * FW-10 (plan docs/plans/2026-12-28-fw10-formula-signal-graph-plan.md):
 * formula-leaf-eval-count contract counter face (M5-prereq metric 5 in
 * docs/architecture/performance-design-requirements.md).
 *
 * Form follows FW-13③ (kernel-diagnostics.ts): an explicit module-level gate
 * — NOT `import.meta.env`, library packages have no bundler-define guarantee —
 * and a single boolean check on the hot path when the gate is off (zero
 * counters, zero map traffic). The counters are pure counting bypasses: they
 * never participate in evaluation gating or result computation.
 *
 * Calibers (kept separate, never merged — P8):
 * - `leafExecs`: every `evaluateLeaf`/`exec` execution (success or throw) —
 *   the before/after contract caliber.
 * - `leafThrows`: leaf executions that threw (dependencies still finalize —
 *   F1 behavior, counted only when the gate is on).
 * - `leafGatedSkips`: (FW-10 Phase 3) leaf evaluations skipped by the
 *   dependency gate because the recorded dependency revision showed no hit —
 *   the discriminating-corroboration caliber.
 */

let leafEvalCountersEnabled = false;

export function setFormulaLeafEvalCountersEnabled(enabled: boolean): void {
  leafEvalCountersEnabled = enabled;
}

export function isFormulaLeafEvalCountersEnabled(): boolean {
  return leafEvalCountersEnabled;
}

const leafEvalStats = { leafExecs: 0, leafThrows: 0, leafGatedSkips: 0 };

export function recordLeafEvalExec(): void {
  if (!leafEvalCountersEnabled) {
    return;
  }
  leafEvalStats.leafExecs += 1;
}

export function recordLeafEvalThrow(): void {
  if (!leafEvalCountersEnabled) {
    return;
  }
  leafEvalStats.leafThrows += 1;
}

export function recordLeafEvalGatedSkip(): void {
  if (!leafEvalCountersEnabled) {
    return;
  }
  leafEvalStats.leafGatedSkips += 1;
}

export interface FormulaLeafEvalStats {
  enabled: boolean;
  leafExecs: number;
  leafThrows: number;
  leafGatedSkips: number;
}

export function __formulaLeafEvalStats__(): FormulaLeafEvalStats {
  return {
    enabled: leafEvalCountersEnabled,
    leafExecs: leafEvalStats.leafExecs,
    leafThrows: leafEvalStats.leafThrows,
    leafGatedSkips: leafEvalStats.leafGatedSkips,
  };
}

export function __resetFormulaLeafEvalStats__(): void {
  leafEvalStats.leafExecs = 0;
  leafEvalStats.leafThrows = 0;
  leafEvalStats.leafGatedSkips = 0;
}

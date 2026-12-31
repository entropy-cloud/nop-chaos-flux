import { afterEach, describe, expect, it } from 'vitest';
import {
  __resetFormulaLeafEvalStats__,
  setFormulaLeafEvalCountersEnabled,
} from '@nop-chaos/flux-formula';
import { createStateKernel } from '../kernel.js';

// FW-10 (plan docs/plans/2026-12-28-fw10-formula-signal-graph-plan.md):
// the kernel's `__formulaLeafEvalStats__` non-enumerable diagnostic hook
// proxies the flux-formula module-level leaf counter face (see
// kernel-diagnostics.ts docstring ④ for the package-boundary adjudication).

function kernelWithLeafFace(): Record<string, unknown> {
  return createStateKernel() as unknown as Record<string, unknown>;
}

afterEach(() => {
  setFormulaLeafEvalCountersEnabled(false);
  __resetFormulaLeafEvalStats__();
});

describe('FW-10 __formulaLeafEvalStats__ kernel hook', () => {
  it('exposes the module leaf-eval counter face (non-enumerable)', () => {
    const kernel = kernelWithLeafFace();
    expect(Object.propertyIsEnumerable.call(kernel, '__formulaLeafEvalStats__')).toBe(false);

    const face = kernel.__formulaLeafEvalStats__ as () => {
      enabled: boolean;
      leafExecs: number;
      leafThrows: number;
      leafGatedSkips: number;
    };
    expect(face()).toEqual({ enabled: false, leafExecs: 0, leafThrows: 0, leafGatedSkips: 0 });
  });

  it('proxy reflects the module gate state', () => {
    const kernel = kernelWithLeafFace();
    const face = kernel.__formulaLeafEvalStats__ as () => { enabled: boolean; leafExecs: number };

    setFormulaLeafEvalCountersEnabled(true);
    __resetFormulaLeafEvalStats__();
    expect(face().enabled).toBe(true);
    expect(face().leafExecs).toBe(0);

    setFormulaLeafEvalCountersEnabled(false);
    expect(face().enabled).toBe(false);
  });
});

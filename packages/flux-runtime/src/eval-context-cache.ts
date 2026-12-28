import type { EvalContext, ExpressionCompiler, ScopeRef } from '@nop-chaos/flux-core';
import { createEvalContext, createExpressionCompiler } from '@nop-chaos/flux-formula';

// FW-3 (plan docs/plans/2026-12-28-fw3-eval-allocation-reuse-plan.md):
// EvalContext reuse cache keyed by (scope instance, kernel revision), living
// on the flux-runtime side — the only layer where the kernel revision is
// visible (ScopeRef carries no revision; kernel-scope-store bumps it per
// write). resolve()/has() stay live through scope.get/has, so reuse safety
// hinges only on the materialized snapshot, which is revision-scoped: any
// write bumps the revision, the cache entry is replaced, and the next
// materialize() re-materializes. Leak prevention is structural: one entry per
// scope inside a WeakMap; a revision churn replaces the entry (the old
// context becomes garbage) and a disposed scope releases its entry with the
// key. Scopes whose store reports no revision yet (revision undefined, i.e.
// never written) fall back to fresh allocation each call — identical to the
// pre-FW-3 behavior.
//
// Diagnostic seam (not exported from the public barrel): counters + entry
// inspection for the reuse contract tests and the FW-3 allocation bench.

interface EvalContextCacheEntry {
  revision: number;
  context: EvalContext;
}

const cache = new WeakMap<ScopeRef, EvalContextCacheEntry>();

const reuseStats = { created: 0, reused: 0 };

export function createRevisionScopedEvalContext(scope: ScopeRef): EvalContext {
  const rawRevision = scope.store?.getLastChange()?.revision;
  if (rawRevision === undefined) {
    reuseStats.created += 1;
    return createEvalContext(scope);
  }
  const entry = cache.get(scope);
  if (entry && entry.revision === rawRevision) {
    reuseStats.reused += 1;
    return entry.context;
  }
  reuseStats.created += 1;
  const context = createEvalContext(scope);
  cache.set(scope, { revision: rawRevision, context });
  return context;
}

export function __fw3EvalContextReuseStats(): { created: number; reused: number } {
  return { created: reuseStats.created, reused: reuseStats.reused };
}

export function __fw3ResetEvalContextReuseStats(): void {
  reuseStats.created = 0;
  reuseStats.reused = 0;
}

export function __fw3EvalContextCacheEntry(scope: ScopeRef): { revision: number } | null {
  const entry = cache.get(scope);
  return entry ? { revision: entry.revision } : null;
}

// Default runtime compiler wired with the reuse factory (runtime-factory call
// site stays line-budget-clean; FW-3). createFormulaCompiler is re-exported so
// runtime-factory keeps a single import line (oversized-file line budget).
export { createFormulaCompiler } from '@nop-chaos/flux-formula';
export function createRevisionScopedExpressionCompiler(
  formulaCompiler: ReturnType<typeof createExpressionCompiler>['formulaCompiler'],
): ExpressionCompiler {
  return createExpressionCompiler(formulaCompiler, { contextFactory: createRevisionScopedEvalContext });
}

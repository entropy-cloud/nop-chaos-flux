import type { ActionResult, RendererRuntime, TemplateNode } from '@nop-chaos/flux-core';
import { isSchema, isSchemaArray, reportRuntimeHostIssue } from '@nop-chaos/flux-core';

/**
 * Surface (dialog/drawer) validation-plan compilation for the action runtime
 * adapter, extracted verbatim from action-adapter.ts (oversized-file debt,
 * mmr M2 delivery round): per-adapter WeakMap cache keyed on the surface body
 * object, the compile-and-extract resolver, and the shared failure-result
 * shape. Callers create one resolver per adapter via {@link
 * createSurfaceValidationPlanResolver}.
 */
export function createSurfaceValidationPlanResolver(runtime: RendererRuntime) {
  const surfaceValidationPlanCache = new WeakMap<
    object,
    { plan: TemplateNode['validationPlan'] }
  >();

  function resolveSurfaceValidationPlan(surface: Record<string, unknown>) {
    const body = surface.body;

    if (!isSchema(body) && !isSchemaArray(body)) {
      return { plan: undefined };
    }

    const cachedPlan = surfaceValidationPlanCache.get(body as object);
    if (cachedPlan) {
      return { plan: cachedPlan.plan };
    }

    try {
      const compiled = runtime.compile({
        type: 'page',
        body,
      });
      const node = compiled.node;
      const firstChild = node !== null && node.kind === 'nodes' ? node.children[0] : undefined;
      const root =
        node === null
          ? undefined
          : node.kind === 'render'
            ? node
            : firstChild && firstChild.kind === 'render'
              ? firstChild
              : undefined;
      const plan = root?.validationPlan;
      surfaceValidationPlanCache.set(body as object, { plan });
      return { plan };
    } catch (error) {
      reportRuntimeHostIssue({
        env: runtime.env,
        level: 'error',
        message: 'Failed to compile surface validation plan',
        error,
        phase: 'action',
        details: {
          reason: 'surface-validation-plan-compile-failed',
        },
      });
      return {
        plan: undefined,
        error:
          error instanceof Error ? error : new Error('Failed to compile surface validation plan'),
      };
    }
  }

  function createSurfaceValidationFailureResult(
    kind: 'dialog' | 'drawer',
    error: Error,
    surface: Record<string, unknown>,
  ): ActionResult {
    reportRuntimeHostIssue({
      env: runtime.env,
      level: 'error',
      message: `Failed to open ${kind}: validation plan compilation failed`,
      error,
      phase: 'action',
      details: {
        reason: 'surface-validation-plan-compile-failed',
        surfaceKind: kind,
        title: typeof surface.title === 'string' ? surface.title : undefined,
      },
    });
    return { ok: false, error };
  }

  return { resolveSurfaceValidationPlan, createSurfaceValidationFailureResult };
}

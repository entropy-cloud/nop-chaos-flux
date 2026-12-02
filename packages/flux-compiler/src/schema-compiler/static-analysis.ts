import type {
  BaseSchema,
  CompiledRuntimeValue,
  CompiledValueNode,
  StaticAnalysisResult,
  TemplateNode,
  TemplateRegion,
  WrapProvidersFn,
} from '@nop-chaos/flux-core';

export const PROVIDER_BUILD_ORDER = ['actionScope', 'componentRegistry', 'classAliases'] as const;

export function buildWrapProvidersClosure(
  providers: TemplateNode['providerPlan'],
): WrapProvidersFn {
  let fn: WrapProvidersFn = (_wp, _v, ch) => ch;

  for (const kind of PROVIDER_BUILD_ORDER) {
    if (providers?.[kind]) {
      const inner = fn;
      fn = (wp, v, ch) => wp(kind, v[kind], inner(wp, v, ch));
    }
  }

  return fn;
}

/**
 * mmr M5 T4-1 (plan 2026-11-28-mmr-m5-static-analysis-perf-plan.md): the
 * static dependency set of a node is the union of the read-only dependency
 * projections of its compiled value surfaces (propsProgram + metaProgram) —
 * the exact surfaces whose runtime evaluation populates per-node leaf
 * dependency sets (flux-formula evaluate.ts per-leaf collector). Root paths
 * are normalized by the projection itself; hand-assembled compiled values
 * without a projection contribute nothing.
 *
 * Action/reaction/source programs are the ephemeral evaluation surface
 * (docs/architecture/dependency-tracking.md Gap 3) and are out of the
 * superset contract by adjudication.
 */
function collectDependencies(node: TemplateNode): readonly string[] {
  const roots = new Set<string>();
  collectFromRuntimeValue(node.propsProgram, roots);
  for (const value of Object.values(node.metaProgram)) {
    collectFromRuntimeValue(value, roots);
  }
  return [...roots].sort();
}

function collectFromRuntimeValue(
  value: CompiledRuntimeValue<unknown>,
  roots: Set<string>,
): void {
  if (value.kind !== 'dynamic') {
    return;
  }
  collectFromValueNode(value.node, roots);
}

function collectFromValueNode(node: CompiledValueNode<unknown>, roots: Set<string>): void {
  switch (node.kind) {
    case 'expression-node':
    case 'template-node':
      for (const dependency of node.compiled.projectDependencies?.() ?? []) {
        roots.add(dependency);
      }
      return;
    case 'array-node':
      node.items.forEach((item) => collectFromValueNode(item, roots));
      return;
    case 'object-node':
      Object.values(node.entries).forEach((entry) => collectFromValueNode(entry, roots));
      return;
    case 'static-node':
      return;
  }
}

function getRegionChildren(region: TemplateRegion): readonly TemplateNode[] {
  if (!region.node) {
    return [];
  }

  if (Array.isArray(region.node)) {
    return region.node;
  }

  return [region.node] as readonly TemplateNode[];
}

function isMetaProgramStatic(metaProgram: TemplateNode['metaProgram']): boolean {
  for (const field of Object.values(metaProgram)) {
    if (field && !field.isStatic) {
      return false;
    }
  }
  return true;
}

export function computeStaticAnalysis(
  node: TemplateNode,
  schema: BaseSchema,
): StaticAnalysisResult {
  const renderer = node.component.definition;

  if (!renderer.staticCapable) {
    return {
      isStaticContent: false,
      dependencies: collectDependencies(node),
    };
  }

  if (!node.propsProgram.isStatic) {
    return {
      isStaticContent: false,
      dependencies: collectDependencies(node),
    };
  }

  if (!isMetaProgramStatic(node.metaProgram)) {
    return {
      isStaticContent: false,
      dependencies: collectDependencies(node),
    };
  }

  if (schema.name) {
    return {
      isStaticContent: false,
      dependencies: collectDependencies(node),
    };
  }

  if (Object.keys(node.eventPlans).length > 0) {
    return {
      isStaticContent: false,
      dependencies: collectDependencies(node),
    };
  }

  if (node.scopePlan.kind !== 'inherit') {
    return {
      isStaticContent: false,
      dependencies: collectDependencies(node),
    };
  }

  for (const region of Object.values(node.regions)) {
    for (const child of getRegionChildren(region)) {
      if (!child.staticAnalysis?.isStaticContent) {
        return {
          isStaticContent: false,
          dependencies: collectDependencies(node),
        };
      }
    }
  }

  return { isStaticContent: true, dependencies: [] };
}

import type { FormulaAstNode } from '../ast.js';
import { normalizeRootPath } from '@nop-chaos/flux-core';

/**
 * mmr M5 T4-1 (plan 2026-11-28-mmr-m5-static-analysis-perf-plan.md): static
 * dependency projection over a BOUND formula AST. Mirrors the runtime
 * recordPath semantics of the evaluator exactly, at root granularity:
 *
 * - identifier channel (evaluator.ts:349-351): every identifier the runtime
 *   can reach `recordPath` on. Lambda-frame-resolved identifiers are never
 *   recorded (frame short-circuit, evaluator.ts:330-334) and are excluded;
 *   `library`/`namespace` bindings return before the record guard and are
 *   excluded; `scope` bindings always record; `undefined` bindings record
 *   only when the live registry lacks the name at evaluation time — the
 *   static projection conservatively includes them (superset requirement:
 *   the projection must cover the registry-lacking case).
 * - member channel (evaluator.ts:386-393): non-computed member access on a
 *   scope-bound identifier with a string property records
 *   `${object}.${prop}`; recorded paths are root-normalized by the collector
 *   (flux-formula scope.ts recordPath → normalizeRootPath), so member paths
 *   collapse onto their root identifier here as well.
 * - wildcard channel: `recordWildcard` has zero production emitters since the
 *   proxy-scope removal (scope.ts:131-133, plan 2026-09-28-6 P14) — there is
 *   no static construct that materializes the whole scope, so the projection
 *   emits root paths only (documented vacuous mapping, adjudicated in the
 *   plan).
 *
 * The projection is computed once per compilation (after bindAst) and cached
 * on the compiled product via `projectDependencies()`; the compile-cache hit
 * path reuses it without re-walking.
 */
export function projectAstDependencyRoots(ast: FormulaAstNode): readonly string[] {
  const roots = new Set<string>();
  walkAndProject(ast, new Set<string>(), roots);
  return [...roots].sort();
}

function addRoot(rawPath: string, roots: Set<string>): void {
  const normalized = normalizeRootPath(rawPath);
  if (normalized) {
    roots.add(normalized);
  }
}

function propertyKeyName(node: FormulaAstNode): string | undefined {
  if (node.type === 'Identifier') {
    return node.name;
  }
  if (node.type === 'Literal' && typeof node.value === 'string') {
    return node.value;
  }
  return undefined;
}

function walkAndProject(
  node: FormulaAstNode,
  lambdaParams: Set<string>,
  roots: Set<string>,
): void {
  switch (node.type) {
    case 'Literal':
      return;
    case 'Identifier': {
      if (lambdaParams.has(node.name)) {
        return;
      }
      if (node.binding === 'library' || node.binding === 'namespace') {
        return;
      }
      addRoot(node.name, roots);
      return;
    }
    case 'MemberExpression': {
      // Member channel: mirrors evaluator.ts:386-393 — the runtime records
      // `${object.name}.${prop}` for non-computed scope-bound objects with a
      // string property key.
      const key = node.computed ? undefined : propertyKeyName(node.property);
      if (
        key !== undefined &&
        node.object.type === 'Identifier' &&
        node.object.binding === 'scope' &&
        !lambdaParams.has(node.object.name)
      ) {
        addRoot(`${node.object.name}.${key}`, roots);
      }
      walkAndProject(node.object, lambdaParams, roots);
      if (node.computed) {
        walkAndProject(node.property, lambdaParams, roots);
      }
      return;
    }
    case 'UnaryExpression':
      walkAndProject(node.argument, lambdaParams, roots);
      return;
    case 'BinaryExpression':
    case 'LogicalExpression':
    case 'NullCoalesceExpression':
      walkAndProject(node.left, lambdaParams, roots);
      walkAndProject(node.right, lambdaParams, roots);
      return;
    case 'ConditionalExpression':
      walkAndProject(node.test, lambdaParams, roots);
      walkAndProject(node.consequent, lambdaParams, roots);
      walkAndProject(node.alternate, lambdaParams, roots);
      return;
    case 'ArrayExpression':
      node.elements.forEach((element) => walkAndProject(element, lambdaParams, roots));
      return;
    case 'ObjectExpression':
      node.properties.forEach((property) => {
        if (property.computed) {
          walkAndProject(property.key, lambdaParams, roots);
        }
        walkAndProject(property.value, lambdaParams, roots);
      });
      return;
    case 'CallExpression':
      walkAndProject(node.callee, lambdaParams, roots);
      node.arguments.forEach((argument) => walkAndProject(argument, lambdaParams, roots));
      return;
    case 'ArrowFunctionExpression': {
      const innerParams = new Set(lambdaParams);
      for (const param of node.params) {
        innerParams.add(param.name);
      }
      walkAndProject(node.body, innerParams, roots);
      return;
    }
  }
}

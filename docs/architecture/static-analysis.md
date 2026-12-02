# Static Analysis

> Last Updated: 2026-11-29

## Overview

Static analysis is a compiler-computed optimization that identifies which parts of a schema tree are fully static (no runtime dependencies). This information enables framework adapters to optimize rendering by skipping unnecessary re-renders for static content.

## Design Principles

1. **Compiler-computed**: Static analysis is performed at compile time, not runtime
2. **Bottom-up traversal**: Children are analyzed first, results propagate up
3. **Renderer-declared capability**: Renderers declare `staticCapable` to indicate they support static rendering
4. **Framework adapter responsibility**: How to use static analysis is up to the framework layer

## Static Analysis Result

```typescript
interface StaticAnalysisResult {
  isStaticContent: boolean; // True if this node and all descendants are static
  dependencies: readonly string[]; // Dependency paths (empty if static)
}
```

### `dependencies` Contract (mmr M5 T4-1, plan 2026-11-28-mmr-m5-static-analysis-perf-plan.md)

`dependencies` is the compiler-computed **static dependency set** of the node:
root-normalized scope-binding roots (same normalization as the runtime
collector), projected from the node's compiled value surfaces
(`propsProgram` + `metaProgram`) through read-only `projectDependencies()`
handles on `CompiledExpression` / `CompiledStringTemplate`.

- **Superset property**: for every node, the runtime dependency set observed
  by the per-leaf scope collector during evaluation of the node's own
  compiled value programs (the set stored on leaf states,
  `packages/flux-formula/src/evaluate.ts:92-108` — including the throw path)
  is a subset of `dependencies`. Enforced corpus-wide by
  `apps/playground/src/complex-pages/__tests__/static-analysis-superset.test.ts`
  (64 page-schemas, per-node runtime ⊆ static).
- **Projection semantics** mirror the runtime `recordPath` channels exactly
  (`packages/flux-formula/src/compile/dependency-projection.ts`): identifier
  channel excludes `library`/`namespace` bindings and lambda-frame params;
  `undefined` bindings are conservatively included (runtime records them when
  the live registry lacks the name); member channel covers non-computed
  scope-bound member reads. The runtime wildcard channel (`recordWildcard` →
  `['*']`) has zero production emitters, so the projection emits root paths
  only (documented vacuous mapping).
- **Surface scope**: props/meta programs only. Action/reaction/source
  programs are the ephemeral evaluation surface
  (`docs/architecture/dependency-tracking.md` Gap 3) and are out of the
  contract by adjudication.
- **Consumers must exist**: the debugger dependency graph seeds its cold
  state from this set at first `queryDependencyImpact`
  (`packages/nop-debugger/src/static-seeding.ts`) — zero-read products for
  this field are prohibited (roadmap §8.4).

## Static Conditions

A node is considered **static** when ALL of the following are true:

| Condition                         | Why                                            |
| --------------------------------- | ---------------------------------------------- |
| `renderer.staticCapable === true` | Renderer must support static rendering         |
| `propsProgram.isStatic === true`  | Props must have no expressions                 |
| `metaProgram` fields all static   | visible/disabled/etc. must have no expressions |
| `schema.name === undefined`       | No data binding                                |
| `eventPlans` is empty             | No event handlers                              |
| `scopePlan.kind === 'inherit'`    | Doesn't create new scope                       |
| All children static               | Recursive, but computed bottom-up              |

## Renderer staticCapable Declaration

Renderers must declare their static capability:

```typescript
const textRenderer: RendererDefinition = {
  type: 'text',
  component: TextRenderer,
  staticCapable: true, // Display-only, no interaction
};

const inputRenderer: RendererDefinition = {
  type: 'input-text',
  component: InputRenderer,
  staticCapable: false, // Interactive, always needs hydration
};
```

**Display-only renderers** (`staticCapable: true`):

- `text`, `icon`, `badge`, `image`, `divider`
- `container`, `flex`, `fragment`, `panel`, `card`

**Interactive renderers** (`staticCapable: false` or default):

- All form inputs (`input-*`, `select`, `checkbox`, etc.)
- `button`, `tabs`, `table`, `tree`
- `form`, `dialog`, `drawer`
- Domain host renderers

## Compilation Flow

```
Schema
  ↓
compileSchemaToTemplateNodes()
  ↓
compileSingleNode() for each node (recursive, depth-first)
  ↓
  1. Compile regions (children first)
  2. Build TemplateNode
  3. Compute static analysis (children already have results)
  ↓
TemplateNode with staticAnalysis
```

## Framework Adapter Usage

Framework adapters can use `staticAnalysis` for optimization decisions:

```typescript
// Example: React adapter might skip React.memo for static content
function renderNode(node: TemplateNode) {
  if (node.staticAnalysis?.isStaticContent) {
    // Could render as static HTML string
    // Could skip memo wrapper
    // Could mark for server-only rendering
  }
  // ...
}
```

Note: The DSL layer provides the analysis; the framework layer decides how to use it.

## Related Files

- `packages/flux-core/src/types/renderer-core.ts` - `RendererDefinition.staticCapable`
- `packages/flux-core/src/types/node-identity.ts` - `StaticAnalysisResult`, `TemplateNode.staticAnalysis`
- `packages/flux-core/src/types/compiled-value-types.ts` - `projectDependencies()` on `CompiledExpression` / `CompiledStringTemplate`
- `packages/flux-formula/src/compile/dependency-projection.ts` - static AST dependency projection (identifier + member channels)
- `packages/flux-compiler/src/schema-compiler/static-analysis.ts` - `computeStaticAnalysis()` + `collectDependencies()` fill
- `packages/nop-debugger/src/static-seeding.ts` - dependency-graph cold-state consumer wiring
- `packages/flux-compiler/src/schema-compiler-static-analysis.test.ts` - Unit tests

## See Also

- `docs/archive/plans/131-static-analysis-optimization-plan.md` - Implementation history
- `docs/experiments/v11-final-design.md` - Original design discussion

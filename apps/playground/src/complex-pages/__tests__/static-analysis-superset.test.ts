import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createSchemaCompiler } from '@nop-chaos/flux-compiler';
import { createExpressionCompiler } from '@nop-chaos/flux-formula';
import { showcaseRegistry, showcaseFormulaCompiler } from '../shared/render-host';
import type {
  CompiledRuntimeValue,
  CompiledSchema,
  EvalContext,
  ExpressionExecutionEnv,
  RuntimeValueStateNode,
  ScopeDependencySet,
  TemplateNode,
} from '@nop-chaos/flux-core';

// mmr M5 Phase 2 T4-1 superset discriminator (plan
// 2026-11-28-mmr-m5-static-analysis-perf-plan.md): for every node of every
// complex-page corpus schema, the runtime dependency set observed by the
// per-leaf scope collector during evaluation of the node's own compiled
// props/meta programs must be a SUBSET of the compiler-computed
// `staticAnalysis.dependencies` (root-normalized on both sides).
//
// Production runtime truth (flux-formula evaluate.ts:92-108): each leaf
// evaluation collects identifier/member reads through the injected collector
// and stores the finalized set on the leaf state — including on the throw
// path. The static projection contract therefore covers exactly the value
// surfaces whose runtime evaluation populates per-node dependency sets
// (propsProgram + metaProgram). Action/reaction/source programs are the
// ephemeral evaluation surface (docs/architecture/dependency-tracking.md
// Gap 3) and are out of this contract by adjudication.
//
// Wildcard形态 adjudication: the runtime wildcard channel
// (`ScopeDependencyCollector.recordWildcard` → `['*']` + broadAccess) has
// ZERO production emitters since the proxy-scope removal (flux-formula
// scope.ts:131-133, plan 2026-09-28-6 P14) — the corpus discriminator
// therefore pins wildcard=true as unreachable in corpus evaluation and the
// static projection emits root paths only (documented vacuous mapping).

const schemaDir = resolve(process.cwd(), 'src/complex-pages/page-schemas');
const files = readdirSync(schemaDir).filter((f) => f.endsWith('.json'));

function buildCompiler() {
  return createSchemaCompiler({
    registry: showcaseRegistry,
    expressionCompiler: createExpressionCompiler(showcaseFormulaCompiler),
  });
}

const evalEnv: ExpressionExecutionEnv = { monitor: undefined };

function makeEvalContext(): EvalContext {
  const context: EvalContext = {
    resolve: () => undefined,
    has: () => true,
    materialize: () => ({}),
  };
  return context;
}

// Production runtime truth extraction: evaluate.ts evaluateLeaf installs a
// fresh per-leaf collector on the context and stores the finalized set on the
// leaf state (including on the throw path, evaluate.ts:103-108). The runtime
// dependency set of a compiled value is therefore read from the state tree
// after exec — not from an externally attached collector (which the per-leaf
// swap shadows).
function collectRuntimeSet(value: CompiledRuntimeValue<unknown>): ScopeDependencySet | null {
  if (value.kind !== 'dynamic') {
    return null;
  }
  const state = value.createState();
  try {
    value.exec(makeEvalContext(), evalEnv, state);
  } catch {
    // Throw-path recording contract (evaluate.ts:103-108): the leaf states
    // carry whatever was traversed before the throw — exactly what
    // production would keep.
  }
  return mergeStateDependencies(state.root);
}

function mergeStateDependencies(node: RuntimeValueStateNode): ScopeDependencySet {
  const paths: string[] = [];
  let wildcard = false;
  let broadAccess = false;
  const stack: RuntimeValueStateNode[] = [node];
  while (stack.length > 0) {
    const current = stack.pop() as RuntimeValueStateNode;
    if (current.kind === 'leaf-state') {
      const deps = current.dependencies;
      if (!deps) {
        continue;
      }
      if (deps.wildcard) {
        wildcard = true;
        broadAccess = true;
      }
      for (const path of deps.paths) {
        if (!paths.includes(path)) {
          paths.push(path);
        }
      }
      continue;
    }
    if (current.kind === 'array-state') {
      stack.push(...current.items);
      continue;
    }
    stack.push(...Object.values(current.entries));
  }
  return { paths: wildcard ? ['*'] : paths.sort(), wildcard, broadAccess };
}

function isDynamic(value: CompiledRuntimeValue<unknown> | undefined): boolean {
  return value?.kind === 'dynamic';
}

function* walkTemplateRegions(node: TemplateNode): Generator<TemplateNode> {
  yield node;
  for (const region of Object.values(node.regions)) {
    const children = region.node
      ? Array.isArray(region.node)
        ? region.node
        : [region.node]
      : [];
    for (const child of children) {
      yield* walkTemplateRegions(child);
    }
  }
}

function* walkTemplateNodes(compiled: CompiledSchema): Generator<TemplateNode> {
  const root = compiled.node;
  if (!root) {
    return;
  }
  if (root.kind === 'render') {
    yield* walkTemplateRegions(root);
    return;
  }
  if (root.kind === 'nodes') {
    for (const child of root.children) {
      if (child.kind === 'render') {
        yield* walkTemplateRegions(child);
      }
    }
  }
  // 'error' / 'empty' roots carry no TemplateNode; the corpus is
  // compile-clean (plan 595 full-code gate), so this branch is diagnostic.
}

function mergeScopeDependencySets(sets: readonly ScopeDependencySet[]): ScopeDependencySet {
  const paths: string[] = [];
  let wildcard = false;
  let broadAccess = false;
  for (const set of sets) {
    if (set.wildcard) {
      wildcard = true;
      broadAccess = true;
    }
    for (const path of set.paths) {
      if (!paths.includes(path)) {
        paths.push(path);
      }
    }
  }
  return {
    paths: wildcard ? ['*'] : paths.sort(),
    wildcard,
    broadAccess,
  };
}

function nodeRuntimeDependencySet(node: TemplateNode): ScopeDependencySet {
  const runtimeSets: ScopeDependencySet[] = [];

  const propsSet = collectRuntimeSet(node.propsProgram);
  if (propsSet) {
    runtimeSets.push(propsSet);
  }

  for (const value of Object.values(node.metaProgram)) {
    if (!isDynamic(value)) {
      continue;
    }
    const set = collectRuntimeSet(value);
    if (set) {
      runtimeSets.push(set);
    }
  }

  return mergeScopeDependencySets(runtimeSets);
}

describe('static-analysis dependencies superset discriminator (mmr M5 T4-1)', () => {
  it('discovers the page-schema corpus', () => {
    expect(files.length).toBeGreaterThan(30);
  });

  for (const file of files) {
    it(`runtime dependencies ⊆ staticAnalysis.dependencies for ${file}`, () => {
      const schema = JSON.parse(readFileSync(resolve(schemaDir, file), 'utf8'));
      const compiled = buildCompiler().compile(schema);
      const violations: string[] = [];
      const wildcardHits: string[] = [];
      let checkedNodes = 0;
      let dynamicNodes = 0;

      for (const node of walkTemplateNodes(compiled)) {
        checkedNodes += 1;
        const runtime = nodeRuntimeDependencySet(node);
        if (runtime.wildcard) {
          wildcardHits.push(`${node.templatePath} (${node.rendererType})`);
        }
        if (runtime.paths.length === 0) {
          continue;
        }
        dynamicNodes += 1;
        const staticPaths = new Set(node.staticAnalysis?.dependencies ?? []);
        const missing = runtime.paths.filter((path) => !staticPaths.has(path));
        if (missing.length > 0) {
          violations.push(
            `${node.templatePath} (${node.rendererType}) missing [${missing.join(', ')}] ` +
              `static=[${(node.staticAnalysis?.dependencies ?? []).join(', ')}]`,
          );
        }
      }

      expect(wildcardHits, 'runtime wildcard is unreachable in corpus evaluation').toEqual([]);
      expect(
        violations,
        `${file}: staticAnalysis.dependencies must be a superset of the runtime ` +
          `collector set on every node (checked ${checkedNodes} nodes, ` +
          `${dynamicNodes} with dynamic props/meta)`,
      ).toEqual([]);
      expect(checkedNodes, 'corpus compile must yield render nodes').toBeGreaterThan(0);
    });
  }
});

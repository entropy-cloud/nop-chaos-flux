import type {
  ArrayValueNode,
  CompiledValueNode,
  EvalContext,
  ExpressionValueNode,
  ObjectValueNode,
  RendererEnv,
  RuntimeValueState,
  RuntimeValueStateNode,
  TemplateValueNode,
  ValueEvaluationResult,
} from '@nop-chaos/flux-core';
import { commitCompositeState, normalizeRootPath } from '@nop-chaos/flux-core';
import {
  recordLeafEvalExec,
  recordLeafEvalGatedSkip,
  recordLeafEvalThrow,
} from './leaf-eval-diagnostics.js';
import { createEvalContext, createScopeDependencyCollector } from './scope.js';

function createLeafState<T = unknown>(): RuntimeValueState<T> {
  return {
    root: {
      kind: 'leaf-state',
      initialized: false,
    },
  };
}

function createStateFromNode<T = unknown>(node: CompiledValueNode<T>): RuntimeValueState<T> {
  switch (node.kind) {
    case 'static-node':
    case 'expression-node':
    case 'template-node':
      return createLeafState<T>();
    case 'array-node':
      return {
        root: {
          kind: 'array-state',
          initialized: false,
          items: node.items.map((item) => createStateFromNode(item).root),
        },
      };
    case 'object-node': {
      const entries: Record<string, RuntimeValueStateNode> = {};
      for (const key of node.keys) {
        entries[key] = createStateFromNode(node.entries[key]).root;
      }

      return {
        root: {
          kind: 'object-state',
          initialized: false,
          entries,
        },
      };
    }
  }
}

function evaluateNode<T>(
  node: CompiledValueNode<T>,
  context: EvalContext,
  env: RendererEnv,
  stateNode: RuntimeValueStateNode,
  transform?: (value: unknown) => unknown,
): ValueEvaluationResult<T> {
  switch (node.kind) {
    case 'static-node':
      return {
        value: transform ? (transform(node.value) as T) : node.value,
        changed: false,
        reusedReference: true,
      };
    case 'expression-node':
      return evaluateLeaf(node, context, env, stateNode, transform);
    case 'template-node':
      return evaluateLeaf(node, context, env, stateNode, transform);
    case 'array-node':
      return evaluateArray(node, context, env, stateNode) as ValueEvaluationResult<T>;
    case 'object-node':
      return evaluateObject(node, context, env, stateNode) as ValueEvaluationResult<T>;
  }
}

/**
 * FW-10 leaf-gate hit test (root-granularity, mirroring the collector's
 * normalizeRootPath caliber): a change hits the leaf when any change path
 * shares a root with a recorded dependency path. Wildcard/replace changes
 * always hit. The recorded dependency paths are already root-normalized by
 * createScopeDependencyCollector.
 */
function changeHitsLeafDependencies(
  change: { paths: readonly string[]; kind?: 'update' | 'merge' | 'replace' },
  dependencies: { paths: readonly string[] },
): boolean {
  if (change.kind === 'replace') {
    return true;
  }
  const dependencyRoots = new Set(dependencies.paths);
  for (const path of change.paths) {
    if (path === '*') {
      return true;
    }
    const root = normalizeRootPath(path);
    if (root !== undefined && dependencyRoots.has(root)) {
      return true;
    }
  }
  return false;
}

function evaluateLeaf<T>(
  node: ExpressionValueNode<T> | TemplateValueNode<T>,
  context: EvalContext,
  env: RendererEnv,
  stateNode: RuntimeValueStateNode,
  transform?: (value: unknown) => unknown,
): ValueEvaluationResult<T> {
  if (stateNode.kind !== 'leaf-state') {
    throw new Error(`Invalid runtime state for ${node.kind}`);
  }

  // FW-10 leaf dependency gate (plan
  // docs/plans/2026-12-28-fw10-formula-signal-graph-plan.md, Phase 2
  // adjudication option ③): skip exec when the recorded dependency revision
  // proves no hit. Conservative by construction — the gate is only active on
  // stores whose change feed observes every write with an advancing revision
  // (lastChangeTracksWrites): there, gate-skip requires either an unchanged
  // revision (provably nothing written) or exactly one intervening change
  // whose root-normalized paths miss the leaf's recorded dependency roots.
  // On all other stores (composite revision interleaving, form-signal
  // adapter channels that can commit changes without a revision bump) the
  // last observed change is NOT the complete write window — the gate stays
  // fully disabled (pre-gate behavior).
  // Wildcard/broadAccess dependencies, wildcard/replace changes, revision
  // gaps >= 2 (intermediate changes unobservable), and leaves whose last
  // exec threw (F1: re-throw byte-identically each pass) always execute.
  // Collector semantics are untouched: dependencies are recorded exactly as
  // before on every real exec and kept verbatim on skips (subscriptions stay
  // armed — red line 3/4).
  const peek = context.peekChange?.();
  const currentChange = peek?.change;
  const currentRevision = currentChange?.revision;
  const recordedDependencies = stateNode.dependencies;
  const gateEligible =
    stateNode.initialized &&
    stateNode.lastEvalThrew !== true &&
    typeof currentRevision === 'number' &&
    typeof stateNode.lastEvalRevision === 'number' &&
    recordedDependencies !== undefined &&
    recordedDependencies.paths.length > 0 &&
    !recordedDependencies.wildcard &&
    !recordedDependencies.broadAccess;
  if (gateEligible) {
    const revisionDelta = currentRevision! - stateNode.lastEvalRevision!;
    const skipExec =
      peek!.tracksWrites &&
      (revisionDelta === 0 ||
        (revisionDelta === 1 &&
          !changeHitsLeafDependencies(currentChange!, recordedDependencies)));
    if (skipExec) {
      // Watermark advance on skip is sound on tracksWrites stores: delta 0
      // means provably nothing written; delta 1 means the single intervening
      // change was exactly the one hit-tested — verified no-hit → the leaf is
      // proven clean through this revision. (Without the advance, skipped
      // leaves would drift out of the ±1 observable window and fall back to
      // conservative re-exec.)
      stateNode.lastEvalRevision = currentRevision;
      // FW-10: keep the enclosing read-tracker armed. A skipped leaf performs
      // no scope reads, so an enclosing kernel tracker (WI7 resolution
      // computed, watch, useScopeSelector) would otherwise record a shrunk
      // dependency set that no longer matches writes on the leaf's real
      // dependency roots — silently disarming the invalidation that must
      // trigger the next re-execution. Re-recording the leaf's stored
      // dependencies (exactly the paths the cached value depends on) keeps
      // the enclosing computed's tracked set at least as wide as required.
      // Wildcard/broadAccess leaves never reach this branch (gate-ineligible).
      if (context.recordDependency) {
        for (const path of recordedDependencies.paths) {
          context.recordDependency(path);
        }
      } else if (context.collector) {
        for (const path of recordedDependencies.paths) {
          context.collector.recordPath(path);
        }
      }
      recordLeafEvalGatedSkip();
      return {
        value: stateNode.lastValue as T,
        changed: false,
        reusedReference: true,
      };
    }
  }

  const { collector, finalize } = createScopeDependencyCollector();
  const prevCollector = context.collector;
  context.collector = collector;
  let value = undefined as T;
  let threw = false;
  let lastError: unknown;
  try {
    recordLeafEvalExec();
    value = node.compiled.exec(context, env);
    if (transform) {
      value = transform(value) as T;
    }
  } catch (error) {
    threw = true;
    lastError = error;
  } finally {
    context.collector = prevCollector;
    // Dependencies are recorded even when exec throws: the traversed scope
    // paths (recorded before the throwing member access) let downstream
    // consumers stay subscribed and re-evaluate once the missing scope
    // variable is published. finalize() is a pure read, safe to call here
    // and again below on the success path.
    stateNode.dependencies = finalize();
  }
  if (threw) {
    // FW-10 bookkeeping: a thrown exec never arms the gate (the next pass
    // must re-execute — and re-throw — until the missing variable publishes).
    stateNode.lastEvalThrew = true;
    if (typeof currentRevision === 'number') {
      stateNode.lastEvalRevision = currentRevision;
    }
    recordLeafEvalThrow();
    throw lastError;
  }
  stateNode.lastEvalThrew = false;
  if (typeof currentRevision === 'number') {
    stateNode.lastEvalRevision = currentRevision;
  }
  const dependencies = stateNode.dependencies;

  if (stateNode.initialized && Object.is(stateNode.lastValue, value)) {
    stateNode.dependencies = dependencies;
    return {
      value: stateNode.lastValue as T,
      changed: false,
      reusedReference: true,
    };
  }

  stateNode.initialized = true;
  stateNode.lastValue = value;
  stateNode.dependencies = dependencies;

  return {
    value,
    changed: true,
    reusedReference: false,
  };
}

function evaluateArray(
  node: ArrayValueNode,
  context: EvalContext,
  env: RendererEnv,
  stateNode: RuntimeValueStateNode,
): ValueEvaluationResult<any[]> {
  if (stateNode.kind !== 'array-state') {
    throw new Error('Invalid runtime state for array-node');
  }

  if (stateNode.items.length !== node.items.length) {
    stateNode.items = node.items.map((item) => createStateFromNode(item).root);
    stateNode.initialized = false;
  }

  let anyChildChanged = false;
  const nextValue = node.items.map((item, index) => {
    const result = evaluateNode(item, context, env, stateNode.items[index]);
    if (result.changed) anyChildChanged = true;
    return result.value;
  });

  return commitCompositeState(stateNode, nextValue, anyChildChanged);
}

function evaluateObject(
  node: ObjectValueNode,
  context: EvalContext,
  env: RendererEnv,
  stateNode: RuntimeValueStateNode,
): ValueEvaluationResult<Record<string, unknown>> {
  if (stateNode.kind !== 'object-state') {
    throw new Error('Invalid runtime state for object-node');
  }

  const currentKeys = Object.keys(stateNode.entries);
  const keySet = new Set(node.keys);
  const needsRebuild =
    node.keys.some((key) => !(key in stateNode.entries)) ||
    currentKeys.some((key) => !keySet.has(key));
  if (needsRebuild) {
    const entries: Record<string, RuntimeValueStateNode> = {};
    for (const key of node.keys) {
      entries[key] =
        key in stateNode.entries
          ? stateNode.entries[key]
          : createStateFromNode(node.entries[key]).root;
    }
    stateNode.entries = entries;
    stateNode.initialized = false;
  }

  let anyChildChanged = false;
  const nextValue: Record<string, unknown> = {};
  for (const key of node.keys) {
    const result = evaluateNode(node.entries[key], context, env, stateNode.entries[key]);
    if (result.changed) anyChildChanged = true;
    nextValue[key] = result.value;
  }

  return commitCompositeState(stateNode, nextValue, anyChildChanged);
}

export { createEvalContext, createStateFromNode, evaluateNode };

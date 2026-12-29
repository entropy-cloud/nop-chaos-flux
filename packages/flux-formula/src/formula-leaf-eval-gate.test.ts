import { afterEach, describe, expect, it } from 'vitest';
import type { RendererEnv, ScopeChange, ScopeRef } from '@nop-chaos/flux-core';
import type { DynamicRuntimeValue } from '@nop-chaos/flux-core';
import { createExpressionCompiler } from './expression-compiler.js';
import {
  __formulaLeafEvalStats__,
  __resetFormulaLeafEvalStats__,
  setFormulaLeafEvalCountersEnabled,
} from './leaf-eval-diagnostics.js';

// FW-10 (plan docs/plans/2026-12-28-fw10-formula-signal-graph-plan.md) Phase 3:
// leaf-level dependency-gated evaluation. Red line 4: wildcard/broadAccess
// leaves never gate (conservative exec). Red line 3: skips only ever narrow a
// `changed:true` result into the existing Object.is short-circuit shape
// ({value: lastValue, changed:false, reusedReference:true}); dependency
// collection (collector semantics) is untouched. F1: a leaf whose last exec
// threw is never gated — every pass re-executes (re-throw byte-identical),
// dependencies still finalize on the throw path.


function compileDynamic<T>(compiler: ReturnType<typeof createExpressionCompiler>, source: string) {
  // compileValue<T> treats its input as the compiled literal type; the source
  // string is the authoring form, the compiled value shape is irrelevant for
  // these gate/counter tests (results are asserted via evaluate*).
  return compiler.compileValue(source) as DynamicRuntimeValue<T>;
}

const env: RendererEnv = {
  fetcher: async <T>() => ({ status: 0, data: null as T }),
  notify: () => undefined,
};

interface GateScopeOptions {
  store?: { getLastChange(): ScopeChange | undefined; lastChangeTracksWrites?: boolean };
}

function makeScope(data: Record<string, any>, options?: GateScopeOptions): ScopeRef {
  return {
    id: 'test',
    path: 'test',
    value: data,
    get(path: string) {
      return path.split('.').reduce<unknown>((cur, seg) => {
        if (cur == null || typeof cur !== 'object') return undefined;
        return (cur as Record<string, unknown>)[seg];
      }, data);
    },
    has(path: string) {
      return this.get(path) !== undefined;
    },
    readOwn: () => data,
    readVisible: () => data,
    materializeVisible: () => data,
    update: () => undefined,
    merge: () => {},
    ...(options?.store ? { store: options.store } : {}),
  } as ScopeRef;
}

function createChangeStore(tracksWrites = true) {
  let lastChange: ScopeChange | undefined;
  return {
    getLastChange: () => lastChange,
    // Kernel-like stores expose the tracksWrites face (gate licensed);
    // composite-like stores omit it (gate fully disabled).
    ...(tracksWrites ? { lastChangeTracksWrites: true } : {}),
    publish(change: ScopeChange) {
      lastChange = change;
    },
  };
}

function stats() {
  return __formulaLeafEvalStats__();
}

afterEach(() => {
  setFormulaLeafEvalCountersEnabled(false);
  __resetFormulaLeafEvalStats__();
});

describe('FW-10 leaf dependency gate (Phase 3 red-first discriminating suite)', () => {
  it('core discriminating assertion: passes at an unchanged revision execute zero leaves', () => {
    setFormulaLeafEvalCountersEnabled(true);
    __resetFormulaLeafEvalStats__();

    const changeStore = createChangeStore();
    changeStore.publish({ paths: ['a'], kind: 'update', revision: 7 });
    const scope = makeScope({ a: 1, b: 2 }, { store: changeStore });

    const compiler = createExpressionCompiler();
    const leaves = ['${a + 1}', '${b + 1}'].map((src) => {
      const compiled = compileDynamic(compiler, src);
      return { compiled, state: compiler.createState(compiled) };
    });
    const expectedValues = [2, 3];

    // First pass: cold states must execute.
    for (const leaf of leaves) {
      compiler.evaluateValue(leaf.compiled, scope, env, leaf.state);
    }
    expect(stats().leafExecs).toBe(2);
    expect(stats().leafGatedSkips).toBe(0);

    // Three more passes at the same revision: dependencies unchanged → the
    // pre-gate form re-executed every leaf (would make leafExecs 8); the
    // gated form must execute zero additional leaves.
    for (let pass = 0; pass < 3; pass += 1) {
      for (const [leafIndex, leaf] of leaves.entries()) {
        expect(compiler.evaluateValue(leaf.compiled, scope, env, leaf.state)).toBe(expectedValues[leafIndex]);
      }
    }
    expect(stats().leafExecs).toBe(2);
    expect(stats().leafGatedSkips).toBe(6);
  });

  it('revision +1 with a root-missed change skips exec; a root-hit change re-executes with the new value', () => {
    setFormulaLeafEvalCountersEnabled(true);
    __resetFormulaLeafEvalStats__();

    const changeStore = createChangeStore();
    const data: Record<string, unknown> = { hit: 1, miss: 10 };
    changeStore.publish({ paths: ['init'], kind: 'update', revision: 1 });
    const scope = makeScope(data, { store: changeStore });

    const compiler = createExpressionCompiler();
    const hitLeaf = compileDynamic(compiler, '${hit + 1}');
    const hitState = compiler.createState(hitLeaf);
    const missLeaf = compileDynamic(compiler, '${miss + 1}');
    const missState = compiler.createState(missLeaf);

    compiler.evaluateValue(hitLeaf, scope, env, hitState);
    compiler.evaluateValue(missLeaf, scope, env, missState);
    expect(stats().leafExecs).toBe(2);

    // Write to an unrelated root (revision 2): both leaves' dependencies are
    // unchanged → zero exec, values reused.
    data.miss = 99; // scope data mutated WITHOUT a change on their roots
    changeStore.publish({ paths: ['other'], kind: 'update', revision: 2 });
    expect(compiler.evaluateValue(hitLeaf, scope, env, hitState)).toBe(2);
    expect(compiler.evaluateValue(missLeaf, scope, env, missState)).toBe(11);
    expect(stats().leafExecs).toBe(2);
    expect(stats().leafGatedSkips).toBe(2);

    // Write to the hit root (revision 3): the hit leaf's watermark advanced
    // to 2 when it verified the 'other' change at revision 2, so delta 1
    // with change 'hit' → root-hit → re-exec with the new value. The miss
    // leaf also advanced to 2 (its revision-2 skip verified the single
    // intervening change as no-hit), so delta 1 with change 'hit' →
    // root-miss → skip again, value reused.
    data.hit = 41;
    changeStore.publish({ paths: ['hit'], kind: 'update', revision: 3 });
    expect(compiler.evaluateValue(hitLeaf, scope, env, hitState)).toBe(42);
    expect(compiler.evaluateValue(missLeaf, scope, env, missState)).toBe(11);
    expect(stats().leafExecs).toBe(3);
    expect(stats().leafGatedSkips).toBe(3);
  });

  it('revision gap >= 2 is conservative (exec); wildcard changes never gate (red line 4)', () => {
    setFormulaLeafEvalCountersEnabled(true);
    __resetFormulaLeafEvalStats__();

    const changeStore = createChangeStore();
    const data: Record<string, unknown> = { a: 1 };
    changeStore.publish({ paths: ['a'], kind: 'update', revision: 1 });
    const scope = makeScope(data, { store: changeStore });

    const compiler = createExpressionCompiler();
    const leaf = compileDynamic(compiler, '${a + 1}');
    const state = compiler.createState(leaf);
    compiler.evaluateValue(leaf, scope, env, state);
    expect(stats().leafExecs).toBe(1);

    // Gap 2 (intermediate changes unobservable): conservative re-exec.
    data.a = 5;
    changeStore.publish({ paths: ['unrelated'], kind: 'update', revision: 3 });
    expect(compiler.evaluateValue(leaf, scope, env, state)).toBe(6);
    expect(stats().leafExecs).toBe(2);

    // Wildcard change forces exec even at delta 1.
    data.a = 7;
    changeStore.publish({ paths: ['*'], kind: 'replace', revision: 4 });
    expect(compiler.evaluateValue(leaf, scope, env, state)).toBe(8);
    expect(stats().leafExecs).toBe(3);
  });

  it('wildcard/broadAccess leaf dependencies never gate (red line 4 fallback untouched)', () => {
    setFormulaLeafEvalCountersEnabled(true);
    __resetFormulaLeafEvalStats__();

    const changeStore = createChangeStore();
    changeStore.publish({ paths: ['a'], kind: 'update', revision: 1 });
    const data: Record<string, unknown> = { a: 1 };
    const scope = makeScope(data, { store: changeStore });

    const compiler = createExpressionCompiler();
    // broadAccess shape: the compiled expression reads materialize() (e.g.
    // via a builtin over the whole record) — model it by re-evaluating a
    // template with the wildcard flag pinned on the state node's recorded
    // dependencies after the first pass.
    const leaf = compileDynamic(compiler, '${a}');
    const state = compiler.createState(leaf);
    compiler.evaluateValue(leaf, scope, env, state);
    // Pin a wildcard dependency set onto the leaf state (collector-produced
    // wildcard/broadAccess leaves must always re-exec).
    if (state.root.kind === 'leaf-state') {
      state.root.dependencies = { paths: ['*'], wildcard: true, broadAccess: true };
    }
    const execsAfterFirst = stats().leafExecs;

    compiler.evaluateValue(leaf, scope, env, state);
    expect(stats().leafExecs).toBe(execsAfterFirst + 1);
    expect(stats().leafGatedSkips).toBe(0);
  });

  it('F1 throw path: throwing leaves are never gated — deps finalize on throw and re-exec re-throws until published', () => {
    setFormulaLeafEvalCountersEnabled(true);
    __resetFormulaLeafEvalStats__();

    const changeStore = createChangeStore();
    changeStore.publish({ paths: ['boot'], kind: 'update', revision: 1 });
    const data: Record<string, unknown> = {};
    const scope = makeScope(data, { store: changeStore });

    const compiler = createExpressionCompiler();
    const leaf = compileDynamic(compiler, '${rawData.items + 1}');
    const state = compiler.createState(leaf);

    // First pass throws (rawData unpublished). F1: partial deps recorded.
    expect(() => compiler.evaluateValue(leaf, scope, env, state)).toThrow();
    expect(stats().leafExecs).toBe(1);
    expect(stats().leafThrows).toBe(1);
    if (state.root.kind === 'leaf-state') {
      expect(state.root.dependencies?.paths).toContain('rawData');
      expect(state.root.lastEvalThrew).toBe(true);
    }

    // Same-revision pass: still re-executes (re-throw), never gated.
    expect(() => compiler.evaluateValue(leaf, scope, env, state)).toThrow();
    expect(stats().leafExecs).toBe(2);
    expect(stats().leafThrows).toBe(2);

    // Publish rawData (revision 2): exec succeeds, threw flag cleared.
    data['rawData'] = { items: 9 };
    changeStore.publish({ paths: ['rawData'], kind: 'update', revision: 2 });
    expect(compiler.evaluateValue(leaf, scope, env, state)).toBe(10);
    expect(stats().leafThrows).toBe(2);
    if (state.root.kind === 'leaf-state') {
      expect(state.root.lastEvalThrew).toBe(false);
    }

    // Now the gate is armed: same-revision passes skip.
    compiler.evaluateValue(leaf, scope, env, state);
    expect(stats().leafExecs).toBe(3);
    expect(stats().leafGatedSkips).toBe(1);
  });

  it('empty dependency set never gates (P2B regression 2026-12-29): kernel-backed scopes record zero collector paths, so an empty set proves nothing', () => {
    setFormulaLeafEvalCountersEnabled(true);
    __resetFormulaLeafEvalStats__();

    const changeStore = createChangeStore();
    changeStore.publish({ paths: ['boot'], kind: 'update', revision: 1 });
    const data: Record<string, unknown> = { username: 'user_25' };
    const scope = makeScope(data, { store: changeStore });

    const compiler = createExpressionCompiler();
    const leaf = compileDynamic(compiler, '${username}');
    const state = compiler.createState(leaf);
    compiler.evaluateValue(leaf, scope, env, state);
    expect(stats().leafExecs).toBe(1);

    // Model the kernel-backed scope face: recordDependency routes to the
    // kernel tracker (record keys, not business paths) and the collector
    // finalizes EMPTY. Live e2e evidence (_tmp/e2e-fix-p2b, 2026-12-29):
    // gated skips with depPaths=[] on delta-1 merges whose change paths
    // contained the leaf's own field — the hit test over an empty set is a
    // guaranteed miss, freezing stale row-cell values
    // (performance-table-locality red). The gate must treat an empty set as
    // "unknown", never as "depends on nothing".
    if (state.root.kind === 'leaf-state') {
      state.root.dependencies = { paths: [], wildcard: false, broadAccess: false };
    }
    data.username = 'user_25_diag';
    changeStore.publish({ paths: ['id', 'username', 'score'], kind: 'merge', revision: 2 });
    expect(compiler.evaluateValue(leaf, scope, env, state)).toBe('user_25_diag');
    expect(stats().leafExecs).toBe(2);
    expect(stats().leafGatedSkips).toBe(0);

    // Same-revision pass after the exec re-recorded real deps ('username')
    // gates normally again — the conservative carve-out only covers leaves
    // whose CURRENT recorded set is empty.
    compiler.evaluateValue(leaf, scope, env, state);
    expect(stats().leafExecs).toBe(2);
    expect(stats().leafGatedSkips).toBe(1);
  });

  it('equivalence guard: gated sequence produces byte-identical values to the non-gated reference sequence', () => {
    setFormulaLeafEvalCountersEnabled(true);
    __resetFormulaLeafEvalStats__();

    const compiler = createExpressionCompiler();
    const sources = ['${x + y}', '${y * 2}', '${x > 1 ? "big" : "small"}'];
    const scripts: Array<[number, Record<string, unknown>, ScopeChange]> = [
      [0, { x: 1, y: 2 }, { paths: ['x', 'y'], kind: 'update', revision: 1 }],
      [1, { x: 1, y: 2 }, { paths: ['unrelated'], kind: 'update', revision: 2 }],
      [2, { x: 5, y: 2 }, { paths: ['x'], kind: 'update', revision: 3 }],
      [1, { x: 5, y: 4 }, { paths: ['y'], kind: 'update', revision: 4 }],
      [0, { x: 5, y: 4 }, { paths: ['nothing'], kind: 'update', revision: 5 }],
    ];

    // Reference run: scope without a store face → gate inert (pre-gate form).
    const refScope = makeScope({ x: 0, y: 0 });
    const refStates = sources.map((src) => compiler.createState(compileDynamic(compiler, src)));
    const refValues: unknown[] = [];
    for (const [idx, data] of scripts) {
      Object.assign(refScope.value as Record<string, unknown>, data);
      refValues.push(compiler.evaluateValue(compileDynamic(compiler, sources[idx]!), refScope, env, refStates[idx]!));
    }

    // Gated run: store-backed scope.
    const changeStore = createChangeStore();
    const gatedData: Record<string, unknown> = { x: 0, y: 0 };
    const gatedScope = makeScope(gatedData, { store: changeStore });
    const gatedStates = sources.map((src) => compiler.createState(compileDynamic(compiler, src)));
    const gatedValues: unknown[] = [];
    for (const [idx, data, change] of scripts) {
      Object.assign(gatedData, data);
      changeStore.publish(change);
      gatedValues.push(
        compiler.evaluateValue(compileDynamic(compiler, sources[idx]!), gatedScope, env, gatedStates[idx]!),
      );
    }

    expect(gatedValues).toEqual(refValues);
  });

  it('multi-source (composite-like) store: delta-1 root-miss does NOT skip (markdown preview seam regression)', () => {
    setFormulaLeafEvalCountersEnabled(true);
    __resetFormulaLeafEvalStats__();

    // Composite-like store: lastChangeTracksWrites absent. Two source
    // stores advance independently; between the leaf's watermark (0) and the
    // observed revision (1) BOTH an own-store write on the leaf's dependency
    // root (__mdPreview) and a parent write on an unrelated root (md)
    // occurred, but only the parent change is observable. The observed
    // change's root miss must NOT prove a no-hit window; the gate is fully
    // disabled on such stores.
    const changeStore = createChangeStore(false);
    changeStore.publish({ paths: ['md'], kind: 'update', revision: 0 });
    const data: Record<string, unknown> = { __mdPreview: 'start', md: 'start' };
    const scope = makeScope(data, { store: changeStore });

    const compiler = createExpressionCompiler();
    const leaf = compileDynamic(compiler, '${__mdPreview}');
    const state = compiler.createState(leaf);
    compiler.evaluateValue(leaf, scope, env, state);
    expect(stats().leafExecs).toBe(1);

    // Own write on the dep root (own revision 1) + parent write on 'md'
    // (parent revision 1); composite getLastChange surfaces the parent one.
    data['__mdPreview'] = '**bold**';
    data['md'] = '**bold**';
    changeStore.publish({ paths: ['md'], kind: 'update', revision: 1 });
    expect(compiler.evaluateValue(leaf, scope, env, state)).toBe('**bold**');
    // Gate fully disabled on such stores: every pass re-executes (pre-gate
    // behavior — the write with a non-advancing revision is observed).
    expect(stats().leafExecs).toBe(2);
    expect(stats().leafGatedSkips).toBe(0);

    // Same-revision pass also re-executes (no gate license on this store).
    compiler.evaluateValue(leaf, scope, env, state);
    expect(stats().leafExecs).toBe(3);
    expect(stats().leafGatedSkips).toBe(0);
  });
});

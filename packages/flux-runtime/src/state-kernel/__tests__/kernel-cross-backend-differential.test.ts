import { describe, expect, it } from 'vitest';
import type { NodeRuntimeState, RuntimeValueState, ScopeRef, TemplateNode } from '@nop-chaos/flux-core';
import { createRendererRegistry, shallowEqual } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createNodeRuntime } from '../../node-runtime.js';
import { createScopeRef } from '../../scope.js';
import { createKernelScopeStore } from '../kernel-scope-store.js';
import { createStateKernel } from '../kernel.js';
import type { StateKernel } from '../kernel-contract.js';
import { createStageAStateKernel } from './stage-a-kernel-replica.js';
// Registers the test-level 'stage-a' backend for createStateKernel options.
import './stage-a-kernel-replica.js';
import { createRendererRuntime } from '../../index.js';
import { bindComponent, installBindings, toRendererBindings } from '@nop-chaos/flux-react-bindings';
import { env, textRenderer } from '../../__tests__/test-fixtures.js';

/**
 * WI11 Phase 4 cross-backend differential (design §6.5 清单重载; plan
 * 2026-12-24-0900-1). Same operation sequences run on the stage-A replica
 * (Decision D1 carrier, derived from kernel.ts @ 06f3f751c) and the signal
 * backend; per-step outputs and trigger counts must match exactly.
 *
 * Replica validity proof: the S-01..S-15 dual-backend suite
 * (kernel-semantics.test.ts) is green with the replica-registered 'stage-a'
 * backend, and the resolveNodeProps sequences below are produced through the
 * same production scope/kernel plumbing for both sides.
 */

function signalKernel(): StateKernel {
  return createStateKernel();
}

function stageAKernel(): StateKernel {
  return createStageAStateKernel();
}

// ---------------------------------------------------------------------------
// resolveNodeProps differential: same writes → identical resolved meta/props
// sequences through the production scope + node-runtime plumbing.
// ---------------------------------------------------------------------------

const expressionCompiler = createExpressionCompiler(createFormulaCompiler());

function compileTextNode(): TemplateNode {
  const runtime = createRendererRuntime({
    registry: installBindings(
      createRendererRegistry(),
      toRendererBindings([bindComponent(textRenderer, () => null)]),
    ),
    env,
    expressionCompiler,
  });
  return runtime.schemaCompiler.compileNode(
    {
      type: 'text',
      props: { text: '${title} x${count}' },
      meta: { disabled: '${locked === true}' },
    } as never,
    { path: '$', renderer: runtime.registry.get('text')! },
  ) as unknown as TemplateNode;
}

function createRuntimeStateFromTemplateNode(node: TemplateNode): NodeRuntimeState {
  const metaEntries: Record<string, RuntimeValueState<unknown>> = {};
  const meta = node.metaProgram;
  for (const key of Object.keys(meta) as Array<keyof typeof meta>) {
    const value = meta[key];
    if (value && typeof value === 'object' && (value as { kind?: string }).kind === 'dynamic') {
      metaEntries[key] = (value as { createState(): RuntimeValueState<unknown> }).createState();
    }
  }
  return {
    meta: metaEntries,
    props: node.propsProgram.kind === 'dynamic' ? node.propsProgram.createState() : undefined,
  };
}

function createDifferentialScope(kernel: StateKernel, initialData: Record<string, unknown>): ScopeRef {
  const store = createKernelScopeStore(initialData, { kernel });
  return createScopeRef({ id: 'root', path: '$', store });
}

const nodeRuntime = createNodeRuntime({ expressionCompiler, getEnv: () => env });

function resolveNode(node: TemplateNode, scope: ScopeRef, state: NodeRuntimeState) {
  const meta = nodeRuntime.resolveNodeMeta(node, scope, state);
  const resolvedProps = nodeRuntime.resolveNodeProps(node, scope, state);
  return { meta, resolvedProps };
}

interface DiffFrame {
  text: unknown;
  disabled: unknown;
  triggerCount: number;
}

describe('WI11 cross-backend differential: resolveNodeProps sequence equivalence', () => {
  it('stage-A replica and signal backend produce identical resolved sequences for the same operation sequence', () => {
    const node = compileTextNode();
    const writes: Array<Record<string, unknown>> = [
      { title: 'a', count: 1, locked: false },
      { title: 'a', count: 2, locked: false },
      { title: 'a', count: 2, locked: true },
      { title: 'b', count: 5, locked: false },
    ];

    const runOn = (kernelFactory: () => StateKernel): DiffFrame[] => {
      const kernel = kernelFactory();
      const scope = createDifferentialScope(kernel, { title: 'init', count: 0, locked: false });
      const state = createRuntimeStateFromTemplateNode(node);
      const frames: DiffFrame[] = [];
      let triggers = 0;
      kernel.subscribeDeps(undefined, () => {
        triggers += 1;
      });
      const step = (patch: Record<string, unknown>): void => {
        kernel.batch(() => {
          for (const [key, value] of Object.entries(patch)) {
            kernel.update('snapshot', { [key]: value });
          }
          kernel.update('lastChange', { paths: Object.keys(patch), kind: 'update', revision: 0 });
        });
        const resolved = resolveNode(node, scope, state);
        frames.push({
          text: (resolved.resolvedProps as { value?: unknown }).value,
          disabled: (resolved.meta as unknown as Record<string, unknown>).disabled,
          triggerCount: triggers,
        });
      };
      for (const patch of writes) {
        step(patch);
      }
      return frames.map((frame) => ({
        text: frame.text,
        disabled: frame.disabled,
        triggerCount: frame.triggerCount,
      }));
    };

    const stageASequence = runOn(stageAKernel);
    const signalSequence = runOn(signalKernel);
    expect(signalSequence.length).toBe(stageASequence.length);
    expect(signalSequence).toEqual(stageASequence);
    expect(stageASequence.length).toBe(writes.length);
  });
});

// ---------------------------------------------------------------------------
// Six-semantics differential: identical notification sequences per §2.1
// semantics 1–6 on the same operation scripts (S-01..S-15 shape, trigger
// counts recorded per listener).
// ---------------------------------------------------------------------------

type OpScript = (kernel: StateKernel, log: string[]) => void;

const SIX_SEMANTICS_SCRIPTS: Array<{ name: string; script: OpScript }> = [
  {
    name: 'S-01/S-07/S-08 batch: glitch-free + nested collapse + registration-order BFS cascade',
    script: (kernel, log) => {
      kernel.subscribeDeps(['a'], () => {
        log.push('s1');
        kernel.set('b', 'set-by-s1');
      });
      kernel.subscribeDeps(['b'], () => {
        log.push(`s2:${String(kernel.get('a'))}`);
      });
      kernel.subscribeDeps([], () => {
        log.push('never-empty-deps');
      });
      kernel.batch(() => {
        kernel.set('a', 1);
        kernel.set('b', 'mid');
        kernel.batch(() => {
          kernel.set('a', 2);
        });
      });
      log.push(`final:${String(kernel.get('a'))}:${String(kernel.get('b'))}`);
    },
  },
  {
    name: 'S-03/S-04/S-14/S-15 equality pruning: Object.is + shallowEqual decisions',
    script: (kernel, log) => {
      kernel.watch(
        () => kernel.get('num') as number,
        () => log.push('is:notify'),
        Object.is,
      );
      kernel.watch(
        () => kernel.get('obj') as Record<string, unknown>,
        () => log.push('shallow:notify'),
        shallowEqual,
      );
      const computed = kernel.computed(
        () => ({ v: Number(kernel.get('num')) || 0 }),
        shallowEqual,
      );
      computed.subscribe(() => log.push('computed:notify'));
      ([2, 2, 3] as number[]).forEach((value) => kernel.set('num', value));
      ([{ v: 3 }, { v: 3 }, { v: 4 }] as Record<string, unknown>[]).forEach((value) =>
        kernel.set('obj', value),
      );
      log.push(`computed:${JSON.stringify(computed.get())}`);
    },
  },
  {
    name: 'S-05/S-06 dynamic dependencies: branch switch + full replacement',
    script: (kernel, log) => {
      let branch: 'a' | 'b' = 'a';
      kernel.watch(
        () => (branch === 'a' ? kernel.get('a') : kernel.get('b')),
        () => log.push('watch'),
      );
      kernel.set('b', 1);
      branch = 'b';
      kernel.set('a', 2);
      kernel.set('a', 3);
      kernel.set('b', 5);
      const computed = kernel.computed(
        () => String(kernel.get('p')) + String(kernel.get('q')),
      );
      computed.get();
      log.push(`deps:${[...computed.dependencies].sort().join(',')}`);
    },
  },
  {
    name: 'S-09/S-10 dispose: unsubscribe + dependency cut',
    script: (kernel, log) => {
      let runs = 0;
      const unsub = kernel.subscribeDeps(['a'], () => log.push('sub'));
      kernel.set('a', 1);
      unsub();
      kernel.set('a', 2);
      const stop = kernel.watch(
        () => {
          runs += 1;
          return kernel.get('a');
        },
        () => {},
      );
      kernel.set('a', 3);
      stop();
      kernel.set('a', 4);
      log.push(`watchRuns:${runs}`);
    },
  },
  {
    name: 'S-11 computed cycle fail-fast',
    script: (kernel, log) => {
      const computed: ReturnType<StateKernel['computed']> = kernel.computed(() =>
        Number(computed.get()) + 1,
      );
      try {
        computed.get();
        log.push('no-throw');
      } catch {
        log.push('threw');
      }
      kernel.set('a', 1);
      log.push(`recovered:${String(kernel.computed(() => Number(kernel.get('a'))).get())}`);
    },
  },
  {
    name: 'S-12/S-13 untracked + wildcard',
    script: (kernel, log) => {
      let external = 0;
      let calls = 0;
      kernel.watch(
        () => (Number(kernel.get('a')) || 0) + external,
        () => {
          calls += 1;
        },
      );
      external = 100;
      kernel.set('b', 'unrelated');
      kernel.set('a', 1);
      let wildcardCalls = 0;
      kernel.watch(
        () => {
          kernel.get('*');
          return 1;
        },
        () => {
          wildcardCalls += 1;
        },
      );
      kernel.set('anything', 1);
      log.push(`watch:${calls}:wildcard:${wildcardCalls}`);
    },
  },
];

describe('WI11 cross-backend differential: six-semantics notification equivalence', () => {
  for (const { name, script } of SIX_SEMANTICS_SCRIPTS) {
    it(`${name} — identical logs on stage-A replica and signal backend`, () => {
      const run = (): { log: string[]; records: Record<string, unknown> } => {
        const kernel = stageAKernel();
        const log: string[] = [];
        script(kernel, log);
        const records: Record<string, unknown> = {};
        for (const key of ['a', 'b', 'num', 'obj', 'p', 'q']) {
          if (kernel.has(key)) {
            records[key] = kernel.get(key);
          }
        }
        return { log, records };
      };

      const stageA = run();
      const signalKernelLog: string[] = [];
      const signalKernelInstance = signalKernel();
      script(signalKernelInstance, signalKernelLog);
      const signalRecords: Record<string, unknown> = {};
      for (const key of ['a', 'b', 'num', 'obj', 'p', 'q']) {
        if (signalKernelInstance.has(key)) {
          signalRecords[key] = signalKernelInstance.get(key);
        }
      }

      expect(signalKernelLog).toEqual(stageA.log);
      expect(signalRecords).toEqual(stageA.records);
    });
  }
});

// ---------------------------------------------------------------------------
// ERP red-line differential (§6 invariants 1/2/3): bare field names, $_picker/
// $_crud schema-visible paths, and the $slot readOwn contract behave
// identically on both backends.
// ---------------------------------------------------------------------------

describe('WI11 cross-backend differential: ERP red lines', () => {
  it('bare-name resolution, $_-path roundtrip, and kernel record semantics are backend-invariant', () => {
    const probe = (kernel: StateKernel): Record<string, unknown> => {
      const out: Record<string, unknown> = {};
      kernel.batch(() => {
        kernel.set('orderNo', 'ERP-001');
        kernel.set('$_picker.selection', { id: 7, label: 'sku' });
        kernel.set('$_crud.list.query', { page: 1 });
      });
      out.bareName = kernel.get('orderNo');
      out.picker = kernel.get('$_picker.selection');
      out.crudQuery = kernel.get('$_crud.list.query');
      kernel.update('$_crud.list.query', { pageSize: 20 });
      out.crudQueryAfterUpdate = kernel.get('$_crud.list.query');
      out.hasUnwritten = kernel.has('never.set');
      kernel.set('voidValue', undefined);
      out.hasVoidValue = kernel.has('voidValue');
      out.voidValue = kernel.get('voidValue');
      return out;
    };

    const stageAOut = probe(stageAKernel());
    const signalOut = probe(signalKernel());
    expect(signalOut).toEqual(stageAOut);
    expect(stageAOut.bareName).toBe('ERP-001');
    expect((stageAOut.picker as { id: number }).id).toBe(7);
    expect((stageAOut.crudQueryAfterUpdate as Record<string, unknown>).pageSize).toBe(20);
    expect(stageAOut.hasUnwritten).toBe(false);
  });

  it('scope-level snapshot plumbing (snapshot/lastChange keys) is backend-invariant', () => {
    const probe = (kernel: StateKernel): unknown[] => {
      const store = createKernelScopeStore({ name: 'n0', $slot: 'ignored' }, { kernel });
      const scope = createScopeRef({ id: 'root', path: '$', store });
      const seen: unknown[] = [];
      seen.push(scope.readOwn().name);
      scope.update('name', 'n1');
      seen.push(scope.get('name'));
      seen.push(Object.keys(store.getSnapshot()).sort().join(','));
      const change = store.getLastChange();
      seen.push(change?.kind);
      return seen;
    };
    const stageASeen = probe(stageAKernel());
    const signalSeen = probe(signalKernel());
    expect(signalSeen).toEqual(stageASeen);
  });
});

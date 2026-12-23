import { describe, expect, it } from 'vitest';
import type { NodeRuntimeState, RuntimeValueState, ScopeRef, TemplateNode } from '@nop-chaos/flux-core';
import {
  createRendererRegistry,
} from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createRendererRuntime } from '../../index.js';
import { createNodeRuntime } from '../../node-runtime.js';
import { createScopeRef } from '../../scope.js';
import { createLegacyZustandScopeStore } from '../../scope-store.js';
import { bindComponent, installBindings, toRendererBindings } from '@nop-chaos/flux-react-bindings';
import { createStateKernel } from '../kernel.js';
import { createKernelScopeStore } from '../kernel-scope-store.js';
import { env, textRenderer } from '../../__tests__/test-fixtures.js';

const expressionCompiler = createExpressionCompiler(createFormulaCompiler());
const nodeRuntime = createNodeRuntime({ expressionCompiler, getEnv: () => env });

const schema = {
  type: 'text',
  text: '${"t-" + label}',
  className: '${"c-" + label}',
  disabled: '${count > 5}',
};

function compileTextNode(nodeSchema: typeof schema): TemplateNode {
  const runtime = createRendererRuntime({
    registry: installBindings(
      createRendererRegistry(),
      toRendererBindings([bindComponent(textRenderer, () => null)]),
    ),
    env,
    expressionCompiler,
  });
  return runtime.schemaCompiler.compileNode(nodeSchema as never, {
    path: '$',
    renderer: runtime.registry.get('text')!,
  }) as unknown as TemplateNode;
}

function createRuntimeStateFromTemplateNode(
  node: TemplateNode,
): NodeRuntimeState {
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

interface DifferentialSide {
  kind: 'legacy' | 'kernel';
  kernel: ReturnType<typeof createStateKernel>;
  scope: ScopeRef;
  state: NodeRuntimeState;
  triggers(): number;
}

function makeSide(kind: DifferentialSide['kind'], node: TemplateNode): DifferentialSide {
  const kernel = createStateKernel();
  const initialData = { label: 'a', count: 1 };
  const store =
    kind === 'legacy'
      ? createLegacyZustandScopeStore(initialData)
      : createKernelScopeStore(initialData, { kernel });
  const scope = createScopeRef({ id: 'root', path: '$', store });
  let triggerCount = 0;
  scope.store?.subscribe(() => {
    triggerCount += 1;
  });
  return {
    kind,
    kernel,
    scope,
    state: createRuntimeStateFromTemplateNode(node),
    triggers: () => triggerCount,
  };
}

interface StepRecord {
  op: string;
  props: Record<string, unknown>;
  changed: boolean;
  reusedReference: boolean;
  triggers: number;
}

interface Op {
  name: string;
  run(side: DifferentialSide): void;
}

function resolve(side: DifferentialSide, node: TemplateNode): {
  props: Record<string, unknown>;
  changed: boolean;
  reusedReference: boolean;
} {
  const result = nodeRuntime.resolveNodeProps(node, side.scope, side.state);
  return {
    props: result.value as Record<string, unknown>,
    changed: result.changed,
    reusedReference: result.reusedReference,
  };
}

function runDifferential(ops: Op[], node: TemplateNode): {
  legacy: StepRecord[];
  kernel: StepRecord[];
} {
  const legacySide = makeSide('legacy', node);
  const kernelSide = makeSide('kernel', node);
  const legacy: StepRecord[] = [];
  const kernel: StepRecord[] = [];

  for (const op of ops) {
    op.run(legacySide);
    op.run(kernelSide);
    const legacyResult = resolve(legacySide, node);
    const kernelResult = resolve(kernelSide, node);
    legacy.push({ op: op.name, ...legacyResult, triggers: legacySide.triggers() });
    kernel.push({ op: op.name, ...kernelResult, triggers: kernelSide.triggers() });
  }

  return { legacy, kernel };
}

describe('kernel differential: legacy zustand store chain vs kernel implementation', () => {
  const node = compileTextNode(schema);

  it('produces identical resolveNodeProps series with non-increasing kernel trigger counts', () => {
    const ops: Op[] = [
      { name: 'init', run: () => {} },
      { name: 'update label', run: (s) => s.scope.update('label', 'b') },
      { name: 'update label same value', run: (s) => s.scope.update('label', 'b') },
      { name: 'update count', run: (s) => s.scope.update('count', 7) },
      { name: 'merge', run: (s) => s.scope.merge({ label: 'c', extra: 'x' }) },
      { name: 'merge noop', run: (s) => s.scope.merge({ label: 'c', extra: 'x' }) },
      { name: 'replace', run: (s) => s.scope.replace?.({ label: 'd', count: 9 }) },
      { name: 'update nested path', run: (s) => s.scope.update('nested.deep', true) },
      {
        name: 'batch writes',
        run: (s) => {
          const writes = [
            () => s.scope.update('label', 'e'),
            () => s.scope.update('count', 10),
            () => s.scope.update('label', 'e2'),
          ];
          if (s.kind === 'legacy') {
            writes.forEach((write) => write());
          } else {
            s.kernel.batch(() => writes.forEach((write) => write()));
          }
        },
      },
      {
        name: 'subscribe and dispose',
        run: (s) => {
          const unsubscribe = s.scope.store?.subscribe(() => {});
          s.scope.update('count', 11);
          unsubscribe?.();
          s.scope.update('label', 'f');
        },
      },
    ];

    const { legacy, kernel } = runDifferential(ops, node);

    expect(legacy.map((step) => step.op)).toEqual(kernel.map((step) => step.op));
    expect(legacy.map((step) => step.props)).toEqual(kernel.map((step) => step.props));
    expect(legacy.map((step) => step.changed)).toEqual(kernel.map((step) => step.changed));
    expect(
      legacy.map((step) => step.reusedReference),
    ).toEqual(kernel.map((step) => step.reusedReference));

    // Reference stability parity: whenever the previous props object is
    // reused (or replaced) on the legacy side, the kernel side must make the
    // identical reference decision at the same step.
    for (let i = 1; i < legacy.length; i += 1) {
      const legacyReused = legacy[i].props === legacy[i - 1].props;
      const kernelReused = kernel[i].props === kernel[i - 1].props;
      expect(kernelReused).toBe(legacyReused);
    }

    kernel.forEach((step, index) => {
      expect(step.triggers).toBeLessThanOrEqual(legacy[index].triggers);
    });
    const legacyBatch = legacy.find((step) => step.op === 'batch writes')!;
    const kernelBatch = kernel.find((step) => step.op === 'batch writes')!;
    expect(kernelBatch.triggers).toBeLessThan(legacyBatch.triggers);
  });
});

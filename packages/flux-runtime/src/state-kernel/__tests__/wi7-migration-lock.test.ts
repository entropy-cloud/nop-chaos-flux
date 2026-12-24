import { describe, expect, it } from 'vitest';
import type { NodeRuntimeState, RuntimeValueState, ScopeRef, TemplateNode } from '@nop-chaos/flux-core';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createRendererRuntime } from '../../index.js';
import { createNodeRuntime } from '../../node-runtime.js';
import { createScopeRef } from '../../scope.js';
import { createKernelScopeStore } from '../kernel-scope-store.js';
import { bindComponent, installBindings, toRendererBindings } from '@nop-chaos/flux-react-bindings';
import { env, textRenderer } from '../../__tests__/test-fixtures.js';

const expressionCompiler = createExpressionCompiler(createFormulaCompiler());
const nodeRuntime = createNodeRuntime({ expressionCompiler, getEnv: () => env });

function compileTextNode(nodeSchema: Record<string, unknown>): TemplateNode {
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

function createRuntimeState(node: TemplateNode): NodeRuntimeState {
  const metaEntries: Record<string, RuntimeValueState<unknown>> = {};
  for (const [key, value] of Object.entries(node.metaProgram)) {
    if (value && typeof value === 'object' && (value as { kind?: string }).kind === 'dynamic') {
      metaEntries[key] = (value as { createState(): RuntimeValueState<unknown> }).createState();
    }
  }
  return {
    meta: metaEntries,
    props: node.propsProgram.kind === 'dynamic' ? node.propsProgram.createState() : undefined,
  };
}

/**
 * WI7 failing-first lock test (plan 2026-12-24-0300-1 Phase 1 Add): after the
 * WI7 migration `resolveNodeProps` must no longer write the
 * `_lastPropsResult` bookkeeping slot — the shallowEqual reuse decision is
 * carried by the computed equals on the ScopeView `computed` channel plus the
 * surviving reuse logic. RED before the migration, GREEN after Phase 2.
 */
describe('WI7 migration lock: _lastPropsResult bookkeeping removal', () => {
  it('resolveNodeProps never writes state._lastPropsResult', () => {
    const node = compileTextNode({ type: 'text', text: '${"t-" + label}' });
    const store = createKernelScopeStore({ label: 'a' });
    const scope = createScopeRef({ id: 'root', path: '$', store }) as ScopeRef;
    const state = createRuntimeState(node);

    const initial = nodeRuntime.resolveNodeProps(node, scope, state);
    expect(initial.value).toMatchObject({ text: 't-a' });

    scope.update('label', 'b');
    const afterWrite = nodeRuntime.resolveNodeProps(node, scope, state);
    expect(afterWrite.value).toMatchObject({ text: 't-b' });

    // Re-resolve (reuse decision path) and unrelated write.
    const settle = nodeRuntime.resolveNodeProps(node, scope, state);
    expect(settle.value).toBe(afterWrite.value);
    scope.update('other', 1);
    nodeRuntime.resolveNodeProps(node, scope, state);

    expect((state as { _lastPropsResult?: unknown })._lastPropsResult).toBeUndefined();
  });
});

import { describe, expect, it, vi } from 'vitest';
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

function createKernelScope(initialData: Record<string, unknown>): ScopeRef {
  const store = createKernelScopeStore(initialData);
  return createScopeRef({ id: 'root', path: '$', store });
}

/** Mirrors the production `getNodeResolution` order: meta first, then props. */
function resolveNode(node: TemplateNode, scope: ScopeRef, state: NodeRuntimeState) {
  const meta = nodeRuntime.resolveNodeMeta(node, scope, state);
  const resolvedProps = nodeRuntime.resolveNodeProps(node, scope, state);
  return { meta, resolvedProps };
}

/**
 * WI7 Phase 1 characterization (plan 2026-12-24-0300-1): lock the CURRENT
 * `resolveNodeProps`/`resolveNodeMeta` behavior — value equality,
 * `changed`/`reusedReference` decisions, `value` reference reuse (the
 * `_lastPropsResult` shallowEqual reuse) and meta reference stability — on a
 * scripted write sequence against a kernel-backed scope. This test must stay
 * green across the WI7 migration: after `_lastPropsResult` deletion the same
 * decisions must be produced by the surviving reuse logic.
 */
describe('WI7 characterization: resolveNodeProps / resolveNodeMeta behavior lock', () => {
  it('static nodes: reusedReference stays true but each call returns a fresh value object', () => {
    const node = compileTextNode({ type: 'text', text: 'hello' });
    const scope = createKernelScope({ label: 'a' });
    const state = createRuntimeStateFromTemplateNode(node);

    const first = nodeRuntime.resolveNodeProps(node, scope, state);
    const second = nodeRuntime.resolveNodeProps(node, scope, state);

    expect(first.changed).toBe(false);
    expect(first.reusedReference).toBe(true);
    expect(first.value).toEqual(second.value);
    // Current behavior: the static branch never seeds _lastPropsResult, so the
    // projected value object is rebuilt (fresh identity) on every call.
    expect(second).not.toBe(first);
    expect(second.value).not.toBe(first.value);
    expect(state._staticPropsResult).toBeDefined();
    expect(state._staticPropsResult?.reusedReference).toBe(true);
  });

  it('dynamic nodes: bare-field writes re-resolve, re-resolves without writes reuse the value reference', () => {
    const node = compileTextNode({
      type: 'text',
      text: '${"t-" + label}',
      className: '${"c-" + label}',
    });
    const scope = createKernelScope({ label: 'a', count: 1 });
    const state = createRuntimeStateFromTemplateNode(node);

    const initial = resolveNode(node, scope, state);
    expect(initial.resolvedProps.value).toMatchObject({ text: 't-a', className: 'c-a' });
    expect(initial.meta).toMatchObject({ className: 'c-a', disabled: false, when: true });

    // Re-resolve with no write: leaf caches hit → shallowEqual reuse.
    const repeat = resolveNode(node, scope, state);
    expect(repeat.resolvedProps.reusedReference).toBe(true);
    expect(repeat.resolvedProps.changed).toBe(false);
    expect(repeat.resolvedProps.value).toBe(initial.resolvedProps.value);
    expect(repeat.meta).toBe(initial.meta);
    expect(repeat.meta.changed).toBe(false);

    // Hit write (bare field): new value object, reusedReference false.
    scope.update('label', 'b');
    const afterWrite = resolveNode(node, scope, state);
    expect(afterWrite.resolvedProps.value).toMatchObject({ text: 't-b', className: 'c-b' });
    expect(afterWrite.resolvedProps.value).not.toBe(initial.resolvedProps.value);
    expect(afterWrite.resolvedProps.reusedReference).toBe(false);
    expect(afterWrite.meta).not.toBe(initial.meta);
    expect(afterWrite.meta).toMatchObject({ className: 'c-b' });

    // Re-resolve after the hit write: value is now the stable reference.
    const settle = resolveNode(node, scope, state);
    expect(settle.resolvedProps.value).toBe(afterWrite.resolvedProps.value);
    expect(settle.resolvedProps.reusedReference).toBe(true);
    expect(settle.meta).toBe(afterWrite.meta);

    // Unrelated write (count is not a dependency): props value reference is
    // stable; the meta object flip-flops — the reuse branch mutates
    // `state.resolvedMeta.changed = false`, so the next comparison against a
    // freshly built `changed: true` candidate fails and a new meta object is
    // stored (content identical). Characterization: meta identity flips every
    // other re-resolution; CONTENT stays stable.
    scope.update('count', 2);
    const afterUnrelated = resolveNode(node, scope, state);
    expect(afterUnrelated.resolvedProps.value).toBe(afterWrite.resolvedProps.value);
    expect(afterUnrelated.resolvedProps.reusedReference).toBe(true);
    expect(afterUnrelated.resolvedProps.changed).toBe(false);
    expect(afterUnrelated.meta).not.toBe(afterWrite.meta);
    const { changed: _afterChanged, ...afterUnrelatedMetaContent } = afterUnrelated.meta;
    const { changed: _beforeChanged, ...afterWriteMetaContent } = afterWrite.meta;
    expect(afterUnrelatedMetaContent).toEqual(afterWriteMetaContent);

    // State bookkeeping: resolvedProps/dependencies written back.
    expect(state.resolvedProps).toBe(afterUnrelated.resolvedProps.value);
    expect(state.propsDependencies?.paths).toContain('label');
    expect(state.metaDependencies?.paths).toContain('label');
  });

  it('object-field writes: shallow-equal replacement reuses the reference, real changes do not', () => {
    const node = compileTextNode({ type: 'text', text: '${item}' });
    const scope = createKernelScope({ item: { a: 1, b: 2 } });
    const state = createRuntimeStateFromTemplateNode(node);

    const initial = resolveNode(node, scope, state);
    expect(initial.resolvedProps.value).toMatchObject({ text: { a: 1, b: 2 } });

    // Same content, new object identity: the shallowEqual reuse gate is
    // TOP-LEVEL ONLY — the nested `text` value is compared by `Object.is`, so
    // a nested shallow-equal swap still produces a new reference (no reuse).
    scope.update('item', { a: 1, b: 2 });
    const shallowEqualSwap = resolveNode(node, scope, state);
    expect(shallowEqualSwap.resolvedProps.reusedReference).toBe(false);
    expect(shallowEqualSwap.resolvedProps.value).not.toBe(initial.resolvedProps.value);
    expect(shallowEqualSwap.resolvedProps.value).toMatchObject({ text: { a: 1, b: 2 } });
    expect(shallowEqualSwap.resolvedProps.value).toEqual(initial.resolvedProps.value);

    // Real content change → new reference.
    scope.update('item', { a: 1, b: 3 });
    const changedSwap = resolveNode(node, scope, state);
    expect(changedSwap.resolvedProps.reusedReference).toBe(false);
    expect(changedSwap.resolvedProps.value).not.toBe(initial.resolvedProps.value);
    expect(changedSwap.resolvedProps.value).toMatchObject({ text: { a: 1, b: 3 } });
  });

  it('unpopulated-scope fallback: reference-stable pending result until the variable is published', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const node = compileTextNode({ type: 'text', text: '${user.name}' });
    const scope = createKernelScope({});
    const state = createRuntimeStateFromTemplateNode(node);

    const pending = resolveNode(node, scope, state);
    expect(pending.resolvedProps.value).toEqual({});
    expect(pending.resolvedProps.reusedReference).toBe(true);
    expect(pending.resolvedProps.changed).toBe(false);
    // Dependencies were recorded even though evaluation threw (F1 semantics).
    expect(state.propsDependencies?.paths).toContain('user');

    const pendingAgain = resolveNode(node, scope, state);
    expect(pendingAgain.resolvedProps).toBe(pending.resolvedProps);
    expect(pendingAgain.resolvedProps.value).toBe(pending.resolvedProps.value);

    scope.update('user', { name: 'n' });
    const published = resolveNode(node, scope, state);
    expect(published.resolvedProps.value).toMatchObject({ text: 'n' });
    expect(published.resolvedProps.value).not.toBe(pending.resolvedProps.value);
    expect(warnSpy.mock.calls.some((call) => String(call[0]).includes('node-runtime'))).toBe(true);
    warnSpy.mockRestore();
  });

  it('meta resolution: boolean-like normalization and shallowEqual reuse', () => {
    const node = compileTextNode({
      type: 'text',
      text: 'x',
      disabled: '${count > 5}',
      visible: '${count > 0}',
    });
    const scope = createKernelScope({ count: 1 });
    const state = createRuntimeStateFromTemplateNode(node);

    const meta = nodeRuntime.resolveNodeMeta(node, scope, state);
    expect(meta).toMatchObject({ disabled: false, visible: true, hidden: false, when: true });

    const repeat = nodeRuntime.resolveNodeMeta(node, scope, state);
    expect(repeat).toBe(meta);
    expect(meta.changed).toBe(false);

    scope.update('count', 7);
    const after = nodeRuntime.resolveNodeMeta(node, scope, state);
    expect(after).toMatchObject({ disabled: true, visible: true });
    expect(after).not.toBe(meta);
  });
});

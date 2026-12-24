import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import type { RendererComponentProps, ScopeRef, TemplateNode } from '@nop-chaos/flux-core';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createRendererRuntime } from '@nop-chaos/flux-runtime';
import { installBindings, toRendererBindings } from '@nop-chaos/flux-react-bindings';
import { NodeRendererResolved } from '../node-renderer-resolved.js';
import { PageAmbientContext, RuntimeContext, ScopeContext } from '../contexts.js';
import { createTemplateNodeRuntimeState } from '../node-instance.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function createHarness(initialData: Record<string, unknown>, nodeSchema: Record<string, unknown>) {
  let renderCount = 0;
  const propsIdentities: unknown[] = [];
  const metaIdentities: unknown[] = [];
  const countingText = {
    type: 'text',
    component: function CountingText(props: RendererComponentProps) {
      React.useEffect(() => {
        renderCount += 1;
        propsIdentities.push(props.props);
        metaIdentities.push(props.meta);
      });
      return <span data-testid="counting-text">{String(props.props.text ?? '')}</span>;
    },
  };
  const expressionCompiler = createExpressionCompiler(createFormulaCompiler());
  const runtime = createRendererRuntime({
    registry: installBindings(createRendererRegistry(), toRendererBindings([countingText as never])),
    env: {
      fetcher: async () => ({ status: 0, data: {} }),
    } as never,
    expressionCompiler,
  });
  const page = runtime.createPageRuntime(initialData);
  // Kernel-backed scope: isolated child scopes get a real kernel ScopeStore
  // (`createScopeStore` → `createKernelScopeStore`), unlike the form/page
  // adapter scopes whose store is the form-signal wrapper (no kernel yet —
  // those are the WI7 fallback surface).
  const scope = runtime.createChildScope(page.scope, initialData, {
    isolate: true,
    scopeKey: 'render-parity-harness',
  }) as ScopeRef;
  const node = runtime.schemaCompiler.compileNode(nodeSchema as never, {
    path: '$',
    renderer: runtime.registry.get('text')!,
  }) as unknown as TemplateNode;
  const nodeState = createTemplateNodeRuntimeState(node, '');
  const surfaceRuntime = runtime.createSurfaceRuntime();
  const renderNode = () =>
    render(
      <RuntimeContext.Provider value={runtime}>
      <PageAmbientContext.Provider value={{ runtime, page, surfaceRuntime }}>
        <ScopeContext.Provider value={scope}>
          <NodeRendererResolved
            node={node}
            renderFragment={() => null as never}
            scope={scope}
            mountedCid={1}
          />
        </ScopeContext.Provider>
      </PageAmbientContext.Provider>
      </RuntimeContext.Provider>,
    );
  return {
    runtime,
    page,
    scope,
    node,
    nodeState,
    renderNode,
    // Recheck-path evidence (kernelFlushStats.recheckCalls) lives in the
    // flux-runtime companion test (cross-package src imports are barred by
    // check:workspace-manifest-deps); this harness locks the React-observable
    // surface: render counts + reference stability.
    stats: {
      renders: () => renderCount,
      propsIdentities,
      metaIdentities,
      write(run: () => void): void {
        act(() => {
          run();
        });
      },
    },
  };
}

/**
 * WI7 Phase 1 render-count / reference-stability parity harness (plan
 * 2026-12-24-0300-1). Mounts the real NodeRendererResolved on a kernel-backed
 * page scope and locks the CURRENT re-render behavior per scripted write
 * sequence. Migration before/after anchors (baseline numbers measured
 * pre-migration, see plan):
 *
 * - hit write (label):        renders +1
 * - unrelated write (other):  renders +0 (props/meta references untouched;
 *                             kernel recheck evidence: flux-runtime companion
 *                             test node-resolution-recheck-parity.test.ts)
 * - no-op merge (same value): renders +0
 * - meta-hit no-change write: renders +1 baseline (meta flip-flop); migration
 *   prunes to +0 (≤ baseline invariant)
 */
describe('WI7 render-count parity harness: NodeRendererResolved on kernel scope', () => {
  it('locks render counts and reference stability across scripted writes', async () => {
    const harness = createHarness(
      { label: 'a', count: 1, other: 0 },
      {
        type: 'text',
        text: '${"v:" + label}',
        className: '${"c-" + label}',
        disabled: '${count > 5}',
      },
    );
    harness.renderNode();

    expect(screen.getByTestId('counting-text').textContent).toBe('v:a');
    expect(harness.stats.renders()).toBe(1);
    await waitFor(() => expect(harness.stats.renders()).toBeGreaterThanOrEqual(1));
    const afterMount = harness.stats.renders();

    // 1. Hit write (bare field used by props + meta): exactly one extra render.
    harness.stats.write(() => harness.scope.update('label', 'b'));
    await waitFor(() => expect(screen.getByTestId('counting-text').textContent).toBe('v:b'));
    expect(harness.stats.renders()).toBe(afterMount + 1);
    const afterHit = harness.stats.renders();
    const propsAfterHit = harness.stats.propsIdentities.at(-1);
    const metaAfterHit = harness.stats.metaIdentities.at(-1);

    // 2. Unrelated write (not a dependency): NO re-render, references stable.
    harness.stats.write(() => harness.scope.update('other', 1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(harness.stats.renders()).toBe(afterHit);
    expect(harness.stats.propsIdentities.at(-1)).toBe(propsAfterHit);
    expect(harness.stats.metaIdentities.at(-1)).toBe(metaAfterHit);

    // 3. No-op merge (same values): no re-render.
    harness.stats.write(() => harness.scope.merge({ label: 'b' }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(harness.stats.renders()).toBe(afterHit);

    // 4. Meta-hit write with unchanged meta content: baseline re-rendered once
    //    (meta reference flip-flop, characterization); the migration's explicit
    //    equals prunes it — renders ≤ baseline is the plan invariant.
    harness.stats.write(() => harness.scope.update('count', 2));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(harness.stats.renders()).toBeLessThanOrEqual(afterHit + 1);
    expect(screen.getByTestId('counting-text').textContent).toBe('v:b');
  });
});

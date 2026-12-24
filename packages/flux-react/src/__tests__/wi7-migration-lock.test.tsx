import { readFileSync } from 'node:fs';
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
import { useScopeSelector } from '../hooks.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// Vitest runs with the package directory as cwd.
const nodeRendererSourcePath = 'src/node-renderer-resolved.tsx';

function createHarness(initialData: Record<string, unknown>) {
  const expressionCompiler = createExpressionCompiler(createFormulaCompiler());
  const countingText = {
    type: 'text',
    component: function CountingText(props: RendererComponentProps) {
      return <span data-testid="lock-text">{String(props.props.text ?? '')}</span>;
    },
  };
  const runtime = createRendererRuntime({
    registry: installBindings(createRendererRegistry(), toRendererBindings([countingText as never])),
    env: { fetcher: async () => ({ status: 0, data: {} }) } as never,
    expressionCompiler,
  });
  const page = runtime.createPageRuntime(initialData);
  const scope = runtime.createChildScope(page.scope, initialData, {
    isolate: true,
    scopeKey: 'wi7-lock-harness',
  }) as ScopeRef;
  const surfaceRuntime = runtime.createSurfaceRuntime();
  return { runtime, page, scope, surfaceRuntime };
}

function compileNode(
  harness: ReturnType<typeof createHarness>,
  nodeSchema: Record<string, unknown>,
): TemplateNode {
  return harness.runtime.schemaCompiler.compileNode(nodeSchema as never, {
    path: '$',
    renderer: harness.runtime.registry.get('text')!,
  }) as unknown as TemplateNode;
}

/**
 * WI7 failing-first lock tests (plan 2026-12-24-0300-1 Phase 1 Add):
 * (i) `node-renderer-resolved.tsx` must not contain `scopeChangeHitsDependencies`
 *     after the migration (source-text assertion);
 * (iii) NodeRendererResolved subscribes through the ScopeView `computed`
 *     channel and `useScopeSelector` subscribes through the ScopeView `watch`
 *     channel. RED before Phases 2/3, GREEN after.
 */
describe('WI7 migration lock: source + subscription channels', () => {
  it('(i) node-renderer-resolved.tsx drops the hand-written scopeChangeHitsDependencies filter', () => {
    const source = readFileSync(nodeRendererSourcePath, 'utf-8');
    expect(source).not.toContain('scopeChangeHitsDependencies');
  });

  it('(iii-a) NodeRendererResolved attaches its resolution through scope.computed', async () => {
    const harness = createHarness({ label: 'a' });
    const node = compileNode(harness, { type: 'text', text: '${"v:" + label}' });
    const scopeHolder = harness.scope as ScopeRef & {
      computed?: unknown;
    };
    const computedSpy = vi.spyOn(scopeHolder as never, 'computed');
    render(
      <RuntimeContext.Provider value={harness.runtime}>
        <PageAmbientContext.Provider
          value={{ runtime: harness.runtime, page: harness.page, surfaceRuntime: harness.surfaceRuntime }}
        >
          <ScopeContext.Provider value={harness.scope}>
            <NodeRendererResolved
              node={node}
              renderFragment={() => null as never}
              scope={harness.scope}
              mountedCid={1}
            />
          </ScopeContext.Provider>
        </PageAmbientContext.Provider>
      </RuntimeContext.Provider>,
    );
    await waitFor(() => expect(screen.getByTestId('lock-text').textContent).toBe('v:a'));
    expect(computedSpy).toHaveBeenCalled();
  });

  it('(iii-b) useScopeSelector subscribes through scope.watch', async () => {
    const harness = createHarness({ label: 'a' });
    const scopeHolder = harness.scope as ScopeRef & { watch?: unknown };
    const watchSpy = vi.spyOn(scopeHolder as never, 'watch');
    const stats = { updates: 0 };
    function Probe() {
      const label = useScopeSelector((s: { label?: string }) => s.label ?? '');
      React.useEffect(() => {
        stats.updates += 1;
      });
      return <span data-testid="lock-selector">{label}</span>;
    }
    render(
      <ScopeContext.Provider value={harness.scope}>
        <Probe />
      </ScopeContext.Provider>,
    );
    expect(screen.getByTestId('lock-selector').textContent).toBe('a');
    act(() => {
      harness.scope.update('label', 'b');
    });
    await waitFor(() => expect(screen.getByTestId('lock-selector').textContent).toBe('b'));
    expect(watchSpy).toHaveBeenCalled();
    expect(stats.updates).toBeGreaterThanOrEqual(2);
    expect(createTemplateNodeRuntimeState).toBeDefined();
  });
});

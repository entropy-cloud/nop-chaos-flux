import { firstCompiledRoot } from '@nop-chaos/flux-core';
import React, { Suspense } from 'react';
import { installBindings, toRendererBindings } from '@nop-chaos/flux-react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { createActionScope } from '@nop-chaos/flux-runtime';
import * as fluxCore from '@nop-chaos/flux-core';
import { NodeMetaContext, RuntimeContext, ScopeContext } from '../contexts.js';
import { PageAmbientProvider } from '../page-ambient-provider.js';
import { createSchemaRenderer } from '../schema-renderer.js';
import { RenderNodes } from '../helpers.js';
import { NodeRenderer } from '../node-renderer.js';
import {
  createExpressionCompiler,
  createFormulaCompiler,
  createRendererRegistry,
  createRendererRuntime,
  env,
  formRenderer,
  scopedHostRenderer,
  sharedFormulaCompiler,
  textRenderer,
} from '../test-support-probes.js';

function renderFragmentStub(): null {
  return null;
}

describe('createSchemaRenderer compilation and boundary flags', () => {
  it('compiles runtime boundary flags for form, scope, provider, and class alias changes', () => {
    const runtime = createRendererRuntime({
      registry: installBindings(
        createRendererRegistry(),
        toRendererBindings([formRenderer, scopedHostRenderer, textRenderer]),
      ),
      env,
      expressionCompiler: createExpressionCompiler(sharedFormulaCompiler),
    });
    const compiled = runtime.compile({
      type: 'form',
      classAliases: { local: 'stack-2' },
      'xui:imports': [{ from: 'demo-lib', as: 'demo' }],
      body: [{ type: 'scoped-host', body: [{ type: 'text', text: 'child' }] }],
    } as any);
    const root = firstCompiledRoot(compiled)!;
    expect(root.scopePlan.kind).toBe('form');
    const scopedHost = Array.isArray(root.regions.body.node)
      ? root.regions.body.node[0]
      : root.regions.body.node;
    expect(scopedHost!.component.actionScopePolicy).toBe('new');
    expect(root.providerPlan?.actionScope).toBe(false);
  });

  it('renders compiled schema in React', () => {
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([textRenderer]));
    render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={{ type: 'text', text: 'Hello renderer' }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );
    expect(screen.getByText('Hello renderer')).toBeTruthy();
  });

  it('keeps the no-import path off the import boundary setup fast path', () => {
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([textRenderer])),
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({});
    const compiled = runtime.compile({ type: 'text', text: 'No imports' });
    const root = firstCompiledRoot(compiled)!;
    const installPreparedSpy = vi.spyOn(runtime.importStack, 'installPrepared');
    const currentBindingsSpy = vi.spyOn(runtime.importStack, 'currentBindings');
    const createChildScopeSpy = vi.spyOn(runtime, 'createChildScope');

    render(
      <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <NodeRenderer node={root} renderFragment={renderFragmentStub} scope={page.scope} />
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );

    expect(screen.getByText('No imports')).toBeTruthy();
    expect(installPreparedSpy).not.toHaveBeenCalled();
    expect(currentBindingsSpy).not.toHaveBeenCalled();
    expect(createChildScopeSpy).not.toHaveBeenCalled();
  });

  it('does not install prepared imports when render aborts before commit', () => {
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([textRenderer])),
      env: {
        ...env,
        importLoader: {
          load: vi.fn(async () => ({
            createNamespace: () => ({
              kind: 'import' as const,
              invoke: async () => ({ ok: true }),
            }),
            createExpressionHelpers: () => ({
              formatName(first: string, last: string) {
                return `${first} ${last}`;
              },
            }),
          })),
        },
      },
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({});
    const compiled = runtime.compile({
      type: 'text',
      'xui:imports': [{ from: 'demo-lib', as: 'demo' }],
      text: 'Imported ${$demo.formatName(user.firstName, user.lastName)}',
    } as any);
    const root = firstCompiledRoot(compiled)!;
    const installPreparedSpy = vi.spyOn(runtime.importStack, 'installPrepared');
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    function CrashOnRender(): React.ReactNode {
      throw new Error('abort render');
    }

    try {
      expect(() =>
        render(
          <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
            <ScopeContext.Provider value={page.scope}>
              <>
                <NodeRenderer node={root} renderFragment={renderFragmentStub} scope={page.scope} />
                <CrashOnRender />
              </>
            </ScopeContext.Provider>
          </PageAmbientProvider></RuntimeContext.Provider>,
        ),
      ).toThrow('abort render');

      expect(installPreparedSpy).not.toHaveBeenCalled();
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('rejects __xui_actions__ imports without pre-registering a shared-scope placeholder', () => {
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([textRenderer])),
      env: {
        ...env,
        importLoader: {
          load: vi.fn(async () => ({
            createNamespace: () => ({
              kind: 'import' as const,
              invoke: async () => ({ ok: true }),
            }),
          })),
        },
      },
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({});
    const actionScope = createActionScope({ id: 'root-import-scope' });
    const compiled = runtime.compile({
      type: 'text',
      text: 'Imports',
      'xui:imports': [{ from: 'demo-lib', as: 'demo' }],
    } as any);
    const root = firstCompiledRoot(compiled)!;
    render(
      <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <NodeRenderer
            node={root}
            renderFragment={renderFragmentStub}
            scope={page.scope}
            actionScope={actionScope}
          />
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );

    expect(screen.getByText('Imports')).toBeTruthy();
    expect(actionScope.listNamespaces()).not.toContain('__xui_actions__');
  });

  it('keeps ancestor named actions visible across import-owned subtrees', async () => {
    const dispatchSpy = vi.fn(async () => ({ ok: true as const }));
    const importLoader = {
      load: vi.fn(async () => ({
        createNamespace: () => ({
          kind: 'import' as const,
          invoke: async () => ({ ok: true }),
        }),
      })),
    };
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([textRenderer])),
      env: { ...env, importLoader },
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({});
    const rootActionScope = createActionScope({ id: 'root-action-scope' });
    const parentProvider = fluxCore.createNamedActionProvider(
      {
        inheritedAction: {
          nodes: [
            {
              action: 'showToast',
              payload: {},
              targeting: {},
              control: {},
              source: { action: 'showToast' },
            },
          ],
          isFullyStatic: false,
        },
      },
      rootActionScope.parent,
      dispatchSpy,
    );
    rootActionScope.registerNamespace('__xui_actions__', parentProvider);
    const compiled = runtime.compile({
      type: 'text',
      text: 'Imports',
      'xui:imports': [{ from: 'demo-lib', as: 'demo' }],
    } as any);
    const root = firstCompiledRoot(compiled)!;

    render(
      <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <NodeRenderer
            node={root}
            renderFragment={renderFragmentStub}
            scope={page.scope}
            actionScope={rootActionScope}
          />
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Imports')).toBeTruthy();
    });

    const resolved = rootActionScope.resolve('__xui_actions__:inheritedAction');
    expect(resolved).toBeTruthy();

    await resolved!.provider.invoke('inheritedAction', undefined, {
      runtime,
      scope: page.scope,
      actionScope: rootActionScope,
    });

    expect(dispatchSpy).toHaveBeenCalledTimes(1);
  });

  it('keeps the no-class-alias path off alias merge and resolution work', () => {
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([textRenderer])),
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({});
    const compiled = runtime.compile({ type: 'text', text: 'No aliases' });
    const root = firstCompiledRoot(compiled)!;
    const mergeClassAliasesSpy = vi.spyOn(fluxCore, 'mergeClassAliases');
    const resolveClassAliasesSpy = vi.spyOn(fluxCore, 'resolveClassAliases');

    render(
      <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <NodeRenderer node={root} renderFragment={renderFragmentStub} scope={page.scope} />
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );

    expect(screen.getByText('No aliases')).toBeTruthy();
    expect(mergeClassAliasesSpy).not.toHaveBeenCalled();
    expect(resolveClassAliasesSpy).not.toHaveBeenCalled();
  });

  it('releases root-level imported namespaces when the schema changes', async () => {
    const dispose = vi.fn();
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([textRenderer]));
    const actionScope = createActionScope({ id: 'root-import-scope' });
    const importLoader = {
      load: vi.fn(async () => ({
        createNamespace: () => ({
          kind: 'import' as const,
          dispose,
          invoke: async () => ({ ok: true }),
        }),
      })),
    };

    const { rerender } = render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={
          { type: 'text', text: 'A', 'xui:imports': [{ from: 'demo-lib', as: 'demo' }] } as any
        }
        env={{ ...env, importLoader }}
        formulaCompiler={createFormulaCompiler()}
        actionScope={actionScope}
      />,
    );

    await waitFor(() => {
      expect(importLoader.load).toHaveBeenCalledTimes(1);
    });

    rerender(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={{ type: 'text', text: 'B' } as any}
        env={{ ...env, importLoader }}
        formulaCompiler={createFormulaCompiler()}
        actionScope={actionScope}
      />,
    );

    await waitFor(() => {
      expect(dispose).toHaveBeenCalledTimes(1);
    });
  });

  it('compiles the root schema before passing it to RenderNodes', async () => {
    const capturedInputs: unknown[] = [];

    vi.resetModules();
    const actualHelpers = await vi.importActual<typeof import('../helpers.js')>('../helpers');
    vi.doMock('../helpers', () => ({
      ...actualHelpers,
      RenderNodes(props: Parameters<typeof actualHelpers.RenderNodes>[0]) {
        capturedInputs.push(props.input);
        return actualHelpers.RenderNodes(props);
      },
    }));

    try {
      const { createSchemaRenderer: createSchemaRendererWithMock } =
        await import('../schema-renderer.js');
      const SchemaRenderer = createSchemaRendererWithMock([textRenderer]);

      render(
        <SchemaRenderer
          schemaUrl="test://schema.json"
          schema={{ type: 'text', text: 'Compiled at boundary' }}
          env={env}
          formulaCompiler={createFormulaCompiler()}
        />,
      );

      expect(screen.getByText('Compiled at boundary')).toBeTruthy();
      expect(capturedInputs).toHaveLength(1);
      expect(capturedInputs[0]).toMatchObject({
        arity: 'single',
        node: expect.objectContaining({
          kind: 'render',
          type: 'text',
          rendererType: 'text',
          schema: { type: 'text', text: 'Compiled at boundary' },
        }),
      });
    } finally {
      vi.doUnmock('../helpers');
      vi.resetModules();
    }
  });

  it('renders precompiled nodes passed through helpers.render', () => {
    const registry = installBindings(createRendererRegistry(), toRendererBindings([textRenderer]));
    const runtime = createRendererRuntime({
      registry,
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const compiledNode = runtime.compile({ type: 'text', text: 'Compiled hello' });
    const hostRenderer = {
      type: 'host',
      component: (props: any) => <section>{props.helpers.render(compiledNode as any)}</section>,
    };
    const SchemaRenderer = createSchemaRenderer(toRendererBindings([hostRenderer, textRenderer]));
    render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={{ type: 'host' }}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );
    expect(screen.getByText('Compiled hello')).toBeTruthy();
  });

  it('derives inline fragment paths from the current node instance when no compiled owner context exists', () => {
    const pathProbeRenderer = {
      type: 'path-probe',
      component: (props: any) => <span data-testid="path-probe">{props.path}</span>,
    };
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([pathProbeRenderer])),
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({});
    const ownerNodeInstance = {
      cid: 1,
      instancePath: [{ repeatedTemplateId: 'rows', instanceKey: 'row-1' }],
      templateNode: {
        kind: 'render',
        templateNodeId: 1,
        id: 'inline-owner',
        type: 'host',
        schema: { type: 'host' },
        templatePath: 'host.root',
        rendererType: 'host',
        propsProgram: { kind: 'static', value: {} },
        metaProgram: {},
        eventPlans: {},
        regions: {},
        scopePlan: { kind: 'inherit' },
        sourcePropKeys: [],
        sourceStatePropKeys: {},
      },
      scope: page.scope,
      state: { metaState: {}, mounted: true },
    } as any;
    render(
      <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <NodeMetaContext.Provider
            value={{
              id: ownerNodeInstance.templateNode.id,
              path: ownerNodeInstance.templateNode.templatePath,
              type: ownerNodeInstance.templateNode.rendererType,
              cid: ownerNodeInstance.cid,
              templateNode: ownerNodeInstance.templateNode,
              node: ownerNodeInstance,
            }}
          >
            <RenderNodes input={{ type: 'path-probe' }} options={{ pathSuffix: 'inline' }} />
          </NodeMetaContext.Provider>
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );
    expect(screen.getByTestId('path-probe').textContent).toBe('host.root.inline');
  });

  it('allocates fragment child scope only after the render commits', async () => {
    const textRendererWithBinding = {
      type: 'text',
      component: (props: any) => <span>{String(props.props.text ?? '')}</span>,
      slots: {
        text: {
          key: 'text',
          kind: 'prop',
          shape: { kind: 'unknown' },
          allowSource: true,
        },
      },
    } as const;
    const runtime = createRendererRuntime({
      registry: installBindings(
        createRendererRegistry(),
        toRendererBindings([textRendererWithBinding]),
      ),
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({ child: 'committed-child' });
    const createChildScopeSpy = vi.spyOn(runtime, 'createChildScope');
    let releaseRender: (() => void) | undefined;

    function AbortBeforeCommit(): never {
      throw new Promise<void>((resolve) => {
        releaseRender = resolve;
      });
    }

    function CommittedFragmentHost() {
      return (
        <RenderNodes
          input={{ type: 'text', text: '${child}' } as any}
          options={{ bindings: { child: 'fragment-child' }, pathSuffix: 'fragment' }}
        />
      );
    }

    const abortedRender = render(
      <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <Suspense fallback={<span>loading</span>}>
            <AbortBeforeCommit />
            <CommittedFragmentHost />
          </Suspense>
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );

    expect(screen.getByText('loading')).toBeTruthy();
    expect(createChildScopeSpy).not.toHaveBeenCalled();

    abortedRender.unmount();
    releaseRender?.();

    render(
      <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <CommittedFragmentHost />
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );

    await waitFor(() => {
      expect(screen.getByText('fragment-child')).toBeTruthy();
    });
    expect(createChildScopeSpy).toHaveBeenCalledTimes(1);
  });

  it('disposes fragment child scopes when fragment identity changes', async () => {
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([textRenderer])),
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({});
    const disposeScopeSpy = vi.spyOn(runtime, 'disposeScope');

    const rendered = render(
      <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <RenderNodes
            input={{ type: 'text', text: '${child}' } as any}
            options={{ bindings: { child: 'first' }, pathSuffix: 'fragment-a', scopeKey: 'first' }}
          />
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );

    await waitFor(() => expect(screen.getByText('first')).toBeTruthy());

    rendered.rerender(
      <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <RenderNodes
            input={{ type: 'text', text: '${child}' } as any}
            options={{
              bindings: { child: 'second' },
              pathSuffix: 'fragment-b',
              scopeKey: 'second',
            }}
          />
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );

    await waitFor(() => expect(screen.getByText('second')).toBeTruthy());
    expect(disposeScopeSpy).toHaveBeenCalledTimes(1);
  });

  it('waits for fragment binding commits before rendering descendants', async () => {
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([textRenderer])),
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({});
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    function FragmentBindingHost({ child }: { child: string }) {
      return (
        <RenderNodes
          input={{ type: 'text', text: '${child}' } as any}
          options={{ bindings: { child }, pathSuffix: 'fragment' }}
        />
      );
    }

    const rendered = render(
      <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <FragmentBindingHost child="first" />
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );

    await waitFor(() => expect(screen.getByText('first')).toBeTruthy());

    rendered.rerender(
      <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <FragmentBindingHost child="second" />
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );

    await waitFor(() => expect(screen.getByText('second')).toBeTruthy());
    expect(consoleSpy).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('returns null for invalid render-node arrays instead of falling through to TemplateNode casts', () => {
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([textRenderer])),
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({});

    const { container } = render(
      <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <RenderNodes input={[{ invalid: true }] as never} />
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );

    expect(container.textContent).toBe('');
  });

  it('renders a CompiledSchema product input without template-shell forms (CX-2 shell removed, M2 product)', () => {
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([textRenderer])),
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({});
    const compiled = runtime.compile({ type: 'text', text: 'shell-free root' } as any);

    render(
      <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <RenderNodes input={compiled as never} />
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );

    expect(screen.getByText('shell-free root')).toBeTruthy();
  });

  it('still rejects a template-shell object without root (CX-2 guard narrowing)', () => {
    const runtime = createRendererRuntime({
      registry: installBindings(createRendererRegistry(), toRendererBindings([textRenderer])),
      env,
      expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
    });
    const page = runtime.createPageRuntime({});

    const { container } = render(
      <RuntimeContext.Provider value={runtime}><PageAmbientProvider runtime={runtime}>
        <ScopeContext.Provider value={page.scope}>
          <RenderNodes input={{ shellOnly: true } as never} />
        </ScopeContext.Provider>
      </PageAmbientProvider></RuntimeContext.Provider>,
    );

    expect(container.textContent).toBe('');
  });
});

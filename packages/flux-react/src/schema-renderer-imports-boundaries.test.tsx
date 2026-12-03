import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createSchemaRenderer } from './schema-renderer.js';
import {
  componentHandleProviderRenderer,
  createDispatchCaptureRenderer,
  dispatchProbeRenderer,
  namespaceProviderRenderer,
  scopedHostRenderer,
  toggleHostRenderer,
} from './test-support-runtime.js';
import { env, pageRenderer, sharedFormulaCompiler } from './test-support-core.js';
import { useCurrentActionScope } from './hooks.js';

import { toRendererBindings, type RendererBindingInput } from '@nop-chaos/flux-react';
describe('createSchemaRenderer import scope boundaries', () => {
  it('creates an import-owned action scope without depending on renderer actionScopePolicy', async () => {
    const importLoader = {
      load: vi.fn(async (spec: { from: string; as: string }) => ({
        createNamespace: () => ({
          kind: 'import' as const,
          invoke: async (method: string, payload: Record<string, unknown> | undefined) => ({
            ok: true,
            data: `${spec.as}:${method}:${String(payload?.value ?? '')}`,
          }),
        }),
      })),
    };
    const actionScopeIds: string[] = [];
    const actionScopeProbeRenderer: RendererBindingInput = {
      type: 'action-scope-probe',
      component: function ActionScopeProbe(props: any) {
        const actionScope = useCurrentActionScope();

        React.useEffect(() => {
          if (actionScope?.id) {
            actionScopeIds.push(actionScope.id);
          }
        }, [actionScope]);

        return <div>{props.regions.body?.render()}</div>;
      },
      slots: {
        body: {
          key: 'body',
          kind: 'region',
          regionKey: 'body',
        },
      },
    };
    const SchemaRenderer = createSchemaRenderer(
      toRendererBindings([pageRenderer, actionScopeProbeRenderer, dispatchProbeRenderer]),
    );

    render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={
          {
            type: 'page',
            body: [
              {
                type: 'action-scope-probe',
                'xui:imports': [{ from: 'demo-lib', as: 'demo' }],
                body: [
                  {
                    type: 'dispatch-probe',
                    label: 'Run import action',
                    resultKey: 'import-action-result',
                    runAction: { action: 'demo:ping', args: { value: 'local' } },
                  },
                ],
              },
            ],
          } as any
        }
        env={{ ...env, importLoader }}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );

    await screen.findByText('Run import action');
    fireEvent.click(screen.getByText('Run import action'));

    await waitFor(() => {
      expect(screen.getByTestId('import-action-result').textContent).toBe('demo:ping:local');
    });

    expect(actionScopeIds).toHaveLength(1);
    expect(actionScopeIds[0]).toMatch(/:action-scope$/);
  });

  it('keeps child imports scoped locally without automatic unload on unmount', async () => {
    const importLoader = {
      load: vi.fn(async (spec: { from: string; as: string }) => ({
        createNamespace: () => ({
          kind: 'import' as const,
          invoke: async (method: string, payload: Record<string, unknown> | undefined) => ({
            ok: true,
            data: `${spec.as}:${method}:${String(payload?.value ?? '')}`,
          }),
        }),
      })),
    };
    let retainedDispatch: any;
    const dispatchCaptureRenderer = createDispatchCaptureRenderer((dispatch) => {
      retainedDispatch = dispatch;
    });
    const SchemaRenderer = createSchemaRenderer(
      toRendererBindings([
        pageRenderer,
        toggleHostRenderer,
        scopedHostRenderer,
        dispatchCaptureRenderer,
        dispatchProbeRenderer,
      ]),
    );

    render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={{
          type: 'page',
          body: [
            {
              type: 'toggle-host',
              body: [
                {
                  type: 'scoped-host',
                  'xui:imports': [{ from: 'child-lib', as: 'child' }],
                  body: [
                    { type: 'dispatch-capture' },
                    {
                      type: 'dispatch-probe',
                      label: 'Run child scoped import',
                      resultKey: 'child-scoped-import-result',
                      runAction: { action: 'child:ping', args: { value: 'mounted' } },
                    },
                  ],
                },
              ],
            },
            {
              type: 'dispatch-probe',
              label: 'Run root child import',
              resultKey: 'root-child-import-result',
              runAction: { action: 'child:ping', args: { value: 'root' } },
            },
          ],
        }}
        env={{ ...env, importLoader }}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );

    await waitFor(() => {
      expect(retainedDispatch).toBeTypeOf('function');
    });

    fireEvent.click(screen.getByText('Run child scoped import'));
    await waitFor(() => {
      expect(screen.getByTestId('child-scoped-import-result').textContent).toBe(
        'child:ping:mounted',
      );
    });

    fireEvent.click(screen.getByText('Hide child boundary'));
    await waitFor(() => {
      expect(screen.queryByText('Run child scoped import')).toBeNull();
    });
  });

  it('prefers nested action scopes and component registries over parent providers', async () => {
    const SchemaRenderer = createSchemaRenderer(
      toRendererBindings([
        pageRenderer,
        scopedHostRenderer,
        namespaceProviderRenderer,
        componentHandleProviderRenderer,
        dispatchProbeRenderer,
      ]),
    );

    render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={{
          type: 'page',
          body: [
            { type: 'namespace-provider', namespace: 'demo', label: 'outer-ns' },
            { type: 'component-handle-provider', componentName: 'shared', label: 'outer-handle' },
            {
              type: 'dispatch-probe',
              label: 'Run outer namespace',
              resultKey: 'outer-namespace-result',
              runAction: { action: 'demo:ping', args: { value: 'root' } },
            },
            {
              type: 'dispatch-probe',
              label: 'Run outer handle',
              resultKey: 'outer-handle-result',
              runAction: {
                action: 'component:ping',
                componentId: 'shared',
                args: { value: 'root' },
              },
            },
            {
              type: 'scoped-host',
              body: [
                { type: 'namespace-provider', namespace: 'demo', label: 'inner-ns' },
                {
                  type: 'component-handle-provider',
                  componentName: 'shared',
                  label: 'inner-handle',
                },
                {
                  type: 'dispatch-probe',
                  label: 'Run inner namespace',
                  resultKey: 'inner-namespace-result',
                  runAction: { action: 'demo:ping', args: { value: 'child' } },
                },
                {
                  type: 'dispatch-probe',
                  label: 'Run inner handle',
                  resultKey: 'inner-handle-result',
                  runAction: {
                    action: 'component:ping',
                    componentId: 'shared',
                    args: { value: 'child' },
                  },
                },
              ],
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );

    fireEvent.click(screen.getByText('Run outer namespace'));
    fireEvent.click(screen.getByText('Run inner namespace'));
    fireEvent.click(screen.getByText('Run outer handle'));
    fireEvent.click(screen.getByText('Run inner handle'));

    await waitFor(() => {
      expect(screen.getByTestId('outer-namespace-result').textContent).toBe('outer-ns:ping:root');
      expect(screen.getByTestId('inner-namespace-result').textContent).toBe('inner-ns:ping:child');
      expect(screen.getByTestId('outer-handle-result').textContent).toBe('outer-handle:ping:root');
      expect(screen.getByTestId('inner-handle-result').textContent).toBe('inner-handle:ping:child');
    });
  });

  it('falls back to parent providers after a nested boundary tears down', async () => {
    let retainedDispatch: any;
    const dispatchCaptureRenderer = createDispatchCaptureRenderer((dispatch) => {
      retainedDispatch = dispatch;
    });
    const SchemaRenderer = createSchemaRenderer(
      toRendererBindings([
        pageRenderer,
        toggleHostRenderer,
        scopedHostRenderer,
        namespaceProviderRenderer,
        componentHandleProviderRenderer,
        dispatchCaptureRenderer,
      ]),
    );

    render(
      <SchemaRenderer
        schemaUrl="test://schema.json"
        schema={{
          type: 'page',
          body: [
            { type: 'namespace-provider', namespace: 'demo', label: 'outer-ns' },
            { type: 'component-handle-provider', componentName: 'shared', label: 'outer-handle' },
            {
              type: 'toggle-host',
              body: [
                {
                  type: 'scoped-host',
                  body: [
                    { type: 'namespace-provider', namespace: 'demo', label: 'inner-ns' },
                    {
                      type: 'component-handle-provider',
                      componentName: 'shared',
                      label: 'inner-handle',
                    },
                    { type: 'dispatch-capture' },
                  ],
                },
              ],
            },
          ],
        }}
        env={env}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );

    await waitFor(() => {
      expect(retainedDispatch).toBeTypeOf('function');
    });

    fireEvent.click(screen.getByText('Hide child boundary'));
    await waitFor(() => {
      expect(screen.getByText('Show child boundary')).toBeTruthy();
    });

    const fallbackNamespaceResult = await retainedDispatch({
      action: 'demo:ping',
      args: { value: 'after-unmount' },
    } as any);
    expect(fallbackNamespaceResult).toMatchObject({
      ok: true,
      data: 'outer-ns:ping:after-unmount',
    });
    const fallbackHandleResult = await retainedDispatch({
      action: 'component:ping',
      componentId: 'shared',
      args: { value: 'after-unmount' },
    } as any);
    expect(fallbackHandleResult).toMatchObject({
      ok: true,
      data: 'outer-handle:ping:after-unmount',
    });
  });

  it('releases import-owned ActionScope on unmount without leaking in StrictMode (P1-MA1.1-008)', async () => {
    const importLoader = {
      load: vi.fn(async (spec: { from: string; as: string }) => ({
        createNamespace: () => ({
          kind: 'import' as const,
          invoke: async (method: string) => ({ ok: true, data: `${spec.as}:${method}` }),
        }),
      })),
    };
    let capturedRuntime: any;
    let releaseSpy: ReturnType<typeof vi.spyOn> | undefined;

    const SchemaRenderer = createSchemaRenderer(
      toRendererBindings([pageRenderer, toggleHostRenderer, dispatchProbeRenderer]),
    );

    const view = render(
      <React.StrictMode>
        <SchemaRenderer
          schemaUrl="test://schema.json"
          onRuntimeChange={(rt) => {
            if (rt && !capturedRuntime) {
              capturedRuntime = rt;
              releaseSpy = vi.spyOn(rt, 'releaseActionScope');
            }
          }}
          schema={
            {
              type: 'page',
              body: [
                {
                  type: 'toggle-host',
                  body: [
                    {
                      type: 'dispatch-probe',
                      'xui:imports': [{ from: 'demo-lib', as: 'demo' }],
                      label: 'Run imported',
                      resultKey: 'imported-res',
                      runAction: { action: 'demo:ping' },
                    },
                  ],
                },
              ],
            } as any
          }
          env={{ ...env, importLoader }}
          formulaCompiler={sharedFormulaCompiler}
        />
      </React.StrictMode>,
    );

    await screen.findByText('Run imported');
    await act(async () => {
      for (let i = 0; i < 4; i += 1) {
        await Promise.resolve();
      }
    });

    // StrictMode mount simulation must NOT release the live import-owned scope.
    const releasedBeforeUnmount = (releaseSpy?.mock.calls ?? []).filter((call: any[]) =>
      String(call[0]?.id ?? '').includes(':action-scope'),
    );
    expect(releasedBeforeUnmount).toHaveLength(0);

    // Unmount the child node with xui:imports via toggle.
    fireEvent.click(screen.getByText('Hide child boundary'));
    await waitFor(() => {
      expect(screen.queryByText('Run imported')).toBeNull();
    });
    await act(async () => {
      for (let i = 0; i < 4; i += 1) {
        await Promise.resolve();
      }
    });

    const releasedAfterUnmount = (releaseSpy?.mock.calls ?? []).filter((call: any[]) =>
      String(call[0]?.id ?? '').includes(':action-scope'),
    );
    expect(releasedAfterUnmount.length).toBeGreaterThanOrEqual(1);
    view.unmount();
  });

  it('isolates xui:actions in child ActionScopes so nested/sibling actions never clobber or clear parent actions (P1-MA2.1-020)', async () => {
    const fetcher = vi.fn(async (req: any) => ({
      status: 0,
      data: `fetched:${String(req.url)}`,
    }));
    const SchemaRenderer = createSchemaRenderer(
      toRendererBindings([pageRenderer, toggleHostRenderer, dispatchProbeRenderer]),
    );

    render(
      <SchemaRenderer
        schemaUrl="test://xui-actions-isolation.json"
        schema={
          {
            type: 'page',
            'xui:actions': {
              save: { action: 'ajax', args: { url: '/parent-save' } },
            },
            body: [
              {
                type: 'dispatch-probe',
                label: 'Parent Save',
                resultKey: 'parent-save-result',
                runAction: { action: 'save' },
              },
              {
                type: 'toggle-host',
                body: [
                  {
                    type: 'page',
                    'xui:actions': {
                      reset: { action: 'ajax', args: { url: '/child-reset' } },
                    },
                    body: [
                      {
                        type: 'dispatch-probe',
                        label: 'Child Reset',
                        resultKey: 'child-reset-result',
                        runAction: { action: 'reset' },
                      },
                      {
                        type: 'dispatch-probe',
                        label: 'Child Calls Parent Save',
                        resultKey: 'child-parent-save-result',
                        runAction: { action: 'save' },
                      },
                    ],
                  },
                ],
              },
            ],
          } as any
        }
        env={{ ...env, fetcher: fetcher as unknown as typeof env.fetcher }}
        formulaCompiler={sharedFormulaCompiler}
      />,
    );

    // While child xui:actions is mounted, child's reset works, child falls back to parent's save,
    // and sibling outside child still invokes parent's save cleanly.
    fireEvent.click(screen.getByText('Child Reset'));
    await waitFor(() => {
      expect(screen.getByTestId('child-reset-result').textContent).toBe('fetched:/child-reset');
    });

    fireEvent.click(screen.getByText('Child Calls Parent Save'));
    await waitFor(() => {
      expect(screen.getByTestId('child-parent-save-result').textContent).toBe(
        'fetched:/parent-save',
      );
    });

    fireEvent.click(screen.getByText('Parent Save'));
    await waitFor(() => {
      expect(screen.getByTestId('parent-save-result').textContent).toBe('fetched:/parent-save');
    });

    // Unmount child xui:actions and verify parent's save is NOT cleared.
    fireEvent.click(screen.getByText('Hide child boundary'));
    await waitFor(() => {
      expect(screen.queryByText('Child Reset')).toBeNull();
    });

    const callsBefore = fetcher.mock.calls.length;
    fireEvent.click(screen.getByText('Parent Save'));
    await waitFor(() => {
      expect(fetcher.mock.calls.length).toBe(callsBefore + 1);
      expect(screen.getByTestId('parent-save-result').textContent).toBe('fetched:/parent-save');
    });
  });
});

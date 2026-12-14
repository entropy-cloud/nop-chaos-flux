import React from 'react';
import { render } from '@testing-library/react';
import type { RenderResult } from '@testing-library/react';
import { Button, Input } from '@nop-chaos/ui';
import type {
  ActionSchema,
  DataSourceSchema,
  RendererComponentProps,
  RendererHelpers,
} from '@nop-chaos/flux-core';
import { compileDataSource } from '@nop-chaos/flux-compiler';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createRendererRuntime } from '@nop-chaos/flux-runtime';
import {
  ActionScopeContext,
  ComponentRegistryContext,
  PageContext,
  RuntimeContext,
  ScopeContext,
  SurfaceContext,
} from './contexts.js';
import { PageAmbientProvider } from './page-ambient-provider.js';
import {
  useAggregateError,
  useChildFieldState,
  useCurrentActionScope,
  useCurrentComponentRegistry,
  useCurrentForm,
  useCurrentFormError,
  useCurrentFormErrors,
  useFieldError,
  useOwnedFieldState,
  useRenderScope,
  useRendererRuntime,
  useValidationNodeState,
} from './hooks.js';
import { RenderNodes } from './helpers.js';
import { bindComponent } from '@nop-chaos/flux-react-bindings';
import type { RendererBinding } from '@nop-chaos/flux-react-bindings';
import { fragmentScopedProbeFormSchema } from './test-support-core.js';

function asReactNode(value: unknown): React.ReactNode {
  return value as React.ReactNode;
}

const expressionCompiler = createExpressionCompiler(createFormulaCompiler());

function CompositeErrorProbe() {
  const form = useCurrentForm();
  const ownedRootState = useOwnedFieldState('metadata');
  const childState = useChildFieldState('metadata.0.value');
  const nodeState = useValidationNodeState('metadata');
  const rootError = useCurrentFormError({
    path: 'metadata',
    ownerPath: 'metadata',
    sourceKinds: ['runtime-registration'],
  });
  const childError = useCurrentFormError({
    path: 'metadata.0.value',
    ownerPath: 'metadata',
    sourceKinds: ['runtime-registration'],
  });
  const ownedErrors = useCurrentFormErrors({
    ownerPath: 'metadata',
    sourceKinds: ['runtime-registration'],
  });
  const aggregateError = useAggregateError('metadata');
  const fieldError = useFieldError('metadata.0.value');

  React.useEffect(() => {
    if (!form) {
      return;
    }

    return form.registerField({
      path: 'metadata',
      childPaths: ['metadata.0.value'],
      getValue() {
        return [];
      },
      validate() {
        return [
          { path: 'metadata', rule: 'required', message: 'Metadata requires at least one entry' },
        ];
      },
      validateChild(path) {
        return [{ path, rule: 'required', message: 'Entry 1 value is required' }];
      },
    }).unregister;
  }, [form]);

  return (
    <div>
      <Button variant="ghost" size="sm" onClick={() => void form?.validateField('metadata')}>
        Validate root
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => void form?.validateField('metadata.0.value')}
      >
        Validate child
      </Button>
      <span data-testid="root-error">{rootError?.message ?? ''}</span>
      <span data-testid="child-error">{childError?.message ?? ''}</span>
      <span data-testid="owned-count">{String(ownedErrors.length)}</span>
      <span data-testid="owned-root-error">{ownedRootState.error?.message ?? ''}</span>
      <span data-testid="child-state-error">{childState.error?.message ?? ''}</span>
      <span data-testid="node-state-error">{nodeState.error?.message ?? ''}</span>
      <span data-testid="aggregate-error">{aggregateError?.message ?? ''}</span>
      <span data-testid="field-error">{fieldError?.message ?? ''}</span>
    </div>
  );
}

export const compositeProbeRenderer: RendererBinding = bindComponent(
  { type: 'composite-probe' },
  CompositeErrorProbe,
);

export const buttonRenderer: RendererBinding = bindComponent(
  {
    type: 'button',
    slots: {
      onClick: {
        key: 'onClick',
        kind: 'event',
      },
    },
  },
  (props) => (
    <Button variant="ghost" size="sm" onClick={() => void props.events.onClick?.()}>
      {String(props.props.label ?? 'Button')}
    </Button>
  ),
);

function PollingSource(props: RendererComponentProps<DataSourceSchema>) {
  const runtime = useRendererRuntime();
  const scope = useRenderScope();
  // M3 (plan 2026-11-27-mmr-m3 Phase 3): the former `props.schema` read moved
  // to the compiled artifact's canonical schema copy — this is a compile-input
  // use (compileDataSource), the retained #1 family.
  const authoredSchema = props.templateNode.schema;

  React.useEffect(() => {
    const registration = runtime.registerDataSource({
      id: props.id,
      scope,
      compiledSource: compileDataSource(props.id, authoredSchema, expressionCompiler),
    });

    return () => {
      registration.dispose();
    };
  }, [props.id, authoredSchema, runtime, scope]);

  return null;
}

export const pollingSourceRenderer: RendererBinding = bindComponent(
  { type: 'polling-source' },
  PollingSource as RendererBinding['component'],
);

export const cidProbeRenderer: RendererBinding = bindComponent({ type: 'cid-probe' }, (props) => (
  <span data-testid="cid-root" data-cid={props.meta.cid || undefined}>
    {String(props.props.text ?? 'cid probe')}
  </span>
));

export const wrapProbeRenderer: RendererBinding = bindComponent(
  {
    type: 'wrap-probe',
    wrap: true,
    frameRootTag: 'div',
  },
  (props) => (
    <Input
      aria-label={String(props.props.label ?? 'Wrap probe')}
      data-testid="wrap-probe-input"
      defaultValue={String(props.props.value ?? '')}
    />
  ),
);

function FragmentRenderHost(props: RendererComponentProps) {
  const [tick, setTick] = React.useState(0);

  return (
    <div>
      <Button variant="ghost" size="sm" onClick={() => setTick((current) => current + 1)}>
        Refresh fragment {tick}
      </Button>
      {asReactNode(
        props.helpers.render(fragmentScopedProbeFormSchema, {
          bindings: {
            currentUser: {
              role: 'architect',
            },
          },
          pathSuffix: 'fragment',
        }),
      )}
    </div>
  );
}

function FragmentScopeProbeHost(props: RendererComponentProps) {
  const [tick, setTick] = React.useState(0);
  const childValue = tick === 0 ? 'child-a' : 'child-b';

  return (
    <div>
      <Button variant="ghost" size="sm" onClick={() => setTick((current) => current + 1)}>
        Refresh fragment {tick}
      </Button>
      {asReactNode(
        props.helpers.render(props.regions.body?.templateNode, {
          bindings: {
            child: childValue,
          },
          pathSuffix: 'fragment',
        }),
      )}
    </div>
  );
}

export const fragmentRenderHostRenderer: RendererBinding = bindComponent(
  { type: 'fragment-render-host' },
  FragmentRenderHost,
);

export const fragmentScopeProbeHostRenderer: RendererBinding = bindComponent(
  {
    type: 'fragment-scope-probe-host',
    slots: {
      body: {
        key: 'body',
        kind: 'region',
        regionKey: 'body',
      },
    },
  },
  FragmentScopeProbeHost,
);

export const scopedHostRenderer: RendererBinding = bindComponent(
  {
    type: 'scoped-host',
    slots: {
      body: {
        key: 'body',
        kind: 'region',
        regionKey: 'body',
      },
    },
    actionScopePolicy: 'new',
    componentRegistryPolicy: 'new',
  },
  (props) => <section>{asReactNode(props.regions.body?.render())}</section>,
);

function NamespaceProvider(props: RendererComponentProps) {
  const actionScope = useCurrentActionScope();
  const namespace = String(props.props.namespace ?? 'demo');
  const label = String(props.props.label ?? 'provider');

  React.useEffect(() => {
    if (!actionScope) {
      return;
    }

    return actionScope.registerNamespace(namespace, {
      kind: 'host',
      invoke(method, payload) {
        return {
          ok: true,
          data: `${label}:${method}:${String(payload?.value ?? '')}`,
        };
      },
    });
  }, [actionScope, namespace, label]);

  return <span data-testid={`namespace-scope-${label}`}>{actionScope?.id ?? ''}</span>;
}

export const namespaceProviderRenderer: RendererBinding = bindComponent(
  { type: 'namespace-provider' },
  NamespaceProvider,
);

function ComponentHandleProvider(props: RendererComponentProps) {
  const componentRegistry = useCurrentComponentRegistry();
  const componentName = String(props.props.componentName ?? 'shared');
  const label = String(props.props.label ?? 'handle');

  React.useEffect(() => {
    if (!componentRegistry) {
      return;
    }

    return componentRegistry.register({
      name: componentName,
      type: 'probe',
      capabilities: {
        hasMethod(method) {
          return method === 'ping';
        },
        invoke(method, payload) {
          return {
            ok: true,
            data: `${label}:${method}:${String(payload?.value ?? '')}`,
          };
        },
      },
    });
  }, [componentRegistry, componentName, label]);

  return (
    <span data-testid={`component-registry-scope-${label}`}>{componentRegistry?.id ?? ''}</span>
  );
}

export const componentHandleProviderRenderer: RendererBinding = bindComponent(
  { type: 'component-handle-provider' },
  ComponentHandleProvider,
);

function DispatchProbe(props: RendererComponentProps) {
  const [resultText, setResultText] = React.useState('');

  return (
    <div>
      <Button
        variant="ghost"
        size="sm"
        onClick={async () => {
          const result = await props.helpers.dispatch(
            props.props.runAction as ActionSchema | ActionSchema[],
          );
          setResultText(result.ok ? String(result.data ?? '') : String(result.error ?? ''));
        }}
      >
        {String(props.props.label ?? 'Run dispatch')}
      </Button>
      <span data-testid={String(props.props.resultKey ?? 'dispatch-result')}>{resultText}</span>
    </div>
  );
}

export const dispatchProbeRenderer: RendererBinding = bindComponent(
  { type: 'dispatch-probe' },
  DispatchProbe,
);

function ToggleHost(props: RendererComponentProps) {
  const [visible, setVisible] = React.useState(true);

  return (
    <div>
      <Button variant="ghost" size="sm" onClick={() => setVisible((current) => !current)}>
        {visible ? 'Hide child boundary' : 'Show child boundary'}
      </Button>
      {visible ? asReactNode(props.regions.body?.render()) : null}
    </div>
  );
}

export const toggleHostRenderer: RendererBinding = bindComponent(
  {
    type: 'toggle-host',
    slots: {
      body: {
        key: 'body',
        kind: 'region',
        regionKey: 'body',
      },
    },
  },
  ToggleHost,
);

export function createDispatchCaptureRenderer(
  onCapture: (dispatch: RendererHelpers['dispatch']) => void,
): RendererBinding {
  function DispatchCapture(props: RendererComponentProps) {
    React.useEffect(() => {
      onCapture(props.helpers.dispatch);
    }, [props.helpers.dispatch]);

    return null;
  }

  return bindComponent({ type: 'dispatch-capture' }, DispatchCapture);
}

// Plan 594 (CX-15): the canonical TestRuntimeProvider/createTestScope family
// lives in the shared `./test-support` subpath (src/test-support/runtime.tsx);
// this file keeps the flux-react-internal alias surface stable.
export { createTestScope as createScope } from './test-support/runtime.js';

export function renderWithRuntimeProviders(input: {
  runtime: ReturnType<typeof createRendererRuntime>;
  page: ReturnType<ReturnType<typeof createRendererRuntime>['createPageRuntime']>;
  surfaceRuntime?: ReturnType<ReturnType<typeof createRendererRuntime>['createSurfaceRuntime']>;
  schema: Record<string, unknown>;
  strictValidation?: boolean;
}): RenderResult {
  const actionScope = input.runtime.createActionScope({ id: 'test-action-scope' });
  const componentRegistry = input.runtime.createComponentHandleRegistry({
    id: 'test-component-registry',
  });
  const surfaceRuntime = input.surfaceRuntime ?? input.runtime.createSurfaceRuntime();

  return render(
    <RuntimeContext value={input.runtime}>
      <ActionScopeContext value={actionScope}>
        <ComponentRegistryContext value={componentRegistry}>
          <ScopeContext value={input.page.scope}>
            <PageContext value={input.page}>
              <SurfaceContext value={surfaceRuntime}>
                <PageAmbientProvider
                  runtime={input.runtime}
                  page={input.page}
                  surfaceRuntime={surfaceRuntime}
                >
                  <RenderNodes
                    input={input.schema as any}
                    options={{ actionScope, componentRegistry }}
                  />
                </PageAmbientProvider>
              </SurfaceContext>
            </PageContext>
          </ScopeContext>
        </ComponentRegistryContext>
      </ActionScopeContext>
    </RuntimeContext>,
  );
}

import React from 'react';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { Button, Input, Label } from '@nop-chaos/ui';
import type { RendererComponentProps, RendererEnv } from '@nop-chaos/flux-core';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createDefaultEnv } from './defaults.js';
import { bindComponent } from './renderer-binding.js';
import type { RendererBinding } from './react-contracts.js';
import { FormContext, ScopeContext } from './contexts.js';
import {
  useCurrentActionScope,
  useCurrentComponentRegistry,
  useCurrentForm,
  useCurrentNodeMeta,
  useOwnScopeSelector,
  useRenderScope,
  useRendererRuntime,
  useScopeSelector,
} from './hooks.js';

function asReactNode(value: unknown): React.ReactNode {
  return value as React.ReactNode;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

export const env: RendererEnv = createDefaultEnv();

export const sharedFormulaCompiler = createFormulaCompiler();

export const textRenderer: RendererBinding = bindComponent(
  {
    type: 'text',
    slots: {
      text: {
        key: 'text',
        kind: 'prop',
        shape: { kind: 'unknown' },
        allowSource: true,
      },
    },
  },
  (props) => <span>{String(props.props.text ?? '')}</span>,
);

export const eventTextRenderer: RendererBinding = bindComponent(
  {
    type: 'event-text',
    slots: {
      text: {
        key: 'text',
        kind: 'prop',
        shape: { kind: 'unknown' },
        allowSource: true,
      },
      onClick: {
        key: 'onClick',
        kind: 'event',
      },
    },
  },
  (props) => <span>{String(props.props.text ?? '')}</span>,
);

export const pageRenderer: RendererBinding = bindComponent(
  {
    type: 'page',
    slots: {
      body: {
        key: 'body',
        kind: 'region',
        regionKey: 'body',
      },
    },
    validationDefaults: {
      collectDescendantValidation: true,
    },
  },
  (props) => <section>{asReactNode(props.regions.body?.render())}</section>,
);

export const fragmentRenderer: RendererBinding = bindComponent(
  {
    type: 'fragment',
    slots: {
      body: {
        key: 'body',
        kind: 'region',
        regionKey: 'body',
      },
      data: {
        key: 'data',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      isolate: {
        key: 'isolate',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
    },
  },
  (props) =>
    asReactNode(
      props.regions.body?.render({
        bindings: props.props.data as Record<string, unknown> | undefined,
        isolate: props.props.isolate === true,
        pathSuffix: 'body',
        scopeKey: `${props.id}:body`,
      }),
    ),
);

function FormStub(props: RendererComponentProps) {
  const runtime = useRendererRuntime();
  const parentScope = useRenderScope();
  const formId =
    typeof (props.props as Record<string, unknown>).id === 'string'
      ? ((props.props as Record<string, unknown>).id as string)
      : props.id;
  const initialValues =
    (props.props as Record<string, unknown>).data &&
    typeof (props.props as Record<string, unknown>).data === 'object'
      ? ((props.props as Record<string, unknown>).data as Record<string, unknown>)
      : undefined;
  const ownedForm = React.useMemo(
    () =>
      runtime.createFormRuntime({
        id: formId,
        initialValues,
        parentScope,
        validation: props.templateNode.validationPlan,
      }),
    [runtime, formId, initialValues, parentScope, props.templateNode.validationPlan],
  );

  return (
    <FormContext.Provider value={ownedForm}>
      <ScopeContext.Provider value={ownedForm.scope}>
        <section>{asReactNode(props.regions.body?.render())}</section>
      </ScopeContext.Provider>
    </FormContext.Provider>
  );
}

export const formRenderer: RendererBinding = bindComponent(
  {
    type: 'form',
    slots: {
      body: {
        key: 'body',
        kind: 'region',
        regionKey: 'body',
      },
    },
    scopePolicy: 'form',
    componentRegistryPolicy: 'new',
    validation: {
      kind: 'container',
    },
    validationDefaults: {
      defaultChildContractMode: 'ignore',
    },
  },
  FormStub,
);

function ProbeInput() {
  const form = useCurrentForm();
  const value = useScopeSelector((scopeData: { email?: unknown }) => String(scopeData.email ?? ''));

  return (
    <Label>
      <span>Email</span>
      <Input
        aria-label="Email"
        value={value}
        onChange={(event) => form?.setValue('email', event.target.value)}
      />
    </Label>
  );
}

export const probeInputRenderer: RendererBinding = bindComponent(
  { type: 'probe-input' },
  ProbeInput,
);

function ProbeButton() {
  const form = useCurrentForm();
  const value = useScopeSelector((scopeData: { query?: unknown }) => String(scopeData.query ?? ''));

  return (
    <div>
      <Input
        aria-label="Query"
        value={value}
        onChange={(event) => {
          if (form) {
            form.touchField('query');
            form.setValue('query', event.target.value);
          }
        }}
      />
    </div>
  );
}

export const probeButtonRenderer: RendererBinding = bindComponent(
  { type: 'probe-button' },
  (props) => (
    <Button variant="ghost" size="sm" disabled={props.props.disabled} aria-label="Search">
      Search
    </Button>
  ),
);

export const probeQueryInputRenderer: RendererBinding = bindComponent(
  { type: 'probe-query-input' },
  ProbeButton,
);

function PageValueProbe() {
  const name = useScopeSelector(
    (data: { currentUser?: { name?: string } }) => data.currentUser?.name ?? '',
  );
  return <span data-testid="page-value">{name}</span>;
}

export const pageValueProbeRenderer: RendererBinding = bindComponent(
  { type: 'page-value-probe' },
  PageValueProbe,
);

export const probeFormSchema = {
  type: 'form',
  data: {
    email: '',
  },
  body: [
    {
      type: 'probe-input',
    },
  ],
} as const;

export const pageWithProbeFormSchema = {
  type: 'page',
  body: [
    {
      type: 'page-value-probe',
    },
    probeFormSchema,
  ],
} as const;

export const fragmentScopedProbeFormSchema = {
  type: 'form',
  data: {
    email: '',
  },
  body: [
    {
      type: 'probe-input',
    },
  ],
} as const;

function SelectorText() {
  const value = useScopeSelector((scope) => scope.message ?? '');
  return <span>{String(value)}</span>;
}

function ScopeLayerProbe() {
  const lexicalValue = useScopeSelector((scope: { shared?: string }) => scope.shared ?? '');
  const ownValue = useOwnScopeSelector((scope: { shared?: string }) => scope.shared ?? '');

  return (
    <div>
      <span data-testid="lexical-value">{lexicalValue}</span>
      <span data-testid="own-value">{ownValue}</span>
    </div>
  );
}

function OwnScopeValueProbe() {
  const childValue = useOwnScopeSelector((scope: { child?: string }) => scope.child ?? '');
  return <span data-testid="own-child-value">{childValue}</span>;
}

function ActionScopeProbe() {
  const actionScope = useCurrentActionScope();
  const componentRegistry = useCurrentComponentRegistry();

  return (
    <div>
      <span data-testid="action-scope-id">{actionScope?.id ?? ''}</span>
      <span data-testid="component-registry-id">{componentRegistry?.id ?? ''}</span>
    </div>
  );
}

export const selectorRenderer: RendererBinding = bindComponent(
  { type: 'selector-text' },
  SelectorText,
);

function NodeIdentityProbe(props: RendererComponentProps) {
  const nodeMeta = useCurrentNodeMeta();

  return (
    <div>
      <span data-testid="props-template-path">{props.templateNode.templatePath}</span>
      <span data-testid="meta-template-path">{nodeMeta.templateNode.templatePath}</span>
    </div>
  );
}

export const nodeIdentityProbeRenderer: RendererBinding = bindComponent(
  { type: 'node-identity-probe' },
  NodeIdentityProbe,
);

export const scopeLayerProbeRenderer: RendererBinding = bindComponent(
  { type: 'scope-layer-probe' },
  ScopeLayerProbe,
);

export const ownScopeValueProbeRenderer: RendererBinding = bindComponent(
  { type: 'own-scope-value-probe' },
  OwnScopeValueProbe,
);

export const actionScopeProbeRenderer: RendererBinding = bindComponent(
  { type: 'action-scope-probe' },
  ActionScopeProbe,
);

export const countingTextRenderer: RendererBinding = bindComponent(
  { type: 'counting-text' },
  (props) => <span>{String(props.props.text ?? '')}</span>,
);

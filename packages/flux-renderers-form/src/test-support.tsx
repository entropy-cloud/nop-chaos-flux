import React from 'react';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach } from 'vitest';
import './test-dom-polyfills';
import type {
  ApiSchema,
  ApiRequestContext,
  RendererComponentProps,
  RendererEnv,
} from '@nop-chaos/flux-core';
import { getIn } from '@nop-chaos/flux-core';
import { initFluxI18n, resetFluxI18n } from '@nop-chaos/flux-i18n';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import {
  useAggregateError,
  useCurrentForm,
  useCurrentFormState,
  useRenderScope,
  useScopeSelector,
  type RendererBindingInput,
} from '@nop-chaos/flux-react';
import { Input } from '@nop-chaos/ui';
import { useFieldHandlers } from './field-utils.js';

let initialized = false;

function ensureTestI18n() {
  if (initialized) {
    return;
  }

  resetFluxI18n();
  initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });
  initialized = true;
}

ensureTestI18n();

export async function selectOption(labelText: string, optionText: string) {
  const nativeSelect = screen.queryByLabelText(labelText, { selector: 'select' });

  if (nativeSelect instanceof HTMLSelectElement) {
    const matchingOption = Array.from(nativeSelect.options).find(
      (option) => option.text === optionText,
    );
    if (!matchingOption) {
      throw new Error(`Expected option ${optionText}`);
    }
    fireEvent.change(nativeSelect, { target: { value: matchingOption.value } });
    return;
  }

  const trigger =
    screen.queryByRole('combobox', { name: labelText }) ??
    screen.queryByRole('button', { name: labelText }) ??
    screen.getByLabelText(labelText, { selector: 'button' });
  fireEvent.click(trigger);
  const optionEl = await screen.findByRole('option', { name: optionText });
  fireEvent.mouseEnter(optionEl);
  fireEvent.mouseMove(optionEl);
  await new Promise((r) => setTimeout(r, 0));
  fireEvent.click(optionEl);
}

export const sharedFormulaCompiler = createFormulaCompiler();

export interface FormTestHarness {
  readonly submitCalls: Array<Record<string, any>>;
  readonly notifyCalls: Array<{ level: string; message: string }>;
  readonly formStateProbeRenderCounts: Record<string, number>;
  readonly handlerIdentitySnapshots: Array<ReturnType<typeof useFieldHandlers>>;
  reset(): void;
}

function createForwardingArrayProxy<T>(getCurrent: () => T[]): T[] {
  return new Proxy([], {
    get(_target, property, receiver) {
      const value = Reflect.get(getCurrent(), property, receiver);
      return typeof value === 'function' ? value.bind(getCurrent()) : value;
    },
    set(_target, property, value, receiver) {
      return Reflect.set(getCurrent(), property, value, receiver);
    },
    deleteProperty(_target, property) {
      return Reflect.deleteProperty(getCurrent(), property);
    },
    has(_target, property) {
      return Reflect.has(getCurrent(), property);
    },
    ownKeys() {
      return Reflect.ownKeys(getCurrent());
    },
    getOwnPropertyDescriptor(_target, property) {
      return Object.getOwnPropertyDescriptor(getCurrent(), property);
    },
  }) as T[];
}

function createForwardingObjectProxy<T extends object>(getCurrent: () => T): T {
  return new Proxy({} as T, {
    get(_target, property, receiver) {
      const value = Reflect.get(getCurrent(), property, receiver);
      return typeof value === 'function' ? value.bind(getCurrent()) : value;
    },
    set(_target, property, value, receiver) {
      return Reflect.set(getCurrent(), property, value, receiver);
    },
    deleteProperty(_target, property) {
      return Reflect.deleteProperty(getCurrent(), property);
    },
    has(_target, property) {
      return Reflect.has(getCurrent(), property);
    },
    ownKeys() {
      return Reflect.ownKeys(getCurrent());
    },
    getOwnPropertyDescriptor(_target, property) {
      return Object.getOwnPropertyDescriptor(getCurrent(), property);
    },
  });
}

function createFormTestHarness(): FormTestHarness {
  const submitCalls: Array<Record<string, any>> = [];
  const notifyCalls: Array<{ level: string; message: string }> = [];
  const formStateProbeRenderCounts: Record<string, number> = {};
  const handlerIdentitySnapshots: Array<ReturnType<typeof useFieldHandlers>> = [];

  return {
    submitCalls,
    notifyCalls,
    formStateProbeRenderCounts,
    handlerIdentitySnapshots,
    reset() {
      submitCalls.length = 0;
      notifyCalls.length = 0;
      handlerIdentitySnapshots.length = 0;
      for (const key of Object.keys(formStateProbeRenderCounts)) {
        delete formStateProbeRenderCounts[key];
      }
    },
  };
}

let currentFormTestHarness = createFormTestHarness();

export const submitCalls = createForwardingArrayProxy(() => currentFormTestHarness.submitCalls);
export const notifyCalls = createForwardingArrayProxy(() => currentFormTestHarness.notifyCalls);
export const formStateProbeRenderCounts = createForwardingObjectProxy(
  () => currentFormTestHarness.formStateProbeRenderCounts,
);
export const handlerIdentitySnapshots = createForwardingArrayProxy(
  () => currentFormTestHarness.handlerIdentitySnapshots,
);

export const formTestHarness: FormTestHarness = {
  get submitCalls() {
    return submitCalls;
  },
  get notifyCalls() {
    return notifyCalls;
  },
  get formStateProbeRenderCounts() {
    return formStateProbeRenderCounts;
  },
  get handlerIdentitySnapshots() {
    return handlerIdentitySnapshots;
  },
  reset() {
    currentFormTestHarness = createFormTestHarness();
  },
};

beforeEach(() => {
  formTestHarness.reset();
});

export const env: RendererEnv = {
  fetcher: async function <T>(_api: ApiSchema, ctx: ApiRequestContext) {
    currentFormTestHarness.submitCalls.push(ctx.scope.readOwn());
    return {
      status: 0,
      data: ctx.scope.readOwn() as T,
    };
  },
  notify: (level, message) => {
    currentFormTestHarness.notifyCalls.push({ level, message });
  },
};

export const buttonRenderer: RendererBindingInput = {
  type: 'button',
  component: (props) => (
    <button type="button" onClick={(event) => void props.events.onClick?.(event)}>
      {String(props.props.label ?? 'Button')}
    </button>
  ),
  slots: {
    onClick: {
      key: 'onClick',
      kind: 'event',
    },
  },
};

function ContactGroupRenderer(props: RendererComponentProps) {
  const form = useCurrentForm();
  const name = String(props.props.name ?? '');
  const value = useCurrentFormState(
    (state) =>
      ((name ? getIn(state.values, name) : undefined) as Record<string, string> | undefined) ?? {},
    Object.is,
    { path: name || undefined },
  );
  const error = useAggregateError(name)?.message;

  return (
    <label className="nop-field">
      <span data-slot="field-label">{String(props.props.label ?? 'Contact')}</span>
      <Input
        aria-label="Contact Email"
        value={value.email ?? ''}
        onFocus={() => {
          form?.visitField(name);
        }}
        onChange={(event) => {
          form?.setValue(name, { ...value, email: event.target.value });
        }}
        onBlur={() => {
          form?.touchField(name);
        }}
      />
      <Input
        aria-label="Contact Phone"
        value={value.phone ?? ''}
        onFocus={() => {
          form?.visitField(name);
        }}
        onChange={(event) => {
          form?.setValue(name, { ...value, phone: event.target.value });
        }}
        onBlur={() => {
          form?.touchField(name);
        }}
      />
      {error ? <span data-slot="field-error">{error}</span> : null}
    </label>
  );
}

export const contactGroupRenderer: RendererBindingInput = {
  type: 'contact-group',
  validation: {
    kind: 'field',
    valueKind: 'object',
    getFieldPath(schema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules() {
      return [];
    },
  },
  component: ContactGroupRenderer,
};

function FormStateProbeRenderer(props: RendererComponentProps) {
  const path = String(props.props.name ?? '');
  const value = useCurrentFormState(
    (state) => (path ? getIn(state.values, path) : state.values),
    Object.is,
    { path: path || undefined },
  );

  React.useEffect(() => {
    currentFormTestHarness.formStateProbeRenderCounts[path] =
      (currentFormTestHarness.formStateProbeRenderCounts[path] ?? 0) + 1;
  });

  return <pre data-testid={`form-state:${path}`}>{JSON.stringify(value ?? null)}</pre>;
}

export const formStateProbeRenderer: RendererBindingInput = {
  type: 'form-state-probe',
  component: FormStateProbeRenderer,
};

function ScopeStateProbeRenderer(props: RendererComponentProps) {
  const path = String(props.props.name ?? '');
  const value = useScopeSelector((scopeData) => (path ? getIn(scopeData, path) : scopeData));

  return <pre data-testid={`scope-state:${path}`}>{JSON.stringify(value ?? null)}</pre>;
}

export const scopeStateProbeRenderer: RendererBindingInput = {
  type: 'scope-state-probe',
  component: ScopeStateProbeRenderer,
};

/**
 * WI6 test fixture: a surface shell that publishes the `$surface` locals
 * entry on its scope (the legacy fixture pattern was a fragment with a flat
 * `dialogId` business field — that field no longer exists, design §2.6).
 */
function SurfaceShellRenderer(props: RendererComponentProps) {
  const scope = useRenderScope();
  const [registeredScope] = React.useState(scope);
  if (registeredScope === scope) {
    (
      scope as unknown as {
        __registerLocals__?: (locals: Record<string, unknown>) => void;
      }
    ).__registerLocals__?.({ $surface: { params: {}, dialogId: 'dialog-1' } });
  }
  return <>{props.regions.body?.render()}</>;
}

export const surfaceShellRenderer: RendererBindingInput = {
  type: 'surface-shell',
  component: SurfaceShellRenderer,
};

function HandlerIdentityProbeRenderer(props: RendererComponentProps) {
  const scope = useRenderScope();
  const form = useCurrentForm();
  const name = String(props.props.name ?? '');
  const handlers = useFieldHandlers({ name, currentForm: form, scope });

  React.useEffect(() => {
    currentFormTestHarness.handlerIdentitySnapshots.push(handlers);
  }, [handlers]);

  return <span data-testid="handler-identity-probe">{name}</span>;
}

export const handlerIdentityProbeRenderer: RendererBindingInput = {
  type: 'handler-identity-probe',
  component: HandlerIdentityProbeRenderer,
};

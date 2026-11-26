import React from 'react';
import type { ApiRequestContext, RendererEnv } from '@nop-chaos/flux-core';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { initFluxI18n, resetFluxI18n } from '@nop-chaos/flux-i18n';
import { useRenderScope, type RendererBindingInput } from '@nop-chaos/flux-react';
import { formRendererBindings } from '@nop-chaos/flux-renderers-form';
import { formAdvancedRendererBindings } from '../index.js';

export const allFormDefs = [...formRendererBindings, ...formAdvancedRendererBindings];

resetFluxI18n();
initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });

export const env: RendererEnv = {
  fetcher: async function <T>() {
    return { status: 0, data: null as T };
  },
  notify: () => undefined,
};

export function makeCapturingFetcher(submitValues: Record<string, unknown>[]) {
  return async function <T>(
    _api: unknown,
    ctx: ApiRequestContext,
  ): Promise<{ status: number; data: T }> {
    submitValues.push(ctx.scope.readOwn() as Record<string, unknown>);
    return { status: 0, data: null as unknown as T };
  };
}

export const formulaCompiler = createFormulaCompiler();

export const buttonRenderer: RendererBindingInput = {
  type: 'button',
  component: (props) => (
    <button type="button" onClick={() => void props.events.onClick?.()}>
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

export const arrayItemInstanceProbeRenderer: RendererBindingInput = {
  type: 'array-item-instance-probe',
  component: (props) => (
    <ArrayItemInstanceProbeWithInstancePath instancePath={props.node.instancePath} />
  ),
};

function ArrayItemInstanceProbeWithInstancePath(props: { instancePath: unknown }) {
  const scope = useRenderScope();
  const itemName = String(
    (scope.get('value') as { name?: unknown } | undefined)?.name ?? scope.get('name') ?? 'unknown',
  );
  const [mountId] = React.useState(() => `mount:${itemName}`);

  return (
    <span data-testid={`array-item-probe-${itemName}`}>
      {`${mountId}|${scope.id}|${JSON.stringify(props.instancePath ?? null)}`}
    </span>
  );
}

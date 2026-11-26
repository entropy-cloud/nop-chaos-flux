import { getIn } from '@nop-chaos/flux-core';
import { useScopeSelector, type RendererBindingInput } from '@nop-chaos/flux-react';
export type { RendererBindingInput } from '@nop-chaos/flux-react';

export const formRendererBindings: RendererBindingInput[] = [
  {
    type: 'form',
    component: (props: any) => <form>{props.regions.body?.render?.()}</form>,
    slots: {
      body: {
        key: 'body',
        kind: 'region',
        regionKey: 'body',
      },
    },
  },
  {
    type: 'input-text',
    component: (props: any) => (
      <label>
        <span>{String(props.props.label ?? '')}</span>
        <input
          aria-label={String(props.props.label ?? '')}
          defaultValue={String(props.props.value ?? '')}
        />
      </label>
    ),
  },
];

function ScopeStateProbe(props: any) {
  const path = String(props.props.name ?? '');
  const value = useScopeSelector((scopeData) => (path ? getIn(scopeData, path) : scopeData));
  return <pre data-testid={`scope-state:${path}`}>{JSON.stringify(value ?? null)}</pre>;
}

export const scopeStateProbeRenderer: RendererBindingInput = {
  type: 'scope-state-probe',
  component: ScopeStateProbe,
  genericSlots: {
    name: {
      key: 'name',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
};

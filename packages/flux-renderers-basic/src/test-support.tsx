import React from 'react';
import type { RendererComponentProps, RendererEnv } from '@nop-chaos/flux-core';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import {
  createDefaultEnv,
  createSchemaRenderer,
  type RendererBindingInput,
} from '@nop-chaos/flux-react';
export type { RendererBindingInput } from '@nop-chaos/flux-react';
import { basicRendererBindings } from './index.js';
import { toRendererBindings } from '@nop-chaos/flux-react';

// Plan 594 (CX-15): hand-written env stub → shared createDefaultEnv.
export const env: RendererEnv = createDefaultEnv();

function ScopeProbeRenderer(props: RendererComponentProps) {
  return (
    <div data-testid={props.meta.testid ?? 'scope-probe'}>
      {JSON.stringify(props.node.instancePath ?? null)}|
      {String(props.helpers.evaluate((props.props as { value?: unknown }).value))}
    </div>
  );
}

export const scopeProbeRenderer: RendererBindingInput = {
  type: 'scope-probe',
  component: ScopeProbeRenderer,
  slots: {
    value: {
      key: 'value',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
};

export function createBasicSchemaRenderer(extra: RendererBindingInput[] = []) {
  return createSchemaRenderer(toRendererBindings([...basicRendererBindings, ...extra]));
}

export const formulaCompiler = createFormulaCompiler();

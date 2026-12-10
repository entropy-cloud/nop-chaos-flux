import type {
  ActionSchema,
  RendererDefinition,
  Slot,
} from '@nop-chaos/flux-core';
import {
  formFieldSlots,
  formFieldGenericSlots,
} from '@nop-chaos/flux-renderers-form';

function compileDetailValueAdaptationAction(
  value: unknown,
  context: {
    compileActions: (
      input: ActionSchema | ActionSchema[],
      sourcePath?: string,
    ) => import('@nop-chaos/flux-core').CompiledActionProgram;
    sourcePath: string;
  },
) {
  if (!value) {
    return value;
  }

  if (Array.isArray(value)) {
    return context.compileActions(value, context.sourcePath);
  }

  if (typeof value === 'object' && value !== null && 'action' in value) {
    return context.compileActions(value as ActionSchema, context.sourcePath);
  }

  return value;
}

export const detailViewRendererDefinition: RendererDefinition = {
  type: 'detail-view',
  displayName: 'Detail View',
  category: 'Form Advanced',
  sourcePackage: '@nop-chaos/flux-renderers-form-advanced',

  slots: {
    ...formFieldSlots,
    viewer: {
      key: 'viewer',
      kind: 'region',
      regionKey: 'viewer',
    },
    content: {
      key: 'content',
      kind: 'region',
      regionKey: 'content',
    },
    scopePath: {
      key: 'scopePath',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    data: {
      key: 'data',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    triggerLabel: {
      key: 'triggerLabel',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    surface: {
      key: 'surface',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    transformInAction: {
      key: 'transformInAction',
      kind: 'prop',
      shape: { kind: 'unknown' },
      compile: compileDetailValueAdaptationAction,
    },
    validateValueAction: {
      key: 'validateValueAction',
      kind: 'prop',
      shape: { kind: 'unknown' },
      compile: compileDetailValueAdaptationAction,
    },
    transformOutAction: {
      key: 'transformOutAction',
      kind: 'prop',
      shape: { kind: 'unknown' },
      compile: compileDetailValueAdaptationAction,
    },
  } satisfies Record<string, Slot>,
  genericSlots: {
    ...formFieldGenericSlots,
  },
  scopePolicy: 'form',
  validation: {
    kind: 'container',
    ownerResolution: 'create-owner',
    childContractMode: 'summary-gate',
  },
};

import type {
  ActionSchema,
  BaseSchema,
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

export const detailFieldRendererDefinition: RendererDefinition = {
  type: 'detail-field',
  displayName: 'Detail Field',
  category: 'Form Advanced',
  sourcePackage: '@nop-chaos/flux-renderers-form-advanced',

  wrap: true,
  frameRootTag: 'div',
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
    triggerLabel: {
      key: 'triggerLabel',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    editMode: {
      key: 'editMode',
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
    kind: 'field',
    ownerResolution: 'create-owner',
    childContractMode: 'summary-gate',
    valueKind: 'object',
    getFieldPath(schema: BaseSchema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules() {
      return [];
    },
  },
};

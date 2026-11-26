import type {
  BaseSchema,
  RendererDefinition,
  Slot,
  ValidationRule,
} from '@nop-chaos/flux-core';
import { formFieldSlots, formFieldGenericSlots } from '@nop-chaos/flux-renderers-form';

export const pickerRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'picker',
  displayName: 'Picker',
  category: 'Form Advanced',
  sourcePackage: '@nop-chaos/flux-renderers-form-advanced',

  wrap: true,
  componentCapabilityContracts: [
    {
      id: 'open',
      displayName: 'Open',
      description: 'Open the picker popup (registered via useInputComponentHandle).',
    },
    {
      id: 'clear',
      displayName: 'Clear',
      description: 'Clear the committed picker value (registered via useInputComponentHandle).',
    },
  ],
  slots: {
    ...formFieldSlots,
    pickerSchema: {
      key: 'pickerSchema',
      kind: 'region',
      regionKey: 'pickerSchema',
    },
    pickerPopup: {
      key: 'pickerPopup',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    valueField: {
      key: 'valueField',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    labelField: {
      key: 'labelField',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    labelTpl: {
      key: 'labelTpl',
      kind: 'prop',
      shape: { kind: 'unknown' },
      lazyEval: true,
      params: ['row'],
    },
    delimiter: {
      key: 'delimiter',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    overflowConfig: {
      key: 'overflowConfig',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    itemClearable: {
      key: 'itemClearable',
      kind: 'prop',
      shape: { kind: 'boolean' },
    },
    resetValue: {
      key: 'resetValue',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    multiple: {
      key: 'multiple',
      kind: 'prop',
      shape: { kind: 'boolean' },
    },
    clearable: {
      key: 'clearable',
      kind: 'prop',
      shape: { kind: 'boolean' },
    },
    joinValues: {
      key: 'joinValues',
      kind: 'prop',
      shape: { kind: 'boolean' },
    },
    extractValue: {
      key: 'extractValue',
      kind: 'prop',
      shape: { kind: 'boolean' },
    },
    embed: {
      key: 'embed',
      kind: 'prop',
      shape: { kind: 'boolean' },
    },
    labelResolveAction: {
      key: 'labelResolveAction',
      kind: 'prop',
      shape: { kind: 'schema-definition', fieldRules: {}, actionValue: true },
      authoring: {
        displayName: 'Label Resolve Action',
        description:
          'Action that resolves stored values into display labels (ActionSchema). Template-preserved.',
      },
    },
    autoFill: {
      key: 'autoFill',
      kind: 'prop',
      shape: { kind: 'unknown' },
      lazyEval: true,
      params: ['row'],
    },
    onPick: {
      key: 'onPick',
      kind: 'event',
    },
    onItemClick: {
      key: 'onItemClick',
      kind: 'event',
    },
  } satisfies Record<string, Slot>,
  genericSlots: {
    ...formFieldGenericSlots,
  },
  validation: {
    kind: 'field',
    valueKind: 'array',
    getFieldPath(schema: BaseSchema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules(schema: BaseSchema) {
      const rules: ValidationRule[] = [];
      if (schema.required === true || schema.required === 'true') {
        rules.push({
          kind: 'required',
          message: `${schema.label ?? schema.name ?? 'Field'} is required`,
        });
      }
      return rules;
    },
  },
  frameRootTag: 'div',
};

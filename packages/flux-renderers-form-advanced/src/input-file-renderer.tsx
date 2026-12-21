import type {
  BaseSchema,
  RendererComponentProps,
  RendererDefinition,
  Slot,
} from '@nop-chaos/flux-core';
import { formFieldSlots, formFieldGenericSlots } from '@nop-chaos/flux-renderers-form';
import { UploadFieldRenderer } from './upload-field.js';
import { uploadFieldRules } from './upload-schemas.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
export function InputFileRenderer(props: RendererComponentProps) {
  return UploadFieldRenderer(props, { kind: 'file', marker: 'nop-input-file' });
}

export const inputFileRendererDefinition: RendererDefinition = {
  type: 'input-file',
  unknownPropPolicy: 'closed',
  displayName: 'Input File',
  category: 'Form Advanced',
  sourcePackage: '@nop-chaos/flux-renderers-form-advanced',

  slots: {
    ...formFieldSlots,
    ...uploadFieldRules,
  } satisfies Record<string, Slot>,
  genericSlots: {
    ...formFieldGenericSlots,
  },
  validation: {
    kind: 'field',
    valueKind: 'scalar',
    getFieldPath(schema: BaseSchema) {
      return typeof schema.name === 'string' ? schema.name : undefined;
    },
    collectRules() {
      return [];
    },
  },
  valueContract: {
    valueKind: 'file',
    emptyValue: [
      { when: { multiple: true }, value: { kind: 'empty-array' } },
      { when: { valueMode: 'array' }, value: { kind: 'empty-array' } },
      { value: { kind: 'undefined' } },
    ],
    cardinality: 'single-or-multiple',
    modeFields: ['multiple', 'valueMode'],
    boundaryShape: ['scalar', 'object', 'array'],
    normalize: { kind: 'upload-value-mode', uses: ['multiple', 'valueMode'] },
  },
  componentCapabilityContracts: [
    {
      id: 'clear',
      displayName: 'Clear',
      description: 'Clear the uploaded file value.',
    },
    {
      id: 'focus',
      displayName: 'Focus',
      description: 'Focus the upload trigger.',
    },
  ],
  wrap: true,
};

export const inputFileRendererBinding: RendererBinding = bindComponent(
  inputFileRendererDefinition,
  InputFileRenderer,
);

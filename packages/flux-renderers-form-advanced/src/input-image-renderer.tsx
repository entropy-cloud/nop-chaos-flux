import type {
  BaseSchema,
  RendererComponentProps,
  RendererDefinition,
  Slot,
} from '@nop-chaos/flux-core';
import { cn } from '@nop-chaos/ui';
import { t } from '@nop-chaos/flux-i18n';
import { formFieldSlots, formFieldGenericSlots } from '@nop-chaos/flux-renderers-form';
import { UploadFieldRenderer } from './upload-field.js';
import { imageFieldRules, type UploadResultItem } from './upload-schemas.js';
import type { ReactNode } from 'react';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
function ImagePreview(props: { item: UploadResultItem; mode: 'thumbnail' | 'fill' }) {
  return (
    <img
      src={props.item.url}
      alt={props.item.name ?? props.item.url ?? t('flux.form.uploadedImage')}
      className={cn(
        'rounded border border-border object-cover',
        props.mode === 'fill' ? 'h-20 w-full' : 'size-12',
      )}
      data-testid="nop-input-image-thumbnail"
    />
  );
}

export function InputImageRenderer(props: RendererComponentProps) {
  const previewMode = props.props.previewMode === 'fill' ? 'fill' : 'thumbnail';
  const renderPreview = (item: UploadResultItem): ReactNode => (
    <ImagePreview item={item} mode={previewMode} />
  );
  return UploadFieldRenderer(props, {
    kind: 'image',
    marker: 'nop-input-image',
    renderPreview,
  });
}

export const inputImageRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',
  type: 'input-image',
  displayName: 'Input Image',
  category: 'Form Advanced',
  sourcePackage: '@nop-chaos/flux-renderers-form-advanced',

  slots: {
    ...formFieldSlots,
    ...imageFieldRules,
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
      description: 'Clear the uploaded image value.',
    },
    {
      id: 'focus',
      displayName: 'Focus',
      description: 'Focus the image upload trigger.',
    },
  ],
  wrap: true,
};

export const inputImageRendererBinding: RendererBinding = bindComponent(
  inputImageRendererDefinition,
  InputImageRenderer,
);

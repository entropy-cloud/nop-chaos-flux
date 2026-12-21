import type { RendererDefinition, Slot } from '@nop-chaos/flux-core';
import { formFieldContractSlots, formFieldContractGenericSlots } from '../field-utils.js';
import { createFieldValidation, validateInputFieldSchema } from './input.js';
import { signatureSpecificContracts } from './input-contracts.js';
import { InputSignatureRenderer } from './signature-renderer.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
/**
 * Missing-components L2.3 (plan 507): input-signature — handwritten signature
 * canvas. Value = PNG data URL; zero strokes ⇔ undefined (值语义不变式).
 */
const signatureFieldRules: Record<string, Slot> = {
  penColor: {
    key: 'penColor',
    kind: 'prop',
    ...signatureSpecificContracts.penColor,
  },
  penWidth: {
    key: 'penWidth',
    kind: 'prop',
    ...signatureSpecificContracts.penWidth,
  },
  height: {
    key: 'height',
    kind: 'prop',
    ...signatureSpecificContracts.height,
  },
  backgroundColor: {
    key: 'backgroundColor',
    kind: 'prop',
    ...signatureSpecificContracts.backgroundColor,
  },
  clearable: {
    key: 'clearable',
    kind: 'prop',
    ...signatureSpecificContracts.clearable,
  },
};

export const inputSignatureRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',
  type: 'input-signature',
  displayName: 'Input Signature',
  category: 'form',
  sourcePackage: '@nop-chaos/flux-renderers-form',
  slots: {
    ...formFieldContractSlots,
    ...signatureFieldRules,
  } satisfies Record<string, Slot>,
  genericSlots: {
    ...formFieldContractGenericSlots,
  },
  validation: createFieldValidation(),
  schemaValidator: validateInputFieldSchema,
  componentCapabilityContracts: [
    {
      id: 'clear',
      displayName: 'Clear',
      description: 'Clear all strokes and commit undefined.',
    },
    {
      id: 'reset',
      displayName: 'Reset',
      description: 'Restore the field value to its current bound value.',
    },
    // P1-MA9.2-001 (plan 748): align declarations with SIGNATURE_METHODS.
    {
      id: 'undo',
      displayName: 'Undo',
      description: 'Undo the last stroke.',
    },
    {
      id: 'export',
      displayName: 'Export',
      description: 'Export the current signature as a PNG data URL.',
    },
  ],
  wrap: true,
};

export const inputSignatureRendererBinding: RendererBinding = bindComponent(
  inputSignatureRendererDefinition,
  InputSignatureRenderer,
);

import type { RendererDefinition, Slot } from '@nop-chaos/flux-core';
import { formFieldContractSlots, formFieldContractGenericSlots } from '../field-utils.js';
import { createFieldValidation, validateInputFieldSchema } from './input.js';
import { VerificationCodeRenderer } from './verification-code-renderer.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
/**
 * Missing-components L2.4 (plan 508): verification-code — OTP code field on
 * the ui InputOTP primitive (registration debt). Value invariant: input
 * length < `length` ⇔ `undefined`.
 */
const verificationFieldRules: Record<string, Slot> = {
  length: {
    key: 'length',
    kind: 'prop',
    shape: { kind: 'number' },
    authoring: {
      displayName: 'Length',
      description: 'Cell count (defaults to 6; non-positive/non-integer falls back to 6).',
      editorType: 'number',
      defaultValue: 6,
    },
  },
  masked: {
    key: 'masked',
    kind: 'prop',
    shape: { kind: 'boolean' },
    authoring: { displayName: 'Masked' },
  },
};

export const inputVerificationRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'verification-code',
  displayName: 'Verification Code',
  category: 'form',
  sourcePackage: '@nop-chaos/flux-renderers-form',
  slots: {
    ...formFieldContractSlots,
    ...verificationFieldRules,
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
      description: 'Clear the code and commit undefined.',
    },
    {
      id: 'reset',
      displayName: 'Reset',
      description: 'Restore the field value to its current bound value.',
    },
    {
      id: 'focus',
      displayName: 'Focus',
      description: 'Focus the first code cell.',
    },
  ],
  wrap: true,
};

export const inputVerificationRendererBinding: RendererBinding = bindComponent(
  inputVerificationRendererDefinition,
  VerificationCodeRenderer,
);

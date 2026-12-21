import type { RendererDefinition, Slot } from '@nop-chaos/flux-core';
import { SCALAR_INPUT_CAPABILITY_CONTRACTS } from './input-shared.js';
import { validateInputFieldSchema, createFieldValidation } from './input.js';
import { formFieldContractSlots, formFieldContractGenericSlots } from '../field-utils.js';
import {
  inputColorSpecificContracts,
  ratingSpecificContracts,
  sliderSpecificContracts,
} from './input-contracts.js';
import { SliderRenderer } from './slider-renderer.js';
import { RatingRenderer } from './rating-renderer.js';
import { InputColorRenderer } from './input-color-renderer.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
/**
 * Missing-components L1 form atoms (plan 503): slider / rating / input-color.
 * Registered as a sibling definitions module (date-renderer-definitions
 * precedent) so `renderers/input.tsx` stays under the 700-line check ceiling.
 */
export const formAtomsRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'slider',
      displayName: 'Slider',
      category: 'form',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldContractSlots,
        min: {
          key: 'min',
          kind: 'prop',
          ...sliderSpecificContracts.min,
        },
        max: {
          key: 'max',
          kind: 'prop',
          ...sliderSpecificContracts.max,
        },
        step: {
          key: 'step',
          kind: 'prop',
          ...sliderSpecificContracts.step,
        },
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
          description: 'Clear the slider value to undefined.',
        },
        {
          id: 'reset',
          displayName: 'Reset',
          description: 'Restore the slider value to its current bound value.',
        },
        {
          id: 'focus',
          displayName: 'Focus',
          description: 'Focus the slider thumb element.',
        },
      ],
      wrap: true,
    },
    SliderRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'rating',
      displayName: 'Rating',
      category: 'form',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldContractSlots,
        count: {
          key: 'count',
          kind: 'prop',
          ...ratingSpecificContracts.count,
        },
        allowHalf: {
          key: 'allowHalf',
          kind: 'prop',
          ...ratingSpecificContracts.allowHalf,
        },
        allowClear: {
          key: 'allowClear',
          kind: 'prop',
          ...ratingSpecificContracts.allowClear,
        },
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldContractGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: SCALAR_INPUT_CAPABILITY_CONTRACTS,
      wrap: true,
    },
    RatingRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'input-color',
      displayName: 'Input Color',
      category: 'form',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldContractSlots,
        valueFormat: {
          key: 'valueFormat',
          kind: 'prop',
          ...inputColorSpecificContracts.valueFormat,
        },
        presetColors: {
          key: 'presetColors',
          kind: 'prop',
          ...inputColorSpecificContracts.presetColors,
        },
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldContractGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: SCALAR_INPUT_CAPABILITY_CONTRACTS,
      wrap: true,
    },
    InputColorRenderer,
  ),
];

export const formAtomsRendererDefinitions: RendererDefinition[] = formAtomsRendererBindings.map(
  (binding) => binding.definition,
);

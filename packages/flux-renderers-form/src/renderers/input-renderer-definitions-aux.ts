import type { Slot } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import {
  buttonGroupSelectSpecificContracts,
  checkboxGroupSpecificContracts,
  checkboxSpecificContracts,
  inputNumberSpecificContracts,
  radioGroupSpecificContracts,
} from './input-contracts.js';
import {
  FOCUS_CLEAR_CAPABILITY_CONTRACTS,
  FOCUS_ONLY_CAPABILITY_CONTRACTS,
} from './input-shared.js';
import { createFieldValidation, validateInputFieldSchema } from './input-field-validation.js';
import { formFieldContractSlots, formFieldContractGenericSlots } from '../field-utils.js';
import { CheckboxRenderer, RadioGroupRenderer, SwitchRenderer } from './input-choice-renderers.js';
import { CheckboxGroupRenderer } from './checkbox-group-renderer.js';
import { ButtonGroupSelectRenderer } from './button-group-select-renderer.js';
import { InputNumberRenderer } from './input-number-renderer.js';

export const inputAuxRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'checkbox',
      displayName: 'Checkbox',
      category: 'form',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldContractSlots,
        option: {
          key: 'option',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        trueValue: {
          key: 'trueValue',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        falseValue: {
          key: 'falseValue',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        shape: {
          key: 'shape',
          kind: 'prop',
          ...checkboxSpecificContracts.shape,
        },
        defaultValue: {
          key: 'defaultValue',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldContractGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      wrap: true,
    },
    CheckboxRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'switch',
      displayName: 'Switch',
      category: 'form',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldContractSlots,
        option: {
          key: 'option',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        trueValue: {
          key: 'trueValue',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        falseValue: {
          key: 'falseValue',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        defaultValue: {
          key: 'defaultValue',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldContractGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: FOCUS_ONLY_CAPABILITY_CONTRACTS,
      wrap: true,
    },
    SwitchRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'radio-group',
      displayName: 'Radio Group',
      category: 'form',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldContractSlots,
        options: {
          key: 'options',
          kind: 'prop',
          shape: { kind: 'unknown' },
          allowSource: true,
          sourceStateKey: 'optionsSourceState',
        },
        optionsSourceState: {
          key: 'optionsSourceState',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        dict: {
          key: 'dict',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        direction: {
          key: 'direction',
          kind: 'prop',
          ...radioGroupSpecificContracts.direction,
        },
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldContractGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: FOCUS_ONLY_CAPABILITY_CONTRACTS,
      wrap: true,
      // plan 460 B3: fieldset frame — a <label> wrapper forwards gap clicks to the first option.
      frameWrap: 'group',
    },
    RadioGroupRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'checkbox-group',
      displayName: 'Checkbox Group',
      category: 'form',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldContractSlots,
        options: {
          key: 'options',
          kind: 'prop',
          shape: { kind: 'unknown' },
          allowSource: true,
          sourceStateKey: 'optionsSourceState',
        },
        optionsSourceState: {
          key: 'optionsSourceState',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        dict: {
          key: 'dict',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        checkAll: {
          key: 'checkAll',
          kind: 'prop',
          ...checkboxGroupSpecificContracts.checkAll,
        },
        maxSelected: {
          key: 'maxSelected',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        minSelected: {
          key: 'minSelected',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        direction: {
          key: 'direction',
          kind: 'prop',
          ...checkboxGroupSpecificContracts.direction,
        },
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldContractGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: FOCUS_CLEAR_CAPABILITY_CONTRACTS,
      wrap: true,
      frameWrap: 'group', // plan 460 B3: same rationale as radio-group
    },
    CheckboxGroupRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'button-group-select',
      displayName: 'Button Group Select',
      category: 'form',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldContractSlots,
        options: {
          key: 'options',
          kind: 'prop',
          shape: { kind: 'unknown' },
          allowSource: true,
          sourceStateKey: 'optionsSourceState',
        },
        optionsSourceState: {
          key: 'optionsSourceState',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        multiple: {
          key: 'multiple',
          kind: 'prop',
          ...buttonGroupSelectSpecificContracts.multiple,
        },
        direction: {
          key: 'direction',
          kind: 'prop',
          ...buttonGroupSelectSpecificContracts.direction,
        },
        dict: {
          key: 'dict',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldContractGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: FOCUS_ONLY_CAPABILITY_CONTRACTS,
      wrap: true,
    },
    ButtonGroupSelectRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'input-number',
      displayName: 'Input Number',
      category: 'form',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldContractSlots,
        keyboard: {
          key: 'keyboard',
          kind: 'prop',
          ...inputNumberSpecificContracts.keyboard,
        },
        precision: {
          key: 'precision',
          kind: 'prop',
          ...inputNumberSpecificContracts.precision,
        },
        precisionMode: {
          key: 'precisionMode',
          kind: 'prop',
          ...inputNumberSpecificContracts.precisionMode,
        },
        placeholder: {
          key: 'placeholder',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        prefix: {
          key: 'prefix',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        suffix: {
          key: 'suffix',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        showStepper: {
          key: 'showStepper',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        inputMode: {
          key: 'inputMode',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        min: {
          key: 'min',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        max: {
          key: 'max',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        step: {
          key: 'step',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        defaultValue: {
          key: 'defaultValue',
          kind: 'prop',
          shape: { kind: 'unknown' },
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
          description: 'Clear the numeric value to undefined.',
        },
        {
          id: 'reset',
          displayName: 'Reset',
          description: 'Restore the numeric value to its initial value captured at mount.',
        },
        {
          id: 'focus',
          displayName: 'Focus',
          description: 'Focus the underlying number input element.',
        },
      ],
      wrap: true,
    },
    InputNumberRenderer,
  ),
];

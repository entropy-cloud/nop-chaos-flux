import type { RendererDefinition, SchemaFieldRule } from '@nop-chaos/flux-core';
import { InputDateRenderer } from './input-date-renderer.js';
import { InputDatetimeRenderer } from './input-datetime-renderer.js';
import { InputTimeRenderer } from './input-time-renderer.js';
import { DateRangeRenderer } from './date-range-renderer.js';
import { MonthPeriodRenderer, QuarterPeriodRenderer, YearPeriodRenderer } from './period-renderers.js';
import { formFieldRules } from '../field-utils.js';
import { createFieldValidation, createRangeFieldValidation, validateInputFieldSchema } from './input.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
export const dateFieldRules: SchemaFieldRule[] = [
  { key: 'valueFormat', kind: 'prop' },
  { key: 'displayFormat', kind: 'prop' },
  { key: 'utc', kind: 'prop', valueType: 'boolean' },
  { key: 'clearable', kind: 'prop', valueType: 'boolean' },
  { key: 'placeholder', kind: 'prop' },
  { key: 'minDate', kind: 'prop' },
  { key: 'maxDate', kind: 'prop' },
];

export const periodFieldRules: SchemaFieldRule[] = [
  { key: 'selectionMode', kind: 'prop' },
  { key: 'valueFormat', kind: 'prop' },
  { key: 'displayFormat', kind: 'prop' },
  { key: 'delimiter', kind: 'prop' },
  { key: 'clearable', kind: 'prop', valueType: 'boolean' },
  { key: 'placeholder', kind: 'prop' },
  { key: 'minDate', kind: 'prop' },
  { key: 'maxDate', kind: 'prop' },
  { key: 'shortcuts', kind: 'prop' },
];

const FOCUS_CAPABILITY_CONTRACTS = [
  {
    id: 'clear',
    displayName: 'Clear',
    description: 'Clear the date value to undefined.',
  },
  {
    id: 'focus',
    displayName: 'Focus',
    description: 'Focus the date picker trigger.',
  },
] as const;

export const dateRendererBindings: RendererBinding[] = [  bindComponent({
    type: 'input-date',
    displayName: 'Input Date',
    category: 'Date',
    sourcePackage: '@nop-chaos/flux-renderers-form',
    fields: [...formFieldRules, ...dateFieldRules],
    validation: createFieldValidation(),
    schemaValidator: validateInputFieldSchema,
    componentCapabilityContracts: FOCUS_CAPABILITY_CONTRACTS,
    wrap: true,
      }, InputDateRenderer),
  bindComponent({
    type: 'input-datetime',
    displayName: 'Input Datetime',
    category: 'Date',
    sourcePackage: '@nop-chaos/flux-renderers-form',
    fields: [
      ...formFieldRules,
      { key: 'valueFormat', kind: 'prop' },
      { key: 'displayFormat', kind: 'prop' },
      { key: 'timeFormat', kind: 'prop' },
      { key: 'utc', kind: 'prop', valueType: 'boolean' },
      { key: 'clearable', kind: 'prop', valueType: 'boolean' },
      { key: 'placeholder', kind: 'prop' },
      { key: 'minDate', kind: 'prop' },
      { key: 'maxDate', kind: 'prop' },
      { key: 'steppers', kind: 'prop', valueType: 'boolean' },
      { key: 'hourStep', kind: 'prop', valueType: 'number' },
      { key: 'minuteStep', kind: 'prop', valueType: 'number' },
    ],
    validation: createFieldValidation(),
    schemaValidator: validateInputFieldSchema,
    componentCapabilityContracts: FOCUS_CAPABILITY_CONTRACTS,
    wrap: true,
      }, InputDatetimeRenderer),
  bindComponent({
    type: 'input-time',
    displayName: 'Input Time',
    category: 'Date',
    sourcePackage: '@nop-chaos/flux-renderers-form',
    fields: [
      ...formFieldRules,
      { key: 'valueFormat', kind: 'prop' },
      { key: 'displayFormat', kind: 'prop' },
      { key: 'clearable', kind: 'prop', valueType: 'boolean' },
      { key: 'placeholder', kind: 'prop' },
      { key: 'minTime', kind: 'prop' },
      { key: 'maxTime', kind: 'prop' },
      { key: 'steppers', kind: 'prop', valueType: 'boolean' },
      { key: 'hourStep', kind: 'prop', valueType: 'number' },
      { key: 'minuteStep', kind: 'prop', valueType: 'number' },
    ],
    validation: createFieldValidation(),
    schemaValidator: validateInputFieldSchema,
    componentCapabilityContracts: FOCUS_CAPABILITY_CONTRACTS,
    wrap: true,
      }, InputTimeRenderer),
  bindComponent({
    type: 'date-range',
    displayName: 'Date Range',
    category: 'Date',
    sourcePackage: '@nop-chaos/flux-renderers-form',
    fields: [
      ...formFieldRules,
      { key: 'rangeKind', kind: 'prop' },
      { key: 'valueFormat', kind: 'prop' },
      { key: 'displayFormat', kind: 'prop' },
      { key: 'delimiter', kind: 'prop' },
      { key: 'utc', kind: 'prop', valueType: 'boolean' },
      { key: 'clearable', kind: 'prop', valueType: 'boolean' },
      { key: 'placeholder', kind: 'prop' },
      { key: 'minDate', kind: 'prop' },
      { key: 'maxDate', kind: 'prop' },
      { key: 'shortcuts', kind: 'prop' },
      { key: 'presets', kind: 'prop' },
    ],
    validation: createRangeFieldValidation(),
    schemaValidator: validateInputFieldSchema,
    componentCapabilityContracts: FOCUS_CAPABILITY_CONTRACTS,
    wrap: true,
      }, DateRangeRenderer),
  bindComponent({
    type: 'input-month',
    displayName: 'Input Month',
    category: 'Date',
    sourcePackage: '@nop-chaos/flux-renderers-form',
    fields: [...formFieldRules, ...periodFieldRules],
    validation: createFieldValidation(),
    schemaValidator: validateInputFieldSchema,
    componentCapabilityContracts: FOCUS_CAPABILITY_CONTRACTS,
    wrap: true,
      }, MonthPeriodRenderer),
  bindComponent({
    type: 'input-quarter',
    displayName: 'Input Quarter',
    category: 'Date',
    sourcePackage: '@nop-chaos/flux-renderers-form',
    fields: [...formFieldRules, ...periodFieldRules],
    validation: createFieldValidation(),
    schemaValidator: validateInputFieldSchema,
    componentCapabilityContracts: FOCUS_CAPABILITY_CONTRACTS,
    wrap: true,
      }, QuarterPeriodRenderer),
  bindComponent({
    type: 'input-year',
    displayName: 'Input Year',
    category: 'Date',
    sourcePackage: '@nop-chaos/flux-renderers-form',
    fields: [...formFieldRules, ...periodFieldRules],
    validation: createFieldValidation(),
    schemaValidator: validateInputFieldSchema,
    componentCapabilityContracts: FOCUS_CAPABILITY_CONTRACTS,
    wrap: true,
      }, YearPeriodRenderer),
];

export const dateRendererDefinitions: RendererDefinition[] = dateRendererBindings.map((binding) => binding.definition);

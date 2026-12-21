import type { RendererDefinition, Slot } from '@nop-chaos/flux-core';
import { InputDateRenderer } from './input-date-renderer.js';
import { InputDatetimeRenderer } from './input-datetime-renderer.js';
import { InputTimeRenderer } from './input-time-renderer.js';
import { DateRangeRenderer } from './date-range-renderer.js';
import {
  MonthPeriodRenderer,
  QuarterPeriodRenderer,
  YearPeriodRenderer,
} from './period-renderers.js';
import { formFieldSlots, formFieldGenericSlots } from '../field-utils.js';
import {
  createFieldValidation,
  createRangeFieldValidation,
  validateInputFieldSchema,
} from './input.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
export const dateFieldRules: Record<string, Slot> = {
  valueFormat: {
    key: 'valueFormat',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  displayFormat: {
    key: 'displayFormat',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  utc: {
    key: 'utc',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  clearable: {
    key: 'clearable',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  placeholder: {
    key: 'placeholder',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  minDate: {
    key: 'minDate',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  maxDate: {
    key: 'maxDate',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
};

export const periodFieldRules: Record<string, Slot> = {
  selectionMode: {
    key: 'selectionMode',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  valueFormat: {
    key: 'valueFormat',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  displayFormat: {
    key: 'displayFormat',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  delimiter: {
    key: 'delimiter',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  clearable: {
    key: 'clearable',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  placeholder: {
    key: 'placeholder',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  minDate: {
    key: 'minDate',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  maxDate: {
    key: 'maxDate',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  shortcuts: {
    key: 'shortcuts',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
};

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

export const dateRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      type: 'input-date',
      displayName: 'Input Date',
      category: 'Date',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldSlots,
        ...dateFieldRules,
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: FOCUS_CAPABILITY_CONTRACTS,
      wrap: true,
    },
    InputDateRenderer,
  ),
  bindComponent(
    {
      type: 'input-datetime',
      displayName: 'Input Datetime',
      category: 'Date',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldSlots,
        valueFormat: {
          key: 'valueFormat',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        displayFormat: {
          key: 'displayFormat',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        timeFormat: {
          key: 'timeFormat',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        utc: {
          key: 'utc',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        clearable: {
          key: 'clearable',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        placeholder: {
          key: 'placeholder',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        minDate: {
          key: 'minDate',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        maxDate: {
          key: 'maxDate',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        steppers: {
          key: 'steppers',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        hourStep: {
          key: 'hourStep',
          kind: 'prop',
          shape: { kind: 'number' },
        },
        minuteStep: {
          key: 'minuteStep',
          kind: 'prop',
          shape: { kind: 'number' },
        },
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: FOCUS_CAPABILITY_CONTRACTS,
      wrap: true,
    },
    InputDatetimeRenderer,
  ),
  bindComponent(
    {
      type: 'input-time',
      displayName: 'Input Time',
      category: 'Date',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldSlots,
        valueFormat: {
          key: 'valueFormat',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        displayFormat: {
          key: 'displayFormat',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        clearable: {
          key: 'clearable',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        placeholder: {
          key: 'placeholder',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        minTime: {
          key: 'minTime',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        maxTime: {
          key: 'maxTime',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        steppers: {
          key: 'steppers',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        hourStep: {
          key: 'hourStep',
          kind: 'prop',
          shape: { kind: 'number' },
        },
        minuteStep: {
          key: 'minuteStep',
          kind: 'prop',
          shape: { kind: 'number' },
        },
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: FOCUS_CAPABILITY_CONTRACTS,
      wrap: true,
    },
    InputTimeRenderer,
  ),
  bindComponent(
    {
      type: 'date-range',
      displayName: 'Date Range',
      category: 'Date',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldSlots,
        rangeKind: {
          key: 'rangeKind',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        valueFormat: {
          key: 'valueFormat',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        displayFormat: {
          key: 'displayFormat',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        delimiter: {
          key: 'delimiter',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        utc: {
          key: 'utc',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        clearable: {
          key: 'clearable',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        placeholder: {
          key: 'placeholder',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        minDate: {
          key: 'minDate',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        maxDate: {
          key: 'maxDate',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        shortcuts: {
          key: 'shortcuts',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        presets: {
          key: 'presets',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldGenericSlots,
      },
      validation: createRangeFieldValidation(),
      valueContract: {
        valueKind: 'range',
        emptyValue: [{ value: { kind: 'undefined' } }],
        cardinality: 'range',
        boundaryShape: 'delimited-string',
        normalize: { kind: 'range-swap', uses: ['valueFormat', 'utc'] },
      },
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: FOCUS_CAPABILITY_CONTRACTS,
      wrap: true,
    },
    DateRangeRenderer,
  ),
  bindComponent(
    {
      type: 'input-month',
      displayName: 'Input Month',
      category: 'Date',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldSlots,
        ...periodFieldRules,
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: FOCUS_CAPABILITY_CONTRACTS,
      wrap: true,
    },
    MonthPeriodRenderer,
  ),
  bindComponent(
    {
      type: 'input-quarter',
      displayName: 'Input Quarter',
      category: 'Date',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldSlots,
        ...periodFieldRules,
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: FOCUS_CAPABILITY_CONTRACTS,
      wrap: true,
    },
    QuarterPeriodRenderer,
  ),
  bindComponent(
    {
      type: 'input-year',
      displayName: 'Input Year',
      category: 'Date',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldSlots,
        ...periodFieldRules,
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: FOCUS_CAPABILITY_CONTRACTS,
      wrap: true,
    },
    YearPeriodRenderer,
  ),
];

export const dateRendererDefinitions: RendererDefinition[] = dateRendererBindings.map(
  (binding) => binding.definition,
);

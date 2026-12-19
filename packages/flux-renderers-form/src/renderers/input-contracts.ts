/**
 * Plan 462 (2026-08-23): extracted the inline prop-contract blocks
 * for `input.tsx` renderers into this sibling module so the parent
 * file stays under the 710-line lint ceiling. The companion
 * `formFieldContracts` shared record (readOnly / required / labelAlign)
 * lives in `field-utils/field-reading.tsx`; the per-input contracts
 * below are input-specific (select, checkbox, radio-group, etc.).
 *
 * RM-4 (plan 606): the former per-renderer contract records
 * (`...formFieldContracts`, `...selectSpecificContracts` spreads) are
 * absorbed into the renderers' `fields` entries — renderers reference
 * these records per key (`contract: selectSpecificContracts.multiple`).
 */
import type { SlotContractPair } from '@nop-chaos/flux-core';

export const selectSpecificContracts: Record<string, SlotContractPair> = {
  multiple: {
    shape: { kind: 'boolean' },
    authoring: { displayName: 'Multiple' },
  },
  searchable: {
    shape: { kind: 'boolean' },
    authoring: { displayName: 'Searchable' },
  },
  clearable: {
    shape: { kind: 'boolean' },
    authoring: { displayName: 'Clearable' },
  },
  virtual: {
    shape: { kind: 'boolean' },
    authoring: { displayName: 'Virtual' },
  },
  searchMergeMode: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'append' },
        { kind: 'literal', value: 'replace' },
      ],
    },
    authoring: {
      displayName: 'Search Merge Mode',
      editorType: 'select',
      defaultValue: 'append',
    },
  },
};

export const checkboxSpecificContracts: Record<string, SlotContractPair> = {
  shape: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'square' },
        { kind: 'literal', value: 'circle' },
      ],
    },
    authoring: {
      displayName: 'Shape',
      editorType: 'select',
      defaultValue: 'square',
    },
  },
};

export const radioGroupSpecificContracts: Record<string, SlotContractPair> = {
  direction: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'horizontal' },
        { kind: 'literal', value: 'vertical' },
      ],
    },
    authoring: {
      displayName: 'Direction',
      editorType: 'select',
      defaultValue: 'horizontal',
    },
  },
};

export const checkboxGroupSpecificContracts: Record<string, SlotContractPair> = {
  checkAll: {
    shape: { kind: 'boolean' },
    authoring: { displayName: 'Check All' },
  },
  direction: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'horizontal' },
        { kind: 'literal', value: 'vertical' },
      ],
    },
    authoring: {
      displayName: 'Direction',
      editorType: 'select',
      defaultValue: 'horizontal',
    },
  },
};

export const buttonGroupSelectSpecificContracts: Record<string, SlotContractPair> = {
  multiple: {
    shape: { kind: 'boolean' },
    authoring: { displayName: 'Multiple' },
  },
  direction: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'horizontal' },
        { kind: 'literal', value: 'vertical' },
      ],
    },
    authoring: {
      displayName: 'Direction',
      editorType: 'select',
      defaultValue: 'horizontal',
    },
  },
};

export const inputNumberSpecificContracts: Record<string, SlotContractPair> = {
  keyboard: {
    shape: { kind: 'boolean' },
    authoring: {
      displayName: 'Keyboard',
      description:
        'Arrow-key stepping. Default true; set false to disable ArrowUp/ArrowDown stepping in the input.',
      editorType: 'switch',
      defaultValue: true,
    },
  },
  precision: {
    shape: { kind: 'number' },
    authoring: {
      displayName: 'Precision',
      description: 'Number of decimal places to display.',
      editorType: 'number',
    },
  },
  precisionMode: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'round' },
        { kind: 'literal', value: 'truncate' },
        { kind: 'literal', value: 'ceil' },
        { kind: 'literal', value: 'floor' },
      ],
    },
    authoring: {
      displayName: 'Precision Mode',
      editorType: 'select',
      defaultValue: 'round',
    },
  },
};

export const sliderSpecificContracts: Record<string, SlotContractPair> = {
  min: {
    shape: { kind: 'number' },
    authoring: {
      displayName: 'Min',
      editorType: 'number',
      defaultValue: 0,
    },
  },
  max: {
    shape: { kind: 'number' },
    authoring: {
      displayName: 'Max',
      editorType: 'number',
      defaultValue: 100,
    },
  },
  step: {
    shape: { kind: 'number' },
    authoring: {
      displayName: 'Step',
      description: 'Drag increment; must be > 0 (falls back to 1).',
      editorType: 'number',
      defaultValue: 1,
    },
  },
};

export const ratingSpecificContracts: Record<string, SlotContractPair> = {
  count: {
    shape: { kind: 'number' },
    authoring: {
      displayName: 'Count',
      description: 'Star count (clamped to >= 1).',
      editorType: 'number',
      defaultValue: 5,
    },
  },
  allowHalf: {
    shape: { kind: 'boolean' },
    authoring: { displayName: 'Allow Half' },
  },
  allowClear: {
    shape: { kind: 'boolean' },
    authoring: { displayName: 'Allow Clear' },
  },
};

export const inputColorSpecificContracts: Record<string, SlotContractPair> = {
  valueFormat: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'hex' },
        { kind: 'literal', value: 'rgba' },
      ],
    },
    authoring: {
      displayName: 'Value Format',
      description: 'Commit format: hex (alpha dropped) or alpha-preserving string.',
      editorType: 'select',
      defaultValue: 'hex',
    },
  },
  presetColors: {
    shape: { kind: 'array', item: { kind: 'string' } },
    authoring: {
      displayName: 'Preset Colors',
      description: 'Preset swatches (hex/rgba strings) shown above the input.',
    },
  },
};

const orgSourceContract = (displayName: string, description: string): SlotContractPair => ({
  shape: { kind: 'schema-definition', fieldRules: {}, actionValue: true },
  authoring: { displayName, description },
});

export const orgSelectSpecificContracts: Record<string, SlotContractPair> = {
  multiple: {
    shape: { kind: 'boolean' },
    authoring: { displayName: 'Multiple' },
  },
  searchable: {
    shape: { kind: 'boolean' },
    authoring: { displayName: 'Searchable' },
  },
  searchMergeMode: {
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'append' },
        { kind: 'literal', value: 'replace' },
      ],
    },
    authoring: {
      displayName: 'Search Merge Mode',
      editorType: 'select',
      defaultValue: 'append',
    },
  },
  selectableTypes: {
    shape: { kind: 'array', item: { kind: 'string' } },
    authoring: {
      displayName: 'Selectable Types',
      description:
        'Node types that can be selected; untyped nodes are selectable. Others stay navigable only.',
    },
  },
  pageSize: {
    shape: { kind: 'number' },
    authoring: {
      displayName: 'Page Size',
      editorType: 'number',
      defaultValue: 50,
    },
  },
  sourceChildren: orgSourceContract(
    'Children Source',
    'Lazy-loads one level of children (ActionSchema). Scope vars: orgNodeId (root "")/orgDepth/orgPage/orgPageSize.',
  ),
  sourceSearch: orgSourceContract(
    'Search Source',
    'Flat keyword search (ActionSchema). Scope vars: searchQuery/orgPage/orgPageSize. NOTE: distinct from select `searchSource`.',
  ),
  sourceResolve: orgSourceContract(
    'Resolve Source',
    'Echo resolution (ActionSchema). Scope var: orgValues (array of ids). Returns full nodes for display.',
  ),
  extraParams: {
    shape: { kind: 'object', fields: {} },
    authoring: {
      displayName: 'Extra Params',
      description:
        'Injected into every request scope; string values are form-scope expressions. Keys override protocol vars.',
    },
  },
};

// input-city (plan 506) narrows the org family contract: search / multiple /
// searchable / searchMergeMode do not exist on the type (Omit in
// `InputCitySchema`). RM-4 (plan 606): the narrowed contract record is gone —
// input-city consumes the shared `orgSelectSpecificContracts` references
// through its filtered `inputCityFieldRules` (the narrowed keys are dropped
// from the fields list, so the authored-props contract face stays narrowed).

export const signatureSpecificContracts: Record<string, SlotContractPair> = {
  penColor: {
    shape: { kind: 'string' },
    authoring: {
      displayName: 'Pen Color',
      description: 'Stroke color (CSS color string).',
      defaultValue: '#1f2937',
    },
  },
  penWidth: {
    shape: { kind: 'number' },
    authoring: {
      displayName: 'Pen Width',
      editorType: 'number',
      description: 'Stroke width in CSS pixels (> 0, falls back to 2).',
      defaultValue: 2,
    },
  },
  height: {
    shape: { kind: 'number' },
    authoring: {
      displayName: 'Height',
      editorType: 'number',
      description: 'Canvas height in CSS pixels (> 0, falls back to 160).',
      defaultValue: 160,
    },
  },
  backgroundColor: {
    shape: { kind: 'string' },
    authoring: {
      displayName: 'Background',
      description: 'Canvas background rendered under the strokes and exported into the PNG.',
      defaultValue: '#ffffff',
    },
  },
  clearable: {
    shape: { kind: 'boolean' },
    authoring: { displayName: 'Clearable' },
  },
};

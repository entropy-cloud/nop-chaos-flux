import type { RendererDefinition, Slot } from '@nop-chaos/flux-core';
import { formFieldContractSlots, formFieldContractGenericSlots } from '../../field-utils.js';
import { createFieldValidation, validateInputFieldSchema } from '../input.js';
import { orgSelectSpecificContracts } from '../input-contracts.js';
import { UserSelectRenderer } from './user-select-renderer.js';
import { DepartmentSelectRenderer } from './department-select-renderer.js';
import { InputCityRenderer } from './region-renderer.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
/**
 * Missing-components L2.1 (plan 505): user-select / department-select —
 * the org-family pickers consuming `docs/architecture/org-data-source-protocol.md`.
 * Sibling definitions module (form-atoms precedent) so `renderers/input.tsx`
 * stays under the 700-line ceiling.
 */
const orgFieldRules: Record<string, Slot> = {
  options: {
    key: 'options',
    kind: 'prop',
    shape: { kind: 'unknown' },
  },
  sourceChildren: {
    key: 'sourceChildren',
    kind: 'prop',
    ...orgSelectSpecificContracts.sourceChildren,
  },
  sourceSearch: {
    key: 'sourceSearch',
    kind: 'prop',
    ...orgSelectSpecificContracts.sourceSearch,
  },
  sourceResolve: {
    key: 'sourceResolve',
    kind: 'prop',
    ...orgSelectSpecificContracts.sourceResolve,
  },
  multiple: {
    key: 'multiple',
    kind: 'prop',
    ...orgSelectSpecificContracts.multiple,
  },
  searchable: {
    key: 'searchable',
    kind: 'prop',
    ...orgSelectSpecificContracts.searchable,
  },
  clearable: {
    key: 'clearable',
    kind: 'prop',
    shape: { kind: 'boolean' },
  },
  searchMergeMode: {
    key: 'searchMergeMode',
    kind: 'prop',
    ...orgSelectSpecificContracts.searchMergeMode,
  },
  selectableTypes: {
    key: 'selectableTypes',
    kind: 'prop',
    ...orgSelectSpecificContracts.selectableTypes,
  },
  pageSize: {
    key: 'pageSize',
    kind: 'prop',
    ...orgSelectSpecificContracts.pageSize,
  },
  extraParams: {
    key: 'extraParams',
    kind: 'prop',
    ...orgSelectSpecificContracts.extraParams,
  },
};

// input-city (plan 506 closure r2 Major-2): the accepted-schema-keys face
// must match the narrowed type — the four OrgSelect-only keys are dropped so
// leftover props (e.g. after switching type from user-select) get unknown-
// property diagnostics instead of silently no-oping.
const inputCityFieldRules: Record<string, Slot> = Object.fromEntries(
  Object.entries(orgFieldRules).filter(
    ([key]) => !['sourceSearch', 'multiple', 'searchable', 'searchMergeMode'].includes(key),
  ),
);

const orgSelectCapabilityContracts = [
  {
    id: 'clear',
    displayName: 'Clear',
    description: 'Clear the selection (single-select to undefined, multi-select to []).',
  },
  {
    id: 'reset',
    displayName: 'Reset',
    description: 'Restore the picker value to its current bound value.',
  },
  {
    id: 'focus',
    displayName: 'Focus',
    description: 'Focus the org picker trigger element.',
  },
  {
    id: 'open',
    displayName: 'Open',
    description: 'Open the org picker panel.',
  },
] as const;

export const orgSelectRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'user-select',
      displayName: 'User Select',
      category: 'form',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldContractSlots,
        ...orgFieldRules,
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldContractGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: orgSelectCapabilityContracts,
      wrap: true,
    },
    UserSelectRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',
      type: 'department-select',
      displayName: 'Department Select',
      category: 'form',
      sourcePackage: '@nop-chaos/flux-renderers-form',
      slots: {
        ...formFieldContractSlots,
        ...orgFieldRules,
      } satisfies Record<string, Slot>,
      genericSlots: {
        ...formFieldContractGenericSlots,
      },
      validation: createFieldValidation(),
      schemaValidator: validateInputFieldSchema,
      componentCapabilityContracts: orgSelectCapabilityContracts,
      wrap: true,
    },
    DepartmentSelectRenderer,
  ),
];

export const orgSelectRendererDefinitions: RendererDefinition[] = orgSelectRendererBindings.map(
  (binding) => binding.definition,
);

/**
 * Missing-components L2.2 (plan 506): input-city — region cascade picker on
 * the shared org data surface (protocol §3: every level selectable by
 * default; orgDepth = province 0 / city 1 / district 2).
 */
export const inputCityRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',
  type: 'input-city',
  displayName: 'Input City',
  category: 'form',
  sourcePackage: '@nop-chaos/flux-renderers-form',
  validation: createFieldValidation(),
  schemaValidator: validateInputFieldSchema,
  componentCapabilityContracts: orgSelectCapabilityContracts,
  slots: {
    ...formFieldContractSlots,
    ...inputCityFieldRules,
  } satisfies Record<string, Slot>,
  genericSlots: {
    ...formFieldContractGenericSlots,
  },
  wrap: true,
};

export const inputCityRendererBinding: RendererBinding = bindComponent(
  inputCityRendererDefinition,
  InputCityRenderer,
);

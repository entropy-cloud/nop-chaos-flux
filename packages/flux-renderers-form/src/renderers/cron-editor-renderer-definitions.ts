import type { RendererDefinition, Slot } from '@nop-chaos/flux-core';
import { formFieldContractSlots, formFieldContractGenericSlots } from '../field-utils.js';
import { createFieldValidation } from './input.js';
import { validateCronEditorSchema } from './cron-editor-schema-validator.js';
import { CronEditorRenderer } from './cron-editor-renderer.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
/**
 * cron-editor（cron 轨道 C5/C6，plan 540/541）：定时计划编辑字段。contract
 * 实挂全部七个 prop：v1 四 prop（mode/showPreview/previewCount/clearable）+ C6
 * 区块三 prop（showRepeat/showRange/presets，array shape 契约见 presets 项）。
 * （RM-4 plan 606：原 propContracts 记录逐键吸收进 fields contract。）
 */
const cronFieldRules: Record<string, Slot> = {
  mode: {
    key: 'mode',
    kind: 'prop',
    shape: {
      kind: 'union',
      anyOf: [
        { kind: 'literal', value: 'visual' },
        { kind: 'literal', value: 'text' },
      ],
    },
    authoring: {
      displayName: 'Mode',
      description: 'Editor mode: visual (segment editor) or text (raw expression).',
      editorType: 'select',
      defaultValue: 'visual',
    },
  },
  showPreview: {
    key: 'showPreview',
    kind: 'prop',
    shape: { kind: 'boolean' },
    authoring: {
      displayName: 'Show Preview',
      description: 'Show the next-fire preview list.',
      editorType: 'switch',
      defaultValue: true,
    },
  },
  previewCount: {
    key: 'previewCount',
    kind: 'prop',
    shape: { kind: 'number' },
    authoring: {
      displayName: 'Preview Count',
      description: 'Number of preview entries (clamped to 1-20, default 5).',
      editorType: 'number',
      defaultValue: 5,
    },
  },
  clearable: {
    key: 'clearable',
    kind: 'prop',
    shape: { kind: 'boolean' },
    authoring: {
      displayName: 'Clearable',
      description: 'Show the clear affordance.',
      editorType: 'switch',
    },
  },
  showRepeat: {
    key: 'showRepeat',
    kind: 'prop',
    shape: { kind: 'boolean' },
    authoring: {
      displayName: 'Show Repeat',
      description: 'Show the repeat (every N days/weeks + anchor) block.',
      editorType: 'switch',
      defaultValue: true,
    },
  },
  showRange: {
    key: 'showRange',
    kind: 'prop',
    shape: { kind: 'boolean' },
    authoring: {
      displayName: 'Show Range',
      description: 'Show the range (start/end/count) block.',
      editorType: 'switch',
      defaultValue: true,
    },
  },
  presets: {
    key: 'presets',
    kind: 'prop',
    shape: {
      kind: 'array',
      item: {
        kind: 'object',
        fields: {
          label: { kind: 'string' },
          value: { kind: 'record', value: { kind: 'unknown' } },
        },
      },
    },
    authoring: {
      displayName: 'Presets',
      description: 'Preset schedule values; overrides the built-in list.',
    },
  },
};

export const cronEditorRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'cron-editor',
  sourcePackage: '@nop-chaos/flux-renderers-form',
  slots: {
    ...formFieldContractSlots,
    ...cronFieldRules,
  } satisfies Record<string, Slot>,
  genericSlots: {
    ...formFieldContractGenericSlots,
  },
  validation: createFieldValidation(),
  schemaValidator: validateCronEditorSchema,
  componentCapabilityContracts: [
    {
      id: 'clear',
      displayName: 'Clear',
      description: 'Clear the schedule value (commit undefined).',
    },
    {
      id: 'reset',
      displayName: 'Reset',
      description: 'Restore the field value to its current bound value.',
    },
    {
      id: 'focus',
      displayName: 'Focus',
      description: 'Focus the primary input of the current mode.',
    },
  ],
  wrap: true,
};

export const cronEditorRendererBinding: RendererBinding = bindComponent(
  cronEditorRendererDefinition,
  CronEditorRenderer,
);

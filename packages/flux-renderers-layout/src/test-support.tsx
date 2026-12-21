import type { RendererEnv } from '@nop-chaos/flux-core';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import {
  createDefaultEnv,
  createSchemaRenderer,
  toRendererBindings,
  type RendererBindingInput,
} from '@nop-chaos/flux-react';
export type { RendererBindingInput } from '@nop-chaos/flux-react';
import React from 'react';

// Plan 594 (CX-15): hand-written env stub → shared createDefaultEnv.
const wizardStepsShape = {
  kind: 'array' as const,
  item: {
    kind: 'schema-definition' as const,
    fieldRules: {
      title: {
        kind: 'region' as const,
        regionKey: 'titleRegionKey',
        params: ['step', 'index', 'key'],
        isolate: false,
      },
      description: {
        kind: 'region' as const,
        regionKey: 'descriptionRegionKey',
        params: ['step', 'index', 'key'],
        isolate: false,
      },
      body: {
        kind: 'region' as const,
        regionKey: 'bodyRegionKey',
        params: ['step', 'index', 'key'],
        isolate: false,
      },
      actions: {
        kind: 'region' as const,
        regionKey: 'actionsRegionKey',
        params: ['step', 'index', 'key'],
        isolate: false,
      },
      disabled: 'literal' as const,
      beforeEnter: 'event' as const,
      beforeLeave: 'event' as const,
    },
  },
};

const gridItemsShape = {
  kind: 'array' as const,
  item: {
    kind: 'schema-definition' as const,
    fieldRules: {
      body: {
        kind: 'region' as const,
        regionKey: 'bodyRegionKey',
        params: ['item', 'index', 'key'],
        isolate: false,
      },
    },
  },
};

const collapseItemsShape = {
  kind: 'array' as const,
  item: {
    kind: 'schema-definition' as const,
    fieldRules: {
      title: {
        kind: 'region' as const,
        regionKey: 'titleRegionKey',
        params: ['item', 'index', 'key'],
        isolate: false,
      },
      body: {
        kind: 'region' as const,
        regionKey: 'bodyRegionKey',
        params: ['item', 'index', 'key'],
        isolate: false,
      },
      leading: {
        kind: 'region' as const,
        regionKey: 'leadingRegionKey',
        params: ['item', 'index', 'key'],
        isolate: false,
      },
      count: 'prop' as const,
      tone: 'literal' as const,
      disabled: 'literal' as const,
    },
  },
};

const responsiveVariantsShape = {
  kind: 'array' as const,
  item: {
    kind: 'schema-definition' as const,
    fieldRules: {
      key: 'literal' as const,
      min: 'literal' as const,
      max: 'literal' as const,
      body: {
        kind: 'region' as const,
        regionKey: 'bodyRegionKey',
        params: ['variant', 'index', 'key'],
        isolate: false,
      },
    },
  },
};

const env: RendererEnv = createDefaultEnv();

export const pageRenderer: RendererBindingInput = {
  type: 'page',
  component: (props) => <section>{props.regions.body?.render() as React.ReactNode}</section>,
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
};

export const textRenderer: RendererBindingInput = {
  type: 'text',
  component: (props) => <span>{String(props.props.text ?? '')}</span>,
};

export const buttonRenderer: RendererBindingInput = {
  type: 'button',
  component: (props) => (
    <button
      type="button"
      data-testid={props.meta.testid ?? undefined}
      onClick={() => void props.events.onClick?.()}
    >
      {String(props.props.label ?? 'Button')}
    </button>
  ),
  slots: {
    onClick: {
      key: 'onClick',
      kind: 'event',
    },
  },
};

export const inlineLayoutTestDefinitions: RendererBindingInput[] = [
  {
    unknownPropPolicy: 'closed',

    type: 'wizard',
    displayName: 'Wizard',
    category: 'layout',
    sourcePackage: '@nop-chaos/flux-renderers-layout',
    component: WizardRendererForTest,
    slots: {
      steps: {
        key: 'steps',
        kind: 'prop',
        shape: wizardStepsShape,
        authoring: { displayName: 'Steps' },
      },
      value: {
        key: 'value',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      defaultValue: {
        key: 'defaultValue',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      statusPath: {
        key: 'statusPath',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      mode: {
        key: 'mode',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      linear: {
        key: 'linear',
        kind: 'prop',
        shape: { kind: 'boolean' },
      },
      allowStepJump: {
        key: 'allowStepJump',
        kind: 'prop',
        shape: { kind: 'boolean' },
      },
      mountOnEnter: {
        key: 'mountOnEnter',
        kind: 'prop',
        shape: { kind: 'boolean' },
      },
      unmountOnExit: {
        key: 'unmountOnExit',
        kind: 'prop',
        shape: { kind: 'boolean' },
      },
      actionFinishLabel: {
        key: 'actionFinishLabel',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      actionNextLabel: {
        key: 'actionNextLabel',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      actionPrevLabel: {
        key: 'actionPrevLabel',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      onChange: {
        key: 'onChange',
        kind: 'event',
      },
      onStepCommit: {
        key: 'onStepCommit',
        kind: 'event',
      },
      onComplete: {
        key: 'onComplete',
        kind: 'event',
      },
      onStepError: {
        key: 'onStepError',
        kind: 'event',
      },
    },
  },
  {
    unknownPropPolicy: 'closed',

    type: 'grid',
    displayName: 'Grid',
    category: 'layout',
    sourcePackage: '@nop-chaos/flux-renderers-layout',
    component: GridRendererForTest,
    slots: {
      items: {
        key: 'items',
        kind: 'prop',
        shape: gridItemsShape,
        authoring: { displayName: 'Items' },
      },
      columns: {
        key: 'columns',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      responsiveColumns: {
        key: 'responsiveColumns',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      gap: {
        key: 'gap',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      autoFlow: {
        key: 'autoFlow',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      alignItems: {
        key: 'alignItems',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      justifyItems: {
        key: 'justifyItems',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
    },
  },
  {
    unknownPropPolicy: 'closed',

    type: 'collapse',
    displayName: 'Collapse',
    category: 'layout',
    sourcePackage: '@nop-chaos/flux-renderers-layout',
    component: CollapseRendererForTest,
    slots: {
      items: {
        key: 'items',
        kind: 'prop',
        shape: collapseItemsShape,
        authoring: { displayName: 'Items' },
      },
      value: {
        key: 'value',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      defaultValue: {
        key: 'defaultValue',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      valueOwnership: {
        key: 'valueOwnership',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      valueStatePath: {
        key: 'valueStatePath',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      multiple: {
        key: 'multiple',
        kind: 'prop',
        shape: { kind: 'boolean' },
      },
      collapsible: {
        key: 'collapsible',
        kind: 'prop',
        shape: { kind: 'boolean' },
      },
      onChange: {
        key: 'onChange',
        kind: 'event',
      },
    },
  },
  {
    unknownPropPolicy: 'closed',

    type: 'responsive',
    displayName: 'Responsive',
    category: 'layout',
    sourcePackage: '@nop-chaos/flux-renderers-layout',
    component: ResponsiveRendererForTest,
    slots: {
      variants: {
        key: 'variants',
        kind: 'prop',
        shape: responsiveVariantsShape,
        authoring: { displayName: 'Variants' },
      },
    },
  },
  {
    type: 'button-group',
    displayName: 'Button Group',
    category: 'layout',
    sourcePackage: '@nop-chaos/flux-renderers-layout',
    component: ButtonGroupRendererForTest,
    slots: {
      items: {
        key: 'items',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      orientation: {
        key: 'orientation',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      variant: {
        key: 'variant',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      size: {
        key: 'size',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      selectionMode: {
        key: 'selectionMode',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      value: {
        key: 'value',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      defaultValue: {
        key: 'defaultValue',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      onChange: {
        key: 'onChange',
        kind: 'event',
      },
    },
  },
  {
    type: 'dropdown-button',
    displayName: 'Dropdown Button',
    category: 'layout',
    sourcePackage: '@nop-chaos/flux-renderers-layout',
    component: DropdownButtonRendererForTest,
    slots: {
      icon: {
        key: 'icon',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      variant: {
        key: 'variant',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      size: {
        key: 'size',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      items: {
        key: 'items',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      trigger: {
        key: 'trigger',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      side: {
        key: 'side',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      align: {
        key: 'align',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      sideOffset: {
        key: 'sideOffset',
        kind: 'prop',
        shape: { kind: 'number' },
      },
      split: {
        key: 'split',
        kind: 'prop',
        shape: { kind: 'boolean' },
      },
      mainAction: {
        key: 'mainAction',
        kind: 'event',
      },
    },
    genericSlots: {
      label: {
        key: 'label',
        kind: 'region',
        regionKey: 'label',
        valueFallback: true,
      },
      disabled: {
        key: 'disabled',
        kind: 'prop',
        shape: { kind: 'boolean' },
      },
    },
  },
  {
    type: 'steps',
    displayName: 'Steps',
    category: 'layout',
    sourcePackage: '@nop-chaos/flux-renderers-layout',
    component: StepsRendererForTest,
    slots: {
      items: {
        key: 'items',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      value: {
        key: 'value',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      defaultValue: {
        key: 'defaultValue',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      valueOwnership: {
        key: 'valueOwnership',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      valueStatePath: {
        key: 'valueStatePath',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      orientation: {
        key: 'orientation',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      onChange: {
        key: 'onChange',
        kind: 'event',
      },
    },
  },
  {
    type: 'timeline',
    displayName: 'Timeline',
    category: 'layout',
    sourcePackage: '@nop-chaos/flux-renderers-layout',
    component: TimelineRendererForTest,
    slots: {
      items: {
        key: 'items',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      value: {
        key: 'value',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      defaultValue: {
        key: 'defaultValue',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      valueOwnership: {
        key: 'valueOwnership',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      valueStatePath: {
        key: 'valueStatePath',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      mode: {
        key: 'mode',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      orientation: {
        key: 'orientation',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      reverse: {
        key: 'reverse',
        kind: 'prop',
        shape: { kind: 'boolean' },
      },
      onChange: {
        key: 'onChange',
        kind: 'event',
      },
    },
  },
];

export function createLayoutSchemaRenderer(extra: RendererBindingInput[] = []) {
  return createSchemaRenderer(
    toRendererBindings([
      pageRenderer,
      textRenderer,
      buttonRenderer,
      ...extra,
      // Inline minimal layout definitions to avoid import cycle with the package entry.
      ...inlineLayoutTestDefinitions,
    ]),
  );
}

import { GridRenderer as GridRendererForTest } from './grid-renderer.js';
import { CollapseRenderer as CollapseRendererForTest } from './collapse-renderer.js';
import { ButtonGroupRenderer as ButtonGroupRendererForTest } from './button-group-renderer.js';
import { DropdownButtonRenderer as DropdownButtonRendererForTest } from './dropdown-button-renderer.js';
import { WizardRenderer as WizardRendererForTest } from './wizard-renderer.js';
import { StepsRenderer as StepsRendererForTest } from './steps-renderer.js';
import { TimelineRenderer as TimelineRendererForTest } from './timeline-renderer.js';
import { ResponsiveRenderer as ResponsiveRendererForTest } from './responsive-renderer.js';









export { env };
export const formulaCompiler = createFormulaCompiler();

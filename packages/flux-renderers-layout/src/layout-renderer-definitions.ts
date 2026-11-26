import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { GridRenderer } from './grid-renderer.js';
import { CollapseRenderer } from './collapse-renderer.js';
import { ButtonGroupRenderer } from './button-group-renderer.js';
import { DropdownButtonRenderer } from './dropdown-button-renderer.js';
import { ResponsiveRenderer } from './responsive-renderer.js';
import { stepsRendererBinding, timelineRendererBinding } from './process-display-definitions.js';
import { wizardRendererBinding } from './wizard-renderer-definition.js';
import { resizableRendererBinding } from './resizable-renderer-definition.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { ResponsiveSchema } from './schemas.js';
import type { DropdownButtonSchema } from './schemas.js';
import type { ButtonGroupSchema } from './schemas.js';
import type { CollapseSchema } from './schemas.js';
import type { GridSchema } from './schemas.js';
export const layoutRendererBindings: RendererBinding[] = [
  wizardRendererBinding,
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'grid',
      displayName: 'Grid',
      category: 'layout',
      sourcePackage: '@nop-chaos/flux-renderers-layout',
      slots: {
        items: {
          key: 'items',
          kind: 'prop',
          shape: {
            kind: 'array',
            item: {
              kind: 'schema-definition',
              fieldRules: {
                body: {
                  kind: 'region',
                  regionKey: 'bodyRegionKey',
                  params: ['item', 'index', 'key'],
                  isolate: false,
                },
              },
            },
          },
          authoring: {
            displayName: 'Items',
            description:
              'Grid item collection. Each item carries a body region plus optional colSpan/rowSpan.',
            editorType: 'object-array',
          },
        },
        columns: {
          key: 'columns',
          kind: 'prop',
          shape: { kind: 'union', anyOf: [{ kind: 'number' }, { kind: 'string' }] },
          authoring: {
            displayName: 'Columns',
            description:
              'Number of columns (→ repeat(N, minmax(0,1fr))) or raw CSS grid-template-columns string.',
            editorType: 'expression',
          },
        },
        responsiveColumns: {
          key: 'responsiveColumns',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        gap: {
          key: 'gap',
          kind: 'prop',
          shape: { kind: 'union', anyOf: [{ kind: 'number' }, { kind: 'string' }] },
          authoring: {
            displayName: 'Gap',
            description: 'Gap between grid items (number → px, string → raw CSS).',
            editorType: 'expression',
          },
        },
        autoFlow: {
          key: 'autoFlow',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'row' },
              { kind: 'literal', value: 'column' },
              { kind: 'literal', value: 'dense' },
              { kind: 'literal', value: 'row dense' },
              { kind: 'literal', value: 'column dense' },
            ],
          },
          authoring: {
            displayName: 'Auto Flow',
            editorType: 'select',
          },
        },
        alignItems: {
          key: 'alignItems',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'start' },
              { kind: 'literal', value: 'end' },
              { kind: 'literal', value: 'center' },
              { kind: 'literal', value: 'stretch' },
            ],
          },
          authoring: {
            displayName: 'Align Items',
            editorType: 'select',
          },
        },
        justifyItems: {
          key: 'justifyItems',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'start' },
              { kind: 'literal', value: 'end' },
              { kind: 'literal', value: 'center' },
              { kind: 'literal', value: 'stretch' },
            ],
          },
          authoring: {
            displayName: 'Justify Items',
            editorType: 'select',
          },
        },
      } satisfies Record<SlotKey<GridSchema>, Slot>,
    },
    GridRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'collapse',
      displayName: 'Collapse',
      category: 'layout',
      sourcePackage: '@nop-chaos/flux-renderers-layout',
      slots: {
        items: {
          key: 'items',
          kind: 'prop',
          shape: {
            kind: 'array',
            item: {
              kind: 'schema-definition',
              fieldRules: {
                title: {
                  kind: 'region',
                  regionKey: 'titleRegionKey',
                  params: ['item', 'index', 'key'],
                  isolate: false,
                },
                body: {
                  kind: 'region',
                  regionKey: 'bodyRegionKey',
                  params: ['item', 'index', 'key'],
                  isolate: false,
                },
                leading: {
                  kind: 'region',
                  regionKey: 'leadingRegionKey',
                  params: ['item', 'index', 'key'],
                  isolate: false,
                },
                count: 'prop',
                tone: 'literal',
                disabled: 'literal',
              },
            },
          },
          authoring: {
            displayName: 'Items',
            description:
              'Collapse panel collection. Each item carries title + body + leading regions plus key/tone/count/disabled flags.',
            editorType: 'object-array',
          },
        },
        value: {
          key: 'value',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'Value',
            description:
              'Currently expanded key(s): single key when multiple=false, array of keys when multiple=true.',
            editorType: 'expression',
          },
        },
        defaultValue: {
          key: 'defaultValue',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'Default Value',
            description: 'Initial expanded value when value is not provided.',
            editorType: 'expression',
          },
        },
        valueOwnership: {
          key: 'valueOwnership',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'local' },
              { kind: 'literal', value: 'controlled' },
              { kind: 'literal', value: 'scope' },
            ],
          },
          authoring: {
            displayName: 'Value Ownership',
            editorType: 'select',
            defaultValue: 'local',
          },
        },
        valueStatePath: {
          key: 'valueStatePath',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Value State Path',
            description: 'Scope path publishing the writable expand-state value (scope ownership).',
            editorType: 'expression',
          },
        },
        multiple: {
          key: 'multiple',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Multiple',
            description: 'Allow multiple panels open simultaneously (default true).',
            editorType: 'switch',
            defaultValue: true,
          },
        },
        collapsible: {
          key: 'collapsible',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Collapsible',
            description: 'Whether each panel can re-collapse itself (default true).',
            editorType: 'switch',
            defaultValue: true,
          },
        },
        onChange: {
          key: 'onChange',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              value: { kind: 'unknown' },
              expandedKeys: { kind: 'array', item: { kind: 'string' } },
              multiple: { kind: 'boolean' },
            },
          },
          authoring: {
            displayName: 'On Change',
            description:
              'Dispatched when expand state changes. Payload: { value, expandedKeys, multiple }. value is a single key or null when multiple=false, an array when multiple=true.',
          },
        },
      } satisfies Record<SlotKey<CollapseSchema>, Slot>,
    },
    CollapseRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'button-group',
      displayName: 'Button Group',
      category: 'layout',
      sourcePackage: '@nop-chaos/flux-renderers-layout',
      slots: {
        items: {
          key: 'items',
          kind: 'prop',
          shape: {
            kind: 'array',
            item: {
              kind: 'schema-definition',
              fieldRules: {
                key: 'prop',
                label: 'prop',
                action: 'event',
                variant: 'prop',
                disabled: 'prop',
              },
            },
          },
          authoring: {
            displayName: 'Items',
            description:
              'Button item collection. Each item: { label, action, variant, disabled }. action is an event field (template-preserved at compile time).',
            editorType: 'object-array',
          },
        },
        orientation: {
          key: 'orientation',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'horizontal' },
              { kind: 'literal', value: 'vertical' },
            ],
          },
          authoring: {
            displayName: 'Orientation',
            editorType: 'select',
            defaultValue: 'horizontal',
          },
        },
        variant: {
          key: 'variant',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'default' },
              { kind: 'literal', value: 'outline' },
              { kind: 'literal', value: 'secondary' },
              { kind: 'literal', value: 'ghost' },
              { kind: 'literal', value: 'destructive' },
              { kind: 'literal', value: 'link' },
            ],
          },
          authoring: {
            displayName: 'Variant',
            editorType: 'select',
            defaultValue: 'outline',
          },
        },
        size: {
          key: 'size',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'default' },
              { kind: 'literal', value: 'xs' },
              { kind: 'literal', value: 'sm' },
              { kind: 'literal', value: 'lg' },
            ],
          },
          authoring: {
            displayName: 'Size',
            editorType: 'select',
            defaultValue: 'default',
          },
        },
        selectionMode: {
          key: 'selectionMode',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'none' },
              { kind: 'literal', value: 'single' },
              { kind: 'literal', value: 'multiple' },
            ],
          },
          authoring: {
            displayName: 'Selection Mode',
            description:
              'none = pure action buttons; single/multiple = toggle-like local controlled selection with onChange.',
            editorType: 'select',
            defaultValue: 'none',
          },
        },
        value: {
          key: 'value',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'Value',
            description:
              'Initial selected key(s) — seed only. Selection is local controlled state and is NOT reactive to runtime value changes.',
            editorType: 'expression',
          },
        },
        defaultValue: {
          key: 'defaultValue',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'Default Value',
            description:
              'Initial selected value when value is not provided. Seed only (non-reactive).',
            editorType: 'expression',
          },
        },
        onChange: {
          key: 'onChange',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              value: { kind: 'unknown' },
              selectedKeys: { kind: 'array', item: { kind: 'string' } },
              selectionMode: { kind: 'string' },
            },
          },
          authoring: {
            displayName: 'On Change',
            description:
              'Dispatched when selection changes (selectionMode ≠ none). Payload: { value, selectedKeys, selectionMode }.',
          },
        },
      } satisfies Record<SlotKey<ButtonGroupSchema>, Slot>,
    },
    ButtonGroupRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'dropdown-button',
      displayName: 'Dropdown Button',
      category: 'layout',
      sourcePackage: '@nop-chaos/flux-renderers-layout',
      slots: {
        icon: {
          key: 'icon',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Icon',
            description: 'Lucide icon name for the main button.',
            editorType: 'expression',
          },
        },
        variant: {
          key: 'variant',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'default' },
              { kind: 'literal', value: 'outline' },
              { kind: 'literal', value: 'secondary' },
              { kind: 'literal', value: 'ghost' },
              { kind: 'literal', value: 'destructive' },
              { kind: 'literal', value: 'link' },
            ],
          },
          authoring: {
            displayName: 'Variant',
            editorType: 'select',
            defaultValue: 'default',
          },
        },
        size: {
          key: 'size',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'default' },
              { kind: 'literal', value: 'xs' },
              { kind: 'literal', value: 'sm' },
              { kind: 'literal', value: 'lg' },
            ],
          },
          authoring: {
            displayName: 'Size',
            editorType: 'select',
            defaultValue: 'default',
          },
        },
        items: {
          key: 'items',
          kind: 'prop',
          shape: {
            kind: 'array',
            item: {
              kind: 'schema-definition',
              fieldRules: {
                label: 'prop',
                action: 'event',
                onClick: 'event',
                disabled: 'prop',
                destructive: 'prop',
                key: 'prop',
              },
            },
          },
          authoring: {
            displayName: 'Items',
            description:
              'Menu item collection. Each item: { label, action/onClick, disabled, destructive }. action/onClick are event fields (template-preserved at compile time).',
            editorType: 'object-array',
          },
        },
        trigger: {
          key: 'trigger',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'click' },
              { kind: 'literal', value: 'hover' },
            ],
          },
          authoring: {
            displayName: 'Trigger',
            editorType: 'select',
            defaultValue: 'click',
          },
        },
        side: {
          key: 'side',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'top' },
              { kind: 'literal', value: 'bottom' },
              { kind: 'literal', value: 'left' },
              { kind: 'literal', value: 'right' },
            ],
          },
          authoring: {
            displayName: 'Side',
            description: 'Preferred menu placement side; auto-flips when cramped.',
            editorType: 'select',
            defaultValue: 'bottom',
          },
        },
        align: {
          key: 'align',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'start' },
              { kind: 'literal', value: 'center' },
              { kind: 'literal', value: 'end' },
            ],
          },
          authoring: {
            displayName: 'Align',
            editorType: 'select',
            defaultValue: 'start',
          },
        },
        sideOffset: {
          key: 'sideOffset',
          kind: 'prop',
          shape: { kind: 'number' },
          authoring: {
            displayName: 'Side Offset',
            editorType: 'number',
            defaultValue: 4,
          },
        },
        split: {
          key: 'split',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Split',
            description:
              'Split mode: main segment dispatches mainAction, caret segment opens the menu. Defaults to false (merged single-trigger).',
            editorType: 'switch',
            defaultValue: false,
          },
        },
        mainAction: {
          key: 'mainAction',
          kind: 'event',
          authoring: {
            displayName: 'Main Action',
            description:
              'Action dispatched by the main segment in split mode (split: true). Absent → main segment opens the menu.',
          },
        },
      } satisfies Record<SlotKey<DropdownButtonSchema>, Slot>,
      genericSlots: {
        label: {
          key: 'label',
          kind: 'region',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'Label',
            description: 'Main button label (value-or-region).',
            editorType: 'expression',
          },
          regionKey: 'label',
          valueFallback: true,
        },
        disabled: {
          key: 'disabled',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Disabled',
            editorType: 'switch',
            defaultValue: false,
          },
        },
      },
    },
    DropdownButtonRenderer,
  ),
  stepsRendererBinding,
  timelineRendererBinding,
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'responsive',
      displayName: 'Responsive',
      category: 'layout',
      sourcePackage: '@nop-chaos/flux-renderers-layout',
      slots: {
        variants: {
          key: 'variants',
          kind: 'prop',
          shape: {
            kind: 'array',
            item: {
              kind: 'schema-definition',
              fieldRules: {
                key: 'literal',
                min: 'literal',
                max: 'literal',
                body: {
                  kind: 'region',
                  regionKey: 'bodyRegionKey',
                  params: ['variant', 'index', 'key'],
                  isolate: false,
                },
              },
            },
          },
          authoring: {
            displayName: 'Variants',
            description:
              'Structural responsive variants. First variant whose min/max bounds match wins; otherwise the first variant without bounds (default tree) renders.',
            editorType: 'object-array',
          },
        },
      } satisfies Record<SlotKey<ResponsiveSchema>, Slot>,
    },
    ResponsiveRenderer,
  ),
  resizableRendererBinding,
];

export const layoutRendererDefinitions: RendererDefinition[] = layoutRendererBindings.map(
  (binding) => binding.definition,
);

import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { DropdownButtonRenderer } from '../dropdown-button-renderer.js';
import type { DropdownButtonSchema } from '../schemas.js';

const dropdownButtonRendererDefinition =     {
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
                visible: {
                  kind: 'prop',
                  shape: { kind: 'union', anyOf: [{ kind: 'boolean' }, { kind: 'string' }] },
                },
              },
            },
          },
          authoring: {
            displayName: 'Items',
            description:
              'Menu item collection. Each item: { label, action/onClick, disabled, destructive, visible }. action/onClick are event fields (template-preserved at compile time); visible is a static boolean or `${...}` expression evaluated at render time.',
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
    } satisfies RendererDefinition<DropdownButtonSchema>;

export const dropdownButtonRendererBinding: RendererBinding = bindComponent(
  dropdownButtonRendererDefinition,
  DropdownButtonRenderer,
);

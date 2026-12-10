import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { ButtonGroupRenderer } from '../button-group-renderer.js';
import type { ButtonGroupSchema } from '../schemas.js';

const buttonGroupRendererDefinition =     {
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
    } satisfies RendererDefinition<ButtonGroupSchema>;

export const buttonGroupRendererBinding: RendererBinding = bindComponent(
  buttonGroupRendererDefinition,
  ButtonGroupRenderer,
);

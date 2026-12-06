import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import { ButtonRenderer } from '../button.js';
import type { ButtonSchema } from '../schemas.js';


const buttonRendererDefinition =     {
      unknownPropPolicy: 'closed',

      type: 'button',
      displayName: 'Button',
      category: 'actions',
      sourcePackage: '@nop-chaos/flux-renderers-basic',
      defaultSchema: { type: 'button', label: 'Button' },
      rendererClass: 'instance-renderer',
      rendererTraits: ['trigger'],
      componentCapabilityContracts: [
        {
          id: 'focus',
          displayName: 'Focus',
          description: 'Focus the button element.',
        },
      ],
      slots: {
        variant: {
          key: 'variant',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'default' },
              { kind: 'literal', value: 'primary' },
              { kind: 'literal', value: 'destructive' },
              { kind: 'literal', value: 'outline' },
              { kind: 'literal', value: 'secondary' },
              { kind: 'literal', value: 'ghost' },
              { kind: 'literal', value: 'link' },
              { kind: 'literal', value: 'info' },
              { kind: 'literal', value: 'success' },
              { kind: 'literal', value: 'warning' },
              { kind: 'literal', value: 'danger' },
              { kind: 'literal', value: 'light' },
              { kind: 'literal', value: 'dark' },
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
              { kind: 'literal', value: 'icon' },
              { kind: 'literal', value: 'icon-xs' },
              { kind: 'literal', value: 'icon-sm' },
              { kind: 'literal', value: 'icon-lg' },
            ],
          },
          authoring: {
            displayName: 'Size',
            editorType: 'select',
            defaultValue: 'default',
          },
        },
        loading: {
          key: 'loading',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Loading',
            description:
              'Shows a spinner and forces disabled. Accepts an expression string (subsumes amis loadingOn).',
            editorType: 'switch',
          },
        },
        onClick: {
          key: 'onClick',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              nativeEvent: { kind: 'unknown' },
              currentTarget: { kind: 'unknown' },
              target: { kind: 'unknown' },
            },
            optional: ['nativeEvent', 'currentTarget', 'target'],
          },
          authoring: {
            displayName: 'Click',
            description: 'Runs when the user activates the button.',
          },
        },
        icon: {
          key: 'icon',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Icon',
            description: 'Lucide icon name rendered before the label.',
            editorType: 'text',
          },
        },
        rightIcon: {
          key: 'rightIcon',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Right Icon',
            description: 'Lucide icon name rendered after the label.',
            editorType: 'text',
          },
        },
        tooltip: {
          key: 'tooltip',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Tooltip',
            description: 'Hover tooltip text shown when the button is enabled.',
            editorType: 'text',
          },
        },
        disabledTip: {
          key: 'disabledTip',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Disabled Tip',
            description: 'Tooltip text shown when the button is disabled (overrides tooltip).',
            editorType: 'text',
          },
        },
        tooltipPlacement: { key: 'tooltipPlacement', kind: 'prop', shape: { kind: 'unknown' } },
        countDown: { key: 'countDown', kind: 'prop', shape: { kind: 'unknown' } },
        countDownTpl: { key: 'countDownTpl', kind: 'prop', shape: { kind: 'unknown' } },
        countDownStorage: { key: 'countDownStorage', kind: 'prop', shape: { kind: 'unknown' } },
        href: { key: 'href', kind: 'prop', shape: { kind: 'unknown' } },
        target: { key: 'target', kind: 'prop', shape: { kind: 'unknown' } },
        rel: { key: 'rel', kind: 'prop', shape: { kind: 'unknown' } },
        block: {
          key: 'block',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Block',
            description: 'Renders the button at full width.',
            editorType: 'switch',
          },
        },
        active: {
          key: 'active',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Active',
            description: 'Toggle/pressed state. Adds data-active and aria-pressed.',
            editorType: 'switch',
          },
        },
      } satisfies Record<SlotKey<ButtonSchema>, Slot>,
      genericSlots: {
        label: {
          key: 'label',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Label',
            description: 'Button text content.',
            editorType: 'text',
            defaultValue: 'Button',
          },
        },
        disabled: {
          key: 'disabled',
          kind: 'meta',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Disabled',
            description: 'Disables user interaction when true.',
            editorType: 'switch',
          },
        },
      },
    } satisfies RendererDefinition<ButtonSchema>;
export const buttonRendererBinding = bindComponent(buttonRendererDefinition, ButtonRenderer);

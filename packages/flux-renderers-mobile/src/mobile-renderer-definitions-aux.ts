import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import type { ActionSheetSchema, FloatingBubbleSchema, FloatingPanelSchema } from './schemas.js';
import { bindComponent } from '@nop-chaos/flux-react';
import { createLazyRendererComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';

// 统一延迟加载机制（flux-react createLazyRendererComponent，3d 同构）：实现组件经
// 动态 import 落独立异步 chunk，注册路径禁止静态触达实现。
const LazyFloatingPanelRenderer = createLazyRendererComponent<FloatingPanelSchema>(() =>
  import('./floating-panel.js').then((m) => m.FloatingPanelRenderer),
  { rendererType: 'floating-panel' },
);
const LazyFloatingBubbleRenderer = createLazyRendererComponent<FloatingBubbleSchema>(() =>
  import('./floating-bubble.js').then((m) => m.FloatingBubbleRenderer),
  { rendererType: 'floating-bubble' },
);
const LazyActionSheetRenderer = createLazyRendererComponent<ActionSheetSchema>(() =>
  import('./action-sheet.js').then((m) => m.ActionSheetRenderer),
  { rendererType: 'action-sheet' },
);

/**
 * Extended mobile-package tail definitions (floating-panel / floating-bubble /
 * action-sheet) — extracted when the slots-Record migration outgrew the
 * 710-line lint ceiling (M1b Phase 2).
 */
export const extendedAuxRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'floating-panel',
      displayName: 'Floating Panel',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-mobile',
      defaultSchema: { type: 'floating-panel', anchors: [120, 320], body: [] },
      slots: {
        anchors: {
          key: 'anchors',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        defaultHeight: {
          key: 'defaultHeight',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        body: {
          key: 'body',
          kind: 'region',
          regionKey: 'body',
        },
        onChange: {
          key: 'onChange',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              index: { kind: 'number' },
              height: { kind: 'number' },
            },
          },
          authoring: {
            displayName: 'On Change',
            description:
              'Dispatched when the panel settles on an anchor. Payload: { type: "anchor", index, height }.',
          },
        },
      } satisfies Record<SlotKey<FloatingPanelSchema>, Slot>,
      genericSlots: {
        disabled: {
          key: 'disabled',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Disabled' },
        },
      },
    },
    LazyFloatingPanelRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'floating-bubble',
      displayName: 'Floating Bubble',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-mobile',
      defaultSchema: { type: 'floating-bubble' },
      slots: {
        initialX: {
          key: 'initialX',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        initialY: {
          key: 'initialY',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        magnetic: {
          key: 'magnetic',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Magnetic' },
        },
        onClick: {
          key: 'onClick',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: { type: { kind: 'string' } },
          },
          authoring: {
            displayName: 'On Click',
            description:
              'Dispatched when the bubble is tapped (movement under the 6px threshold). Payload: { type: "click" }.',
          },
        },
        ariaLabel: {
          key: 'ariaLabel',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'Aria Label',
            description:
              'Accessible name used when onClick is bound (the bubble then renders role="button"). Defaults to the localized "Quick actions".',
          },
        },
      } satisfies Record<SlotKey<FloatingBubbleSchema>, Slot>,
      genericSlots: {
        disabled: {
          key: 'disabled',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Disabled' },
        },
      },
    },
    LazyFloatingBubbleRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'action-sheet',
      displayName: 'Action Sheet',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-mobile',
      defaultSchema: { type: 'action-sheet', items: [] },
      slots: {
        triggerText: {
          key: 'triggerText',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        items: {
          key: 'items',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        display: {
          key: 'display',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: ['list', 'grid'].map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'Display',
            editorType: 'select',
            defaultValue: 'list',
          },
        },
        cancelText: {
          key: 'cancelText',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        closeOnMask: {
          key: 'closeOnMask',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Close On Mask' },
        },
        onSelect: {
          key: 'onSelect',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              index: { kind: 'number' },
              value: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'number' }] },
              label: { kind: 'string' },
            },
          },
          authoring: {
            displayName: 'On Select',
            description:
              'Dispatched when an enabled item is tapped. Payload: { type: "select", index, value, label }.',
          },
        },
        onCancel: {
          key: 'onCancel',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: { type: { kind: 'string' } },
          },
          authoring: {
            displayName: 'On Cancel',
            description:
              'Dispatched when the sheet is dismissed via cancel button or mask. Payload: { type: "cancel" }.',
          },
        },
      } satisfies Record<SlotKey<ActionSheetSchema>, Slot>,
      genericSlots: {
        title: {
          key: 'title',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        disabled: {
          key: 'disabled',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Disabled' },
        },
      },
    },
    LazyActionSheetRenderer,
  ),
];

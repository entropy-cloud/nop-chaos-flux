import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { bindComponent, createLazyRendererComponent } from '@nop-chaos/flux-react';
import { extendedAuxRendererBindings } from './mobile-renderer-definitions-aux.js';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { WheelCascaderSchema } from './schemas.js';
import type { WheelTimePickerSchema } from './schemas.js';
import type { WheelDatePickerSchema } from './schemas.js';
import type { WheelPickerSchema } from './schemas.js';
import type { ImageViewerSchema } from './schemas.js';
import type { IndexBarSchema } from './schemas.js';
import type { NumberKeyboardSchema } from './schemas.js';

// 统一延迟加载机制（flux-react createLazyRendererComponent，3d 同构）：实现组件经
// 动态 import 落独立异步 chunk，注册路径禁止静态触达实现。
const LazyNumberKeyboardRenderer = createLazyRendererComponent<NumberKeyboardSchema>(() =>
  import('./number-keyboard.js').then((m) => m.NumberKeyboardRenderer),
  { rendererType: 'number-keyboard' },
);
const LazyIndexBarRenderer = createLazyRendererComponent<IndexBarSchema>(() =>
  import('./index-bar.js').then((m) => m.IndexBarRenderer),
  { rendererType: 'index-bar' },
);
const LazyImageViewerRenderer = createLazyRendererComponent<ImageViewerSchema>(() =>
  import('./image-viewer.js').then((m) => m.ImageViewerRenderer),
  { rendererType: 'image-viewer' },
);
const LazyWheelPickerRenderer = createLazyRendererComponent<WheelPickerSchema>(() =>
  import('./wheel-picker.js').then((m) => m.WheelPickerRenderer),
  { rendererType: 'wheel-picker' },
);
const LazyWheelDatePickerRenderer = createLazyRendererComponent<WheelDatePickerSchema>(() =>
  import('./wheel-date-picker.js').then((m) => m.WheelDatePickerRenderer),
  { rendererType: 'wheel-date-picker' },
);
const LazyWheelTimePickerRenderer = createLazyRendererComponent<WheelTimePickerSchema>(() =>
  import('./wheel-time-picker.js').then((m) => m.WheelTimePickerRenderer),
  { rendererType: 'wheel-time-picker' },
);
const LazyWheelCascaderRenderer = createLazyRendererComponent<WheelCascaderSchema>(() =>
  import('./wheel-cascader.js').then((m) => m.WheelCascaderRenderer),
  { rendererType: 'wheel-cascader' },
);
/**
 * M7 wheel family + M8 bottom-panel renderer definitions (plan 665/666).
 * Split out of mobile-renderer-definitions.ts to stay under the file-size
 * lint cap; the main file spreads this array into the single registration
 * surface.
 */
export const extendedMobileRendererBindings: RendererBinding[] = [
  ...extendedAuxRendererBindings,
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'number-keyboard',
      displayName: 'Number Keyboard',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-mobile',
      defaultSchema: { type: 'number-keyboard' },
      slots: {
        open: {
          key: 'open',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Open' },
        },
        decimal: {
          key: 'decimal',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Decimal' },
        },
        randomOrder: {
          key: 'randomOrder',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Random Order' },
        },
        confirmDisabled: {
          key: 'confirmDisabled',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Confirm Disabled' },
        },
        onKey: {
          key: 'onKey',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              key: { kind: 'string' },
              value: { kind: 'string' },
            },
          },
          authoring: {
            displayName: 'On Key',
            description:
              "Dispatched for digit/decimal/delete keys. Payload: { type: 'key', key, value? } — delete omits value.",
          },
        },
        onConfirm: {
          key: 'onConfirm',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: { type: { kind: 'string' } },
          },
          authoring: {
            displayName: 'On Confirm',
            description:
              "Dispatched when the confirm key is pressed. Payload: { type: 'confirm' }.",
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
            description: "Dispatched when the mask is tapped. Payload: { type: 'cancel' }.",
          },
        },
      } satisfies Record<SlotKey<NumberKeyboardSchema>, Slot>,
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
    LazyNumberKeyboardRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'index-bar',
      displayName: 'Index Bar',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-mobile',
      defaultSchema: { type: 'index-bar', items: [] },
      slots: {
        items: {
          key: 'items',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        targetSelector: {
          key: 'targetSelector',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onChange: {
          key: 'onChange',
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
            displayName: 'On Change',
            description:
              'Dispatched when the located key changes during touch. Payload: { type: "select", index, value, label }.',
          },
        },
      } satisfies Record<SlotKey<IndexBarSchema>, Slot>,
      genericSlots: {
        disabled: {
          key: 'disabled',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Disabled' },
        },
      },
    },
    LazyIndexBarRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'image-viewer',
      displayName: 'Image Viewer',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-mobile',
      defaultSchema: { type: 'image-viewer', images: [] },
      slots: {
        images: {
          key: 'images',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        open: {
          key: 'open',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Open' },
        },
        initialIndex: {
          key: 'initialIndex',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onClose: {
          key: 'onClose',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              index: { kind: 'number' },
            },
          },
          authoring: {
            displayName: 'On Close',
            description:
              'Dispatched when the viewer closes (swipe-down or mask). Payload: { type: "close", index }.',
          },
        },
        onChange: {
          key: 'onChange',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              index: { kind: 'number' },
            },
          },
          authoring: {
            displayName: 'On Change',
            description:
              'Dispatched when the visible page changes. Payload: { type: "change", index }.',
          },
        },
      } satisfies Record<SlotKey<ImageViewerSchema>, Slot>,
      genericSlots: {
        disabled: {
          key: 'disabled',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Disabled' },
        },
      },
    },
    LazyImageViewerRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'wheel-picker',
      displayName: 'Wheel Picker',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-mobile',
      defaultSchema: { type: 'wheel-picker', columns: [] },
      slots: {
        columns: {
          key: 'columns',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        value: {
          key: 'value',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        placeholder: {
          key: 'placeholder',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        required: {
          key: 'required',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Required' },
        },
        onConfirm: {
          key: 'onConfirm',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              value: { kind: 'unknown' },
              labels: { kind: 'array', item: { kind: 'string' } },
            },
          },
          authoring: {
            displayName: 'On Confirm',
            description:
              'Dispatched when the popup confirm button is pressed. Payload: { type: "confirm", value, labels }.',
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
              'Dispatched when the popup is dismissed without confirming. Payload: { type: "cancel" }.',
          },
        },
      } satisfies Record<SlotKey<WheelPickerSchema>, Slot>,
      genericSlots: {
        label: {
          key: 'label',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        name: {
          key: 'name',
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
    LazyWheelPickerRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'wheel-date-picker',
      displayName: 'Wheel Date Picker',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-mobile',
      defaultSchema: { type: 'wheel-date-picker' },
      slots: {
        min: {
          key: 'min',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        max: {
          key: 'max',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        value: {
          key: 'value',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        placeholder: {
          key: 'placeholder',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        required: {
          key: 'required',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Required' },
        },
        onConfirm: {
          key: 'onConfirm',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              value: { kind: 'unknown' },
              labels: { kind: 'array', item: { kind: 'string' } },
            },
          },
          authoring: {
            displayName: 'On Confirm',
            description:
              'Dispatched when the popup confirm button is pressed. Payload: { type: "confirm", value, labels }.',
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
              'Dispatched when the popup is dismissed without confirming. Payload: { type: "cancel" }.',
          },
        },
      } satisfies Record<SlotKey<WheelDatePickerSchema>, Slot>,
      genericSlots: {
        label: {
          key: 'label',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        name: {
          key: 'name',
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
    LazyWheelDatePickerRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'wheel-time-picker',
      displayName: 'Wheel Time Picker',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-mobile',
      defaultSchema: { type: 'wheel-time-picker' },
      slots: {
        minuteStep: {
          key: 'minuteStep',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        value: {
          key: 'value',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        placeholder: {
          key: 'placeholder',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        required: {
          key: 'required',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Required' },
        },
        onConfirm: {
          key: 'onConfirm',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              value: { kind: 'unknown' },
              labels: { kind: 'array', item: { kind: 'string' } },
            },
          },
          authoring: {
            displayName: 'On Confirm',
            description:
              'Dispatched when the popup confirm button is pressed. Payload: { type: "confirm", value, labels }.',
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
              'Dispatched when the popup is dismissed without confirming. Payload: { type: "cancel" }.',
          },
        },
      } satisfies Record<SlotKey<WheelTimePickerSchema>, Slot>,
      genericSlots: {
        label: {
          key: 'label',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        name: {
          key: 'name',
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
    LazyWheelTimePickerRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'wheel-cascader',
      displayName: 'Wheel Cascader',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-mobile',
      defaultSchema: { type: 'wheel-cascader', options: [] },
      slots: {
        options: {
          key: 'options',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        value: {
          key: 'value',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        placeholder: {
          key: 'placeholder',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        required: {
          key: 'required',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Required' },
        },
        onConfirm: {
          key: 'onConfirm',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              value: { kind: 'unknown' },
              labels: { kind: 'array', item: { kind: 'string' } },
            },
          },
          authoring: {
            displayName: 'On Confirm',
            description:
              'Dispatched when the popup confirm button is pressed. Payload: { type: "confirm", value, labels }.',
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
              'Dispatched when the popup is dismissed without confirming. Payload: { type: "cancel" }.',
          },
        },
      } satisfies Record<SlotKey<WheelCascaderSchema>, Slot>,
      genericSlots: {
        label: {
          key: 'label',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        name: {
          key: 'name',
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
    LazyWheelCascaderRenderer,
  ),
];

export const extendedMobileRendererDefinitions: RendererDefinition[] =
  extendedMobileRendererBindings.map((binding) => binding.definition);

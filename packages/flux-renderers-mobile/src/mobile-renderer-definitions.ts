import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { extendedMobileRendererBindings } from './mobile-renderer-definitions-extended.js';
import type {
  ActionSheetSchema,
  CountdownSchema,
  FloatingBubbleSchema,
  FloatingPanelSchema,
  InfiniteScrollSchema,
  NoticeBarSchema,
  PickerViewSchema,
  PullRefreshSchema,
  SwipeCellSchema,
  WheelCascaderSchema,
  WheelDatePickerSchema,
  WheelPickerSchema,
  WheelTimePickerSchema,
} from './schemas.js';
import { bindComponent, createLazyRendererComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';

// 统一延迟加载机制（flux-react createLazyRendererComponent，3d renderer-definitions
// 同构）：renderer-definitions 是宿主注册路径，定义元数据同步注册，实现组件经动态
// import 落独立异步 chunk，禁止静态触达。
const LazyPullRefreshRenderer = createLazyRendererComponent<PullRefreshSchema>(() =>
  import('./pull-refresh.js').then((m) => m.PullRefreshRenderer),
  { rendererType: 'pull-refresh' },
);
const LazyInfiniteScrollRenderer = createLazyRendererComponent<InfiniteScrollSchema>(() =>
  import('./infinite-scroll.js').then((m) => m.InfiniteScrollRenderer),
  { rendererType: 'infinite-scroll' },
);
const LazySwipeCellRenderer = createLazyRendererComponent<SwipeCellSchema>(() =>
  import('./swipe-cell.js').then((m) => m.SwipeCellRenderer),
  { rendererType: 'swipe-cell' },
);
const LazyCountdownRenderer = createLazyRendererComponent<CountdownSchema>(() =>
  import('./countdown.js').then((m) => m.CountdownRenderer),
  { rendererType: 'countdown' },
);
const LazyPickerViewRenderer = createLazyRendererComponent<PickerViewSchema>(() =>
  import('./picker-view.js').then((m) => m.PickerViewRenderer),
  { rendererType: 'picker-view' },
);
const LazyNoticeBarRenderer = createLazyRendererComponent<NoticeBarSchema>(() =>
  import('./notice-bar.js').then((m) => m.NoticeBarRenderer),
  { rendererType: 'notice-bar' },
);
export const mobileRendererBindings: RendererBinding[] = [
  ...extendedMobileRendererBindings,
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'pull-refresh',
      displayName: 'Pull Refresh',
      category: 'layout',
      sourcePackage: '@nop-chaos/flux-renderers-mobile',
      defaultSchema: { type: 'pull-refresh', body: [] },
      slots: {
        body: {
          key: 'body',
          kind: 'region',
          regionKey: 'body',
        },
        direction: {
          key: 'direction',
          kind: 'prop',
          shape: { kind: 'literal', value: 'down' },
          authoring: {
            displayName: 'Direction',
            description: 'OA-14: locked to "down" (pull-up loading belongs to infinite-scroll).',
            editorType: 'select',
            defaultValue: 'down',
          },
        },
        threshold: {
          key: 'threshold',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        loadingText: {
          key: 'loadingText',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        pullingText: {
          key: 'pullingText',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        loosingText: {
          key: 'loosingText',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        successText: {
          key: 'successText',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        successDuration: {
          key: 'successDuration',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        animationDuration: {
          key: 'animationDuration',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onRefresh: {
          key: 'onRefresh',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              direction: { kind: 'string' },
              threshold: { kind: 'number' },
            },
          },
          authoring: {
            displayName: 'On Refresh',
            description:
              'Dispatched when a completed downward pull passes the threshold. Payload: { type, direction, threshold } — direction is always "down" (OA-14); threshold is the configured trigger distance in px.',
          },
        },
      } satisfies Record<SlotKey<PullRefreshSchema>, Slot>,
      genericSlots: {
        disabled: {
          key: 'disabled',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Disabled' },
        },
      },
    },
    LazyPullRefreshRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'infinite-scroll',
      displayName: 'Infinite Scroll',
      category: 'layout',
      sourcePackage: '@nop-chaos/flux-renderers-mobile',
      defaultSchema: { type: 'infinite-scroll', body: [] },
      slots: {
        body: {
          key: 'body',
          kind: 'region',
          regionKey: 'body',
        },
        distance: {
          key: 'distance',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        loadingText: {
          key: 'loadingText',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        finishedText: {
          key: 'finishedText',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        errorText: {
          key: 'errorText',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        immediateCheck: {
          key: 'immediateCheck',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Immediate Check' },
        },
        hasMore: {
          key: 'hasMore',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Has More' },
        },
        loading: {
          key: 'loading',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Loading' },
        },
        error: {
          key: 'error',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onLoadMore: {
          key: 'onLoadMore',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              source: { kind: 'string' },
            },
          },
          authoring: {
            displayName: 'On Load More',
            description:
              'Dispatched when the list requests another page. Payload: { type, source } — source discriminates the trigger path: "intersection" (sentinel reached), "immediate" (immediateCheck on mount) or "retry" (user clicked the error retry button).',
          },
        },
      } satisfies Record<SlotKey<InfiniteScrollSchema>, Slot>,
      genericSlots: {
        disabled: {
          key: 'disabled',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Disabled' },
        },
      },
    },
    LazyInfiniteScrollRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'swipe-cell',
      displayName: 'Swipe Cell',
      category: 'layout',
      sourcePackage: '@nop-chaos/flux-renderers-mobile',
      defaultSchema: { type: 'swipe-cell', body: [] },
      slots: {
        body: {
          key: 'body',
          kind: 'region',
          regionKey: 'body',
        },
        left: {
          key: 'left',
          kind: 'region',
          regionKey: 'left',
        },
        right: {
          key: 'right',
          kind: 'region',
          regionKey: 'right',
        },
        threshold: {
          key: 'threshold',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        direction: {
          key: 'direction',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: ['left', 'right', 'both'].map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'Direction',
            editorType: 'select',
            defaultValue: 'both',
          },
        },
        closeOnOutside: {
          key: 'closeOnOutside',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Close On Outside' },
        },
        onAction: {
          key: 'onAction',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              side: { kind: 'string' },
            },
          },
          authoring: {
            displayName: 'On Action',
            description:
              'Dispatched when an interactive control inside a revealed action region is clicked. Payload: { type, side } — side is "open-left" (left region revealed) or "open-right" (right region revealed). The cell auto-rebounds after the dispatch.',
          },
        },
        onOpen: {
          key: 'onOpen',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              side: { kind: 'string' },
            },
          },
          authoring: {
            displayName: 'On Open',
            description:
              'Dispatched when a swipe commits the cell open. Payload: { type, side } — side is "open-left" or "open-right".',
          },
        },
        onClose: {
          key: 'onClose',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
              side: { kind: 'string' },
            },
          },
          authoring: {
            displayName: 'On Close',
            description:
              'Dispatched when the cell closes (outside pointer, action click, or sub-threshold drag). Payload: { type, side } — side reports the previously open side.',
          },
        },
      } satisfies Record<SlotKey<SwipeCellSchema>, Slot>,
      genericSlots: {
        disabled: {
          key: 'disabled',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Disabled' },
        },
      },
    },
    LazySwipeCellRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'countdown',
      displayName: 'Countdown',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-mobile',
      defaultSchema: { type: 'countdown', time: 60_000 },
      slots: {
        time: {
          key: 'time',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        targetTime: {
          key: 'targetTime',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        format: {
          key: 'format',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        millisecond: {
          key: 'millisecond',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Millisecond' },
        },
        paused: {
          key: 'paused',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Paused' },
        },
        autoStart: {
          key: 'autoStart',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Auto Start' },
        },
        prefix: {
          key: 'prefix',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        suffix: {
          key: 'suffix',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onFinish: {
          key: 'onFinish',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'string' },
            },
          },
          authoring: {
            displayName: 'On Finish',
            description:
              'Dispatched exactly once when the countdown reaches zero (time or targetTime elapsed). Payload: { type: "finish" }.',
          },
        },
      } satisfies Record<SlotKey<CountdownSchema>, Slot>,
    },
    LazyCountdownRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'picker-view',
      displayName: 'Picker View',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-mobile',
      defaultSchema: { type: 'picker-view', columns: [] },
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
        rowHeight: {
          key: 'rowHeight',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        visibleRows: {
          key: 'visibleRows',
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
              column: { kind: 'number' },
              index: { kind: 'number' },
              value: { kind: 'union', anyOf: [{ kind: 'string' }, { kind: 'number' }] },
              label: { kind: 'string' },
            },
          },
          authoring: {
            displayName: 'On Change',
            description:
              'Dispatched once when a column settles on a row (snap or inertia landing). Payload: { type: "change", column, index, value, label }.',
          },
        },
      } satisfies Record<SlotKey<PickerViewSchema>, Slot>,
      genericSlots: {
        disabled: {
          key: 'disabled',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Disabled' },
        },
      },
    },
    LazyPickerViewRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'notice-bar',
      displayName: 'Notice Bar',
      category: 'content',
      sourcePackage: '@nop-chaos/flux-renderers-mobile',
      defaultSchema: { type: 'notice-bar', text: 'Notice' },
      slots: {
        text: {
          key: 'text',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        scrollable: {
          key: 'scrollable',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Scrollable' },
        },
        speed: {
          key: 'speed',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        direction: {
          key: 'direction',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: ['left', 'right'].map((v) => ({ kind: 'literal', value: v })),
          },
          authoring: {
            displayName: 'Direction',
            editorType: 'select',
            defaultValue: 'left',
          },
        },
        loop: {
          key: 'loop',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Loop' },
        },
        closable: {
          key: 'closable',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: { displayName: 'Closable' },
        },
        icon: {
          key: 'icon',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        variant: {
          key: 'variant',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: ['info', 'warning', 'success', 'error'].map((v) => ({
              kind: 'literal',
              value: v,
            })),
          },
          authoring: {
            displayName: 'Variant',
            editorType: 'select',
            defaultValue: 'info',
          },
        },
        onClick: {
          key: 'onClick',
          kind: 'event',
        },
        onClose: {
          key: 'onClose',
          kind: 'event',
        },
      } satisfies Record<SlotKey<NoticeBarSchema>, Slot>,
    },
    LazyNoticeBarRenderer,
  ),
];

export const mobileRendererDefinitions: RendererDefinition[] = mobileRendererBindings.map(
  (binding) => binding.definition,
);

export type MobileRendererSchema =
  | PullRefreshSchema
  | InfiniteScrollSchema
  | SwipeCellSchema
  | CountdownSchema
  | NoticeBarSchema
  | PickerViewSchema
  | WheelPickerSchema
  | WheelDatePickerSchema
  | WheelTimePickerSchema
  | WheelCascaderSchema
  | FloatingPanelSchema
  | FloatingBubbleSchema
  | ActionSheetSchema;

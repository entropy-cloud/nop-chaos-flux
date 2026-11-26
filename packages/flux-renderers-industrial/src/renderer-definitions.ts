import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { LazyScadaCanvasRenderer } from './scada-canvas-lazy.js';
import { SHARED_SCADA_CONTRACTS } from './scada-shared-contracts.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { ScadaCanvasSchema } from './schemas.js';
/**
 * 事件载荷共享 shape（design-renderer.md §8.2 `ScadaSymbolEventPayload`）：
 * 图元点击/双击/悬停事件载荷规范化结构。
 */
const symbolEventPayloadShape = {
  kind: 'object' as const,
  fields: {
    symbolId: { kind: 'string' as const },
    symbolType: { kind: 'string' as const },
    pointValues: { kind: 'record' as const, value: { kind: 'unknown' as const } },
    world: {
      kind: 'object' as const,
      fields: {
        x: { kind: 'number' as const },
        y: { kind: 'number' as const },
      },
    },
    viewport: {
      kind: 'object' as const,
      fields: {
        x: { kind: 'number' as const },
        y: { kind: 'number' as const },
      },
    },
  },
  optional: ['pointValues', 'world', 'viewport'],
};

/**
 * `scada-canvas` 定义（I4.2 空壳 → I10.1 组件替换 → I10.2 fields/events/regions 完整注册）。
 *
 * 字段分类契约：`design-renderer.md` §5 字段分类表——
 * `config/width/height/viewport: { kind: 'prop' }`、`loading/empty: { kind: 'region' }`、
 * `events`（§5 的 `events.*` event 分类）：平台 compiler 仅按顶层 key 分类字段（flux-compiler
 * `classifyField` 精确匹配，无点号路径支持，probe 实测 eventPlans 为空），故 `events` 对象整体注册为
 * prop（ActionSchema 字面量经 props 通道保留），事件派发由 renderer 桥接层经
 * `createNormalizedActionEvent` + `helpers.dispatch` 落地（见 renderer-boundary-audit.md 契约边界 D）。
 *
 * 静态元数据（plan 2026-08-04-1558-1 Phase 3）：补齐 `rendererClass`/`componentCapabilityContracts`
 * 与 RM-5 fields 内联事件契约（`kind: 'event'` 条目挂 `contract`），工具链（authoring-contract resolver、
 * shape-validation、文档导出）可发现 5 events + 9 handles，无需运行 renderer 实例。
 */
export const industrialRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'scada-canvas',
      displayName: 'Scada Canvas',
      category: 'industrial',
      sourcePackage: '@nop-chaos/flux-renderers-industrial',
      // defaultSchema 含合法 config（author-less schema 不再永久 loading——Phase 3 renderer 兜底）。
      // 平台不 merge defaultSchema 到 props，行为修复在 renderer 侧 parseAndValidateConfig 空场景兜底。
      // config 字面量与 scada-canvas.tsx EMPTY_SCADA_CONFIG 结构一致（{ version:1, variables:[], symbols:[] }）。
      defaultSchema: { type: 'scada-canvas', config: { version: 1, variables: [], symbols: [] } },
      rendererClass: 'instance-renderer',
      // 9 component handles（design-renderer.md §8.5 表；use-scada-handles.ts SCADA_HANDLE_METHODS）。
      componentCapabilityContracts: [
        ...SHARED_SCADA_CONTRACTS,
        {
          id: 'setPointValue',
          displayName: 'Set Point Value',
          description: 'Write a point value (through the point store + refresh pipeline).',
          args: {
            kind: 'object',
            fields: { pointId: { kind: 'string' }, value: { kind: 'unknown' } },
          },
        },
        {
          id: 'getPointTable',
          displayName: 'Get Point Table',
          description: 'Point table snapshot (all declared points with current values).',
          result: { kind: 'record', value: { kind: 'unknown' } },
        },
        {
          id: 'destroy',
          displayName: 'Destroy',
          description: 'Imperatively tear down the engine (canvas/events/test handle).',
        },
      ],
      slots: {
        config: {
          key: 'config',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'Config',
            description:
              'Scada scene config JSON (string JSON-text or parsed object). Validated at runtime via parseScadaConfig/validateScadaConfig. Supports expression binding.',
            editorType: 'code',
          },
        },
        width: {
          key: 'width',
          kind: 'prop',
          shape: { kind: 'number' },
          authoring: {
            displayName: 'Width',
            description: 'Canvas width in px; omit to fill container.',
            editorType: 'number',
          },
        },
        height: {
          key: 'height',
          kind: 'prop',
          shape: { kind: 'number' },
          authoring: {
            displayName: 'Height',
            description: 'Canvas height in px; omit to fill container.',
            editorType: 'number',
          },
        },
        viewport: {
          key: 'viewport',
          kind: 'prop',
          shape: {
            kind: 'object',
            fields: {
              fit: {
                kind: 'union',
                anyOf: [
                  { kind: 'literal', value: 'contain' },
                  { kind: 'literal', value: 'fill' },
                ],
              },
              center: { kind: 'boolean' },
            },
            optional: ['fit', 'center'],
          },
          authoring: {
            displayName: 'Viewport',
            description: 'Initial viewport policy (fit/center).',
          },
        },
        events: {
          key: 'events',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'Events',
            description:
              'Schema-level event hooks (onSymbolClick/onSymbolDblClick/onSymbolHover/onReady/onError). Dispatched via createNormalizedActionEvent + helpers.dispatch (see the fields event contracts for payload shapes).',
          },
        },
        loading: {
          key: 'loading',
          kind: 'region',
          regionKey: 'loading',
        },
        empty: {
          key: 'empty',
          kind: 'region',
          regionKey: 'empty',
        },
        onSymbolClick: {
          key: 'onSymbolClick',
          kind: 'event',
          payload: symbolEventPayloadShape,
          authoring: {
            displayName: 'Symbol Click',
            description:
              'Fires when a symbol is clicked (global hook outside per-symbol event declarations).',
          },
        },
        onSymbolDblClick: {
          key: 'onSymbolDblClick',
          kind: 'event',
          payload: symbolEventPayloadShape,
          authoring: {
            displayName: 'Symbol Double Click',
            description: 'Fires when a symbol is double-clicked.',
          },
        },
        onSymbolHover: {
          key: 'onSymbolHover',
          kind: 'event',
          payload: symbolEventPayloadShape,
          authoring: {
            displayName: 'Symbol Hover',
            description: 'Fires when the pointer enters a symbol.',
          },
        },
        onReady: {
          key: 'onReady',
          kind: 'event',
          authoring: {
            displayName: 'Ready',
            description:
              'Fires when the scene build completes (scada:ready). Change-baseline guarded: empty-diff reruns do not fire (P1-3).',
          },
        },
        onError: {
          key: 'onError',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              code: { kind: 'string' },
              message: { kind: 'string' },
            },
          },
          authoring: {
            displayName: 'Error',
            description:
              'Fires on config validation/build failure (scada:error). Runtime data errors do NOT escalate to canvas error (P1-8).',
          },
        },
      } satisfies Record<SlotKey<ScadaCanvasSchema>, Slot>,
    },
    LazyScadaCanvasRenderer,
  ),
];

export const industrialRendererDefinitions: RendererDefinition[] = industrialRendererBindings.map(
  (binding) => binding.definition,
);

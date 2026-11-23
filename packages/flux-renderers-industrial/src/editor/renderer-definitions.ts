import type { RendererDefinition } from '@nop-chaos/flux-core';
import { ScadaEditorCanvasRenderer } from './scada-editor-canvas.js';
import { scadaEditorHostContract } from './scada-editor-manifest.js';
import { SHARED_SCADA_CONTRACTS } from '../scada-shared-contracts.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
/**
 * `scada-editor-canvas` renderer 定义（E5.1 完整 fields，design-renderer.md §4.3 D-1 裁定）。
 *
 * 完整 fields（对齐 design-renderer.md §4.3）：
 * - props：config/width/height/mode/commitPolicy/viewport + events（整体 prop，D-1）。
 * - regions：palette/inspector/toolbox/statusBar（kind:'region'）。
 * - meta：id/className/disabled/visible/hidden/testid（BaseSchema 元数据通道）。
 *
 * **隔离纪律**：本定义数组经 `registerScadaEditorRenderers`（`src/editor/index.ts`）独立注册，
 * **不并入** runtime `registerScadaRenderers`（`src/index.ts`），保证 runtime bundle 不拉入
 * `@leafer-in/editor`（design-architecture.md §4.4.1 模块图隔离证明）。
 */
export const industrialEditorRendererBindings: RendererBinding[] = [  bindComponent({unknownPropPolicy: 'closed',
    
    type: 'scada-editor-canvas',
    displayName: 'Scada Editor Canvas',
    category: 'industrial',
    sourcePackage: '@nop-chaos/flux-renderers-industrial',
    defaultSchema: {
      type: 'scada-editor-canvas',
      config: { version: 1, variables: [], symbols: [] },
      mode: 'edit',
      commitPolicy: 'manual',
    },
    rendererClass: 'domain-host-renderer',
        hostContract: scadaEditorHostContract,
    // plan 836: compile-time target typing for `component:*` selectors needs
    // these contracts (unvalidated-component-target fires without them in
    // strict mode, tripping the e2e console gate on scada-editor-demo /
    // playground-entry-pages). Mirrors the invoke switch in
    // use-editor-handles.ts (runtime 9 ∪ editor 11 minus destroy, which the
    // switch does not handle). Keep in sync with that switch.
    componentCapabilityContracts: [
      ...SHARED_SCADA_CONTRACTS,
      {
        id: 'setPointValue',
        displayName: 'Set Point Value',
        description: 'Not supported in editor mode (reachable, always errors).',
        args: {
          kind: 'object',
          fields: { pointId: { kind: 'string' }, value: { kind: 'unknown' } },
        },
      },
      {
        id: 'getPointTable',
        displayName: 'Get Point Table',
        description: 'Point table snapshot (empty in editor mode).',
        result: { kind: 'record', value: { kind: 'unknown' } },
      },
      {
        id: 'addSymbol',
        displayName: 'Add Symbol',
        description: 'Add a symbol node to the working config.',
        args: { kind: 'object', fields: { node: { kind: 'unknown' } } },
      },
      {
        id: 'removeSymbol',
        displayName: 'Remove Symbol',
        description: 'Remove a symbol node from the working config.',
        args: { kind: 'object', fields: { nodeId: { kind: 'string' } } },
      },
      {
        id: 'updateSymbol',
        displayName: 'Update Symbol',
        description: 'Patch a symbol node in the working config.',
        args: { kind: 'object', fields: { nodeId: { kind: 'string' }, patch: { kind: 'unknown' } } },
      },
      {
        id: 'save',
        displayName: 'Save',
        description: 'Commit the working config; returns the serialized config.',
      },
      {
        id: 'load',
        displayName: 'Load',
        description: 'Replace the working config.',
        args: { kind: 'object', fields: { config: { kind: 'unknown' } } },
      },
      { id: 'undo', displayName: 'Undo', description: 'Undo the last working-config mutation.' },
      { id: 'redo', displayName: 'Redo', description: 'Redo the last undone mutation.' },
      {
        id: 'group',
        displayName: 'Group',
        description: 'Group the selected symbols into a scada-group node.',
        args: { kind: 'object', fields: { nodeIds: { kind: 'array', item: { kind: 'string' } } } },
      },
      {
        id: 'ungroup',
        displayName: 'Ungroup',
        description: 'Dissolve a scada-group node.',
        args: { kind: 'object', fields: { groupId: { kind: 'string' } } },
      },
      {
        id: 'previewInject',
        displayName: 'Preview Inject',
        description: 'Inject preview point values (preview mode).',
        args: { kind: 'object', fields: { values: { kind: 'record', value: { kind: 'unknown' } } } },
      },
      {
        id: 'previewClear',
        displayName: 'Preview Clear',
        description: 'Clear injected preview values.',
      },
    ],
    fields: [
      {
        key: 'statusPath',
        kind: 'prop',
        contract: {
          shape: { kind: 'string' },
          displayName: 'Status Path',
          description: 'Host runtime status publication path (P3.3): {kind, dirty, busy, error, canUndo, canRedo, selectionCount, mode, status}.',
          editorType: 'expression',
        },
      },
      {
        key: 'config',
        kind: 'prop',
        contract: {
          shape: { kind: 'unknown' },
          displayName: 'Config',
          description:
            'Initial scene config JSON (string JSON-text or parsed object). Validated at runtime via parseScadaConfig/validateScadaConfig.',
          editorType: 'code',
          required: false,
        },
      },
      {
        key: 'width',
        kind: 'prop',
        contract: {
          shape: { kind: 'number' },
          displayName: 'Width',
          description: 'Canvas width in px; omit to fill container.',
          editorType: 'number',
        },
      },
      {
        key: 'height',
        kind: 'prop',
        contract: {
          shape: { kind: 'number' },
          displayName: 'Height',
          description: 'Canvas height in px; omit to fill container.',
          editorType: 'number',
        },
      },
      {
        key: 'mode',
        kind: 'prop',
        contract: {
          shape: { kind: 'union', anyOf: [{ kind: 'literal', value: 'edit' }, { kind: 'literal', value: 'preview' }] },
          displayName: 'Mode',
          description: 'Editor mode (edit ↔ preview).',
        },
      },
      {
        key: 'commitPolicy',
        kind: 'prop',
        contract: {
          shape: { kind: 'union', anyOf: [{ kind: 'literal', value: 'manual' }, { kind: 'literal', value: 'auto' }] },
          displayName: 'Commit Policy',
          description: 'Commit policy (manual default / auto).',
        },
      },
      {
        key: 'viewport',
        kind: 'prop',
        contract: {
          shape: {
            kind: 'object',
            fields: {
              fit: { kind: 'union', anyOf: [{ kind: 'literal', value: 'contain' }, { kind: 'literal', value: 'fill' }] },
              center: { kind: 'boolean' },
            },
            optional: ['fit', 'center'],
          },
          displayName: 'Viewport',
          description: 'Initial viewport policy (fit/center), applied once on mount.',
        },
      },
      // D-1 裁定：events 为整体字段（非 events.* event 规则）——flux-compiler classifyField 仅匹配顶层 key。
      // plan 521 / W2：kind 'ignored'（echarts 同型）——events 保持 raw schema，跳过编译期深求值：
      // args 里的 `${event.*}` 模板（如 onSave 载荷 serializedConfig）必须在 dispatch 期结合 normalized
      // event 求值；'prop' 通道会在渲染期无 event 上下文时深求值 → props 解析降级（config 丢失）。
      // renderer 侧经 `props.schema.events`（raw）读取，props 通道兜底。
      { key: 'events', kind: 'raw' },
      // plan 522 / L5.4（design-template-station.md §5）：宿主注入的 storage 回调对象（含函数成员），
      // 同 events 纪律走 'ignored'（raw schema 读取），不经编译期深求值。
      { key: 'templateStorage', kind: 'raw' },
      { key: 'stationStorage', kind: 'raw' },
      // plan 522 / L5.5（design-renderer.md §13.3）：preview 态内置模拟数据源开关。
      {
        key: 'previewMock',
        kind: 'prop',
        contract: {
          shape: { kind: 'unknown' },
          displayName: 'Preview Mock Source',
          description:
            'Preview-mode built-in mock point source (true or { intervalMs }). Auto-starts a random-walk injection on entering preview; stops and restores the scene on leaving.',
        },
      },
      { key: 'palette', kind: 'region' },
      { key: 'inspector', kind: 'region' },
      { key: 'toolbox', kind: 'region' },
      { key: 'statusBar', kind: 'region' },
      // plan 2026-08-08-0900-1 Phase 3 / P2 #12：注册 loading/empty/error regions——
      // 此前 canvas 读 regions.loading/empty 但未注册（恒 undefined，host 无法覆盖）。注册使三态显示可被 host 覆盖。
      { key: 'loading', kind: 'region' },
      { key: 'empty', kind: 'region' },
      { key: 'error', kind: 'region' },
      {
        key: 'events',
        kind: 'prop',
        contract: {
          shape: { kind: 'unknown' },
          displayName: 'Events',
          description:
            'Schema-level event hooks (onReady/onError/onSelectionChange/onModeChange/onSessionChange/onSave/onLoad). Dispatched via createNormalizedActionEvent + helpers.dispatch.',
        },
      },
      {
        key: 'templateStorage',
        kind: 'prop',
        contract: {
          shape: { kind: 'unknown' },
          displayName: 'Template Storage',
          description:
            'Host-injected template storage callbacks (listTemplates/saveTemplate/deleteTemplate). Omitted: template dialog shows an unwired hint.',
        },
      },
      {
        key: 'stationStorage',
        kind: 'prop',
        contract: {
          shape: { kind: 'unknown' },
          displayName: 'Station Storage',
          description:
            'Host-injected station/screen storage callbacks (loadStation/saveStation/loadScreen/saveScreen/deleteScreen). Screens are serialized config documents.',
        },
      },
      // RM-5（plan 607）：事件契约自 `eventContracts` 记录迁入 fields 条目（尾部追加，
      // contract 成员逐字同源）。
      {
        key: 'onReady',
        kind: 'event',
        contract: {
          displayName: 'Ready',
          description: 'Fires when the editor mounts and the initial config is loaded (scada-editor:ready).',
        },
      },
      {
        key: 'onError',
        kind: 'event',
        contract: {
          displayName: 'Error',
          description: 'Fires on config validation/build failure (scada-editor:error).',
          payload: {
            kind: 'object',
            fields: {
              code: { kind: 'string' },
              message: { kind: 'string' },
            },
          },
        },
      },
      {
        key: 'onSelectionChange',
        kind: 'event',
        contract: {
          displayName: 'Selection Change',
          description: 'Fires when the symbol selection changes (scada-editor:selectionChange).',
          payload: {
            kind: 'object',
            fields: {
              listNodeIds: { kind: 'array', item: { kind: 'string' } },
            },
          },
        },
      },
      {
        key: 'onModeChange',
        kind: 'event',
        contract: {
          displayName: 'Mode Change',
          description: 'Fires when the editor switches between edit/preview (scada-editor:modeChange).',
          payload: {
            kind: 'object',
            fields: {
              mode: { kind: 'union', anyOf: [{ kind: 'literal', value: 'edit' }, { kind: 'literal', value: 'preview' }] },
            },
          },
        },
      },
      {
        key: 'onSessionChange',
        kind: 'event',
        contract: {
          displayName: 'Session Change',
          description: 'Fires on any working-copy mutation: property edit, move, undo/redo (scada-editor:sessionChange).',
          payload: {
            kind: 'object',
            fields: {
              canUndo: { kind: 'boolean' },
              canRedo: { kind: 'boolean' },
              selection: { kind: 'array', item: { kind: 'string' } },
              mode: { kind: 'string' },
            },
          },
        },
      },
      {
        key: 'onSave',
        kind: 'event',
        contract: {
          displayName: 'Save',
          description: 'Fires on manual save (scada-editor:save). P3.2: payload key unified to `serialized`; `serializedConfig` is the deprecated compat key (one version).',
          payload: {
            kind: 'object',
            fields: {
              serialized: { kind: 'string', description: 'Serialized config JSON (primary, P3.2 裁决③).' },
              serializedConfig: {
                kind: 'string',
                description: 'Deprecated compat alias of `serialized` (one version; same value).',
              },
            },
          },
        },
      },
      {
        key: 'onLoad',
        kind: 'event',
        contract: {
          displayName: 'Load',
          description: 'Fires when an external config is loaded via the load handle (scada-editor:load).',
          payload: {
            kind: 'object',
            fields: {
              config: { kind: 'unknown' },
            },
          },
        },
      },
    ],
  }, ScadaEditorCanvasRenderer),
];

export const industrialEditorRendererDefinitions: RendererDefinition[] = industrialEditorRendererBindings.map((binding) => binding.definition);

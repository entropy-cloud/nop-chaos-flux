import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { captureVerbatimValue } from '@nop-chaos/flux-core';
import { ScadaEditorCanvasRenderer } from './scada-editor-canvas.js';
import { scadaEditorHostContract } from './scada-editor-manifest.js';
import { SHARED_SCADA_CONTRACTS } from '../scada-shared-contracts.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { ScadaEditorCanvasSchema } from './schemas.js';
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
export const industrialEditorRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      unknownPropPolicy: 'closed',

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
          args: {
            kind: 'object',
            fields: { nodeId: { kind: 'string' }, patch: { kind: 'unknown' } },
          },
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
          args: {
            kind: 'object',
            fields: { nodeIds: { kind: 'array', item: { kind: 'string' } } },
          },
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
          args: {
            kind: 'object',
            fields: { values: { kind: 'record', value: { kind: 'unknown' } } },
          },
        },
        {
          id: 'previewClear',
          displayName: 'Preview Clear',
          description: 'Clear injected preview values.',
        },
      ],
      slots: {
        statusPath: {
          key: 'statusPath',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Status Path',
            description:
              'Host runtime status publication path (P3.3): {kind, dirty, busy, error, canUndo, canRedo, selectionCount, mode, status}.',
            editorType: 'expression',
          },
        },
        config: {
          key: 'config',
          kind: 'prop',
          shape: { kind: 'unknown' },
          authoring: {
            displayName: 'Config',
            description:
              'Initial scene config JSON (string JSON-text or parsed object). Validated at runtime via parseScadaConfig/validateScadaConfig.',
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
        mode: {
          key: 'mode',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'edit' },
              { kind: 'literal', value: 'preview' },
            ],
          },
          authoring: {
            displayName: 'Mode',
            description: 'Editor mode (edit ↔ preview).',
          },
        },
        commitPolicy: {
          key: 'commitPolicy',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'manual' },
              { kind: 'literal', value: 'auto' },
            ],
          },
          authoring: {
            displayName: 'Commit Policy',
            description: 'Commit policy (manual default / auto).',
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
            description: 'Initial viewport policy (fit/center), applied once on mount.',
          },
        },
        events: {
          // M3 (plan 2026-11-27-mmr-m3 Phase 3): the former kind:'raw' slots
          // read back through props.schema (retained #7). Verbatim compile-time
          // capture (captureVerbatimValue) keeps `${event.*}` arg templates and
          // host-injected function objects intact; the renderer reads
          // props.props.<key> through the compiled props channel.
          key: 'events',
          kind: 'prop',
          shape: { kind: 'unknown' },
          compile: (value: unknown) => captureVerbatimValue(value),
          authoring: {
            displayName: 'Events',
            description:
              'Schema-level event hooks (onReady/onError/onSelectionChange/onModeChange/onSessionChange/onSave/onLoad). Dispatched via createNormalizedActionEvent + helpers.dispatch.',
          },
        },
        templateStorage: {
          key: 'templateStorage',
          kind: 'prop',
          shape: { kind: 'unknown' },
          compile: (value: unknown) => captureVerbatimValue(value),
          authoring: {
            displayName: 'Template Storage',
            description:
              'Host-injected template storage callbacks (listTemplates/saveTemplate/deleteTemplate). Omitted: template dialog shows an unwired hint.',
          },
        },
        stationStorage: {
          key: 'stationStorage',
          kind: 'prop',
          shape: { kind: 'unknown' },
          compile: (value: unknown) => captureVerbatimValue(value),
          authoring: {
            displayName: 'Station Storage',
            description:
              'Host-injected station/screen storage callbacks (loadStation/saveStation/loadScreen/saveScreen/deleteScreen). Screens are serialized config documents.',
          },
        },
        previewMock: {
          key: 'previewMock',
          kind: 'prop',
          shape: { kind: 'unknown' },
          compile: (value: unknown) => captureVerbatimValue(value),
          authoring: {
            displayName: 'Preview Mock Source',
            description:
              'Preview-mode built-in mock point source (true or { intervalMs }). Auto-starts a random-walk injection on entering preview; stops and restores the scene on leaving.',
          },
        },
        palette: {
          key: 'palette',
          kind: 'region',
        },
        inspector: {
          key: 'inspector',
          kind: 'region',
        },
        toolbox: {
          key: 'toolbox',
          kind: 'region',
        },
        statusBar: {
          key: 'statusBar',
          kind: 'region',
        },
        loading: {
          key: 'loading',
          kind: 'region',
        },
        empty: {
          key: 'empty',
          kind: 'region',
        },
        error: {
          key: 'error',
          kind: 'region',
        },
        onReady: {
          key: 'onReady',
          kind: 'event',
          authoring: {
            displayName: 'Ready',
            description:
              'Fires when the editor mounts and the initial config is loaded (scada-editor:ready).',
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
            description: 'Fires on config validation/build failure (scada-editor:error).',
          },
        },
        onSelectionChange: {
          key: 'onSelectionChange',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              listNodeIds: { kind: 'array', item: { kind: 'string' } },
            },
          },
          authoring: {
            displayName: 'Selection Change',
            description: 'Fires when the symbol selection changes (scada-editor:selectionChange).',
          },
        },
        onModeChange: {
          key: 'onModeChange',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              mode: {
                kind: 'union',
                anyOf: [
                  { kind: 'literal', value: 'edit' },
                  { kind: 'literal', value: 'preview' },
                ],
              },
            },
          },
          authoring: {
            displayName: 'Mode Change',
            description:
              'Fires when the editor switches between edit/preview (scada-editor:modeChange).',
          },
        },
        onSessionChange: {
          key: 'onSessionChange',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              canUndo: { kind: 'boolean' },
              canRedo: { kind: 'boolean' },
              selection: { kind: 'array', item: { kind: 'string' } },
              mode: { kind: 'string' },
            },
          },
          authoring: {
            displayName: 'Session Change',
            description:
              'Fires on any working-copy mutation: property edit, move, undo/redo (scada-editor:sessionChange).',
          },
        },
        onSave: {
          key: 'onSave',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              serialized: {
                kind: 'string',
                description: 'Serialized config JSON (primary, P3.2 裁决③).',
              },
              serializedConfig: {
                kind: 'string',
                description: 'Deprecated compat alias of `serialized` (one version; same value).',
              },
            },
          },
          authoring: {
            displayName: 'Save',
            description:
              'Fires on manual save (scada-editor:save). P3.2: payload key unified to `serialized`; `serializedConfig` is the deprecated compat key (one version).',
          },
        },
        onLoad: {
          key: 'onLoad',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              config: { kind: 'unknown' },
            },
          },
          authoring: {
            displayName: 'Load',
            description:
              'Fires when an external config is loaded via the load handle (scada-editor:load).',
          },
        },
      } satisfies Record<SlotKey<ScadaEditorCanvasSchema>, Slot>,
    },
    ScadaEditorCanvasRenderer,
  ),
];

export const industrialEditorRendererDefinitions: RendererDefinition[] =
  industrialEditorRendererBindings.map((binding) => binding.definition);

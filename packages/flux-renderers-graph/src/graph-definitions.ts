import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { createLazyRendererComponent, bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { GraphSchema } from './schemas.js';

// 统一延迟加载机制：@xyflow/react + dagre 全量留在 graph 异步 chunk。
const LazyGraphRenderer = createLazyRendererComponent<GraphSchema>(() =>
  import('./graph-renderer.js').then((m) => m.GraphRenderer),
);

export const graphRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'graph',
      displayName: 'Graph',
      category: 'data',
      sourcePackage: '@nop-chaos/flux-renderers-graph',
      componentCapabilityContracts: [
        {
          id: 'zoomIn',
          displayName: 'Zoom In',
          description: 'Zoom the graph viewport in one step.',
        },
        {
          id: 'zoomOut',
          displayName: 'Zoom Out',
          description: 'Zoom the graph viewport out one step.',
        },
        {
          id: 'fitView',
          displayName: 'Fit View',
          description: 'Fit the whole graph into the visible viewport.',
          args: { kind: 'object', fields: { padding: { kind: 'number' } } },
        },
        {
          id: 'resetView',
          displayName: 'Reset View',
          description: 'Reset the viewport to its initial state.',
        },
        {
          id: 'setLayout',
          displayName: 'Set Layout',
          description:
            'Switch layout mode at runtime (flow | hierarchy). Invalid values are ignored.',
          args: {
            kind: 'object',
            fields: {
              layout: {
                kind: 'union',
                anyOf: [
                  { kind: 'literal', value: 'flow' },
                  { kind: 'literal', value: 'hierarchy' },
                ],
              },
            },
          },
        },
        {
          id: 'focusNode',
          displayName: 'Focus Node',
          description: 'Locate and select a node by id; unknown id falls back to a full fitView.',
          args: { kind: 'object', fields: { nodeId: { kind: 'string' } } },
        },
        {
          id: 'search',
          displayName: 'Search',
          description:
            'Activate local substring search and locate the first match. Empty keyword clears search.',
          args: { kind: 'object', fields: { keyword: { kind: 'string' } } },
        },
      ],
      slots: {
        nodes: {
          key: 'nodes',
          kind: 'prop',
          shape: { kind: 'array', item: { kind: 'object', fields: {} } },
          authoring: {
            displayName: 'Nodes',
            description:
              'GraphNode[] injected via data-source/scope. Empty renders the empty slot.',
            editorType: 'expression',
          },
        },
        edges: {
          key: 'edges',
          kind: 'prop',
          shape: { kind: 'array', item: { kind: 'object', fields: {} } },
          authoring: {
            displayName: 'Edges',
            description:
              'GraphEdge[] injected via data-source/scope. Dangling edges are skipped with a dev warning.',
            editorType: 'expression',
          },
        },
        layout: {
          key: 'layout',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'flow' },
              { kind: 'literal', value: 'hierarchy' },
            ],
          },
          authoring: {
            displayName: 'Layout',
            editorType: 'select',
            defaultValue: 'flow',
          },
        },
        orientation: {
          key: 'orientation',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'LR' },
              { kind: 'literal', value: 'TB' },
            ],
          },
          authoring: {
            displayName: 'Orientation',
            description: 'Only applies to hierarchy layout.',
            editorType: 'select',
            defaultValue: 'LR',
          },
        },
        labelField: {
          key: 'labelField',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Label Field',
            defaultValue: 'label',
          },
        },
        typeField: {
          key: 'typeField',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Type Field',
            defaultValue: 'type',
          },
        },
        levelField: {
          key: 'levelField',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Level Field',
            defaultValue: 'level',
          },
        },
        levelMap: {
          key: 'levelMap',
          kind: 'prop',
          shape: { kind: 'object', fields: {} },
          authoring: {
            displayName: 'Level Map',
            description: 'Node level value → semantic level (info/success/warning/danger).',
            editorType: 'object',
          },
        },
        fitView: {
          key: 'fitView',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Fit View',
            defaultValue: true,
          },
        },
        zoomable: {
          key: 'zoomable',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Zoomable',
            defaultValue: true,
          },
        },
        pannable: {
          key: 'pannable',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Pannable',
            defaultValue: true,
          },
        },
        selectable: {
          key: 'selectable',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Selectable',
            description: 'Single-selection model; multi-select and box-select are always disabled.',
            defaultValue: true,
          },
        },
        searchable: {
          key: 'searchable',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Searchable',
            description: 'Shows the built-in search box. The component:search handle always works.',
            defaultValue: false,
          },
        },
        showControls: {
          key: 'showControls',
          kind: 'prop',
          shape: { kind: 'boolean' },
          authoring: {
            displayName: 'Show Controls',
            defaultValue: true,
          },
        },
        minZoom: {
          key: 'minZoom',
          kind: 'prop',
          shape: { kind: 'number' },
          authoring: {
            displayName: 'Min Zoom',
            defaultValue: 0.2,
          },
        },
        maxZoom: {
          key: 'maxZoom',
          kind: 'prop',
          shape: { kind: 'number' },
          authoring: {
            displayName: 'Max Zoom',
            defaultValue: 2,
          },
        },
        node: {
          key: 'node',
          kind: 'region',
          params: ['node', 'nodeId', 'index'],
        },
        empty: {
          key: 'empty',
          kind: 'region',
          regionKey: 'empty',
          valueFallback: true,
        },
        onNodeClick: {
          key: 'onNodeClick',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'literal', value: 'graph:node-click' },
              nodeId: { kind: 'string' },
              node: { kind: 'object', fields: {} },
            },
          },
          authoring: { displayName: 'On Node Click' },
        },
        onNodeDoubleClick: {
          key: 'onNodeDoubleClick',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'literal', value: 'graph:node-double-click' },
              nodeId: { kind: 'string' },
              node: { kind: 'object', fields: {} },
            },
          },
          authoring: { displayName: 'On Node Double Click' },
        },
        onSelectionChange: {
          key: 'onSelectionChange',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              type: { kind: 'literal', value: 'graph:selection-change' },
              nodeId: {
                kind: 'union',
                anyOf: [{ kind: 'string' }, { kind: 'literal', value: null }],
              },
              node: {
                kind: 'union',
                anyOf: [
                  { kind: 'object', fields: {} },
                  { kind: 'literal', value: null },
                ],
              },
            },
          },
          authoring: {
            displayName: 'On Selection Change',
            description: 'Single-selection payload; both fields are null when deselected.',
          },
        },
      } satisfies Record<SlotKey<GraphSchema>, Slot>,
    },
    LazyGraphRenderer,
  ),
];

export const graphRendererDefinitions: RendererDefinition[] = graphRendererBindings.map(
  (binding) => binding.definition,
);

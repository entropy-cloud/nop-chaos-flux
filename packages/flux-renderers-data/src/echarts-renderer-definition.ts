import type { ValueShape, RendererDefinition, Slot } from '@nop-chaos/flux-core';
import { captureVerbatimValue } from '@nop-chaos/flux-core';
import { createLazyRendererComponent, bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { EChartsSchema } from './echarts-schemas.js';
import { validateEChartsSchema } from './echarts-schema-validation.js';

export const LazyEChartsRenderer = createLazyRendererComponent<EChartsSchema>(() =>
  import('./echarts-renderer.js').then((m) => m.EChartsRenderer),
);

const ECHARTS_RENDERER_SHAPE: ValueShape = {
  kind: 'union',
  anyOf: [
    { kind: 'literal', value: 'canvas' },
    { kind: 'literal', value: 'svg' },
  ],
};

const ECHARTS_HEIGHT_SHAPE: ValueShape = {
  kind: 'union',
  anyOf: [{ kind: 'number' }, { kind: 'string' }],
};

const ECHARTS_EVENT_CONTRACTS = {
  onClick: {
    displayName: 'On Click',
    description: 'ECharts native click event; payload is the echarts event params.',
    payload: { kind: 'unknown' },
  },
  onDblClick: {
    displayName: 'On Double Click',
    description: 'ECharts native dblclick event; payload is the echarts event params.',
    payload: { kind: 'unknown' },
  },
  onMouseOver: {
    displayName: 'On Mouse Over',
    description: 'ECharts native mouseover event; payload is the echarts event params.',
    payload: { kind: 'unknown' },
  },
  onMouseOut: {
    displayName: 'On Mouse Out',
    description: 'ECharts native mouseout event; payload is the echarts event params.',
    payload: { kind: 'unknown' },
  },
  onMouseDown: {
    displayName: 'On Mouse Down',
    description: 'ECharts native mousedown event; payload is the echarts event params.',
    payload: { kind: 'unknown' },
  },
  onMouseUp: {
    displayName: 'On Mouse Up',
    description: 'ECharts native mouseup event; payload is the echarts event params.',
    payload: { kind: 'unknown' },
  },
  onContextMenu: {
    displayName: 'On Context Menu',
    description: 'ECharts native contextmenu event; payload is the echarts event params.',
    payload: { kind: 'unknown' },
  },
  onDataZoom: {
    displayName: 'On Data Zoom',
    description: 'ECharts native dataZoom event; payload is the echarts event params.',
    payload: { kind: 'unknown' },
  },
  onLegendSelectChanged: {
    displayName: 'On Legend Select Changed',
    description: 'ECharts native legendselectchanged event; payload is the echarts event params.',
    payload: { kind: 'unknown' },
  },
} as const;

/**
 * RM-5 (plan 607): the per-key event contract view over
 * `ECHARTS_EVENT_CONTRACTS`, referenced from the `fields` entries below so the
 * declarations stay single-source.
 */
const ECHARTS_EVENT_SLOTS: Record<string, Slot> = Object.fromEntries(
  Object.entries(ECHARTS_EVENT_CONTRACTS).map(([key, contract]) => [
    key,
    {
      key,
      kind: 'event',
      payload: contract.payload,
      authoring: {
        displayName: contract.displayName,
        description: contract.description,
      },
    },
  ]),
);

export const echartsRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'echarts',
  displayName: 'ECharts',
  category: 'data',
  sourcePackage: '@nop-chaos/flux-renderers-data',
  schemaValidator: validateEChartsSchema,
  componentCapabilityContracts: [
    {
      id: 'resize',
      displayName: 'Resize',
      description: 'Request the current echarts instance to recompute its layout.',
    },
  ],
  slots: {
    ...ECHARTS_EVENT_SLOTS,
    option: {
      key: 'option',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    dataset: {
      key: 'dataset',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    renderer: {
      key: 'renderer',
      kind: 'prop',
      shape: ECHARTS_RENDERER_SHAPE,
      authoring: {
        displayName: 'Renderer',
        editorType: 'select',
        defaultValue: 'canvas',
      },
    },
    initOptions: {
      key: 'initOptions',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    theme: {
      key: 'theme',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    notMerge: {
      key: 'notMerge',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: {
        displayName: 'Not Merge',
        editorType: 'switch',
      },
    },
    lazyUpdate: {
      key: 'lazyUpdate',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: {
        displayName: 'Lazy Update',
        editorType: 'switch',
      },
    },
    height: {
      key: 'height',
      kind: 'prop',
      shape: ECHARTS_HEIGHT_SHAPE,
      authoring: {
        displayName: 'Height',
        editorType: 'expression',
      },
    },
    componentId: {
      key: 'componentId',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    events: {
      key: 'events',
      // M3 (plan 2026-11-27-mmr-m3 Phase 3): the former kind:'raw' slot read
      // back through props.schema (retained #7). The definition now captures
      // the authored event map VERBATIM at compile time (captureVerbatimValue
      // — arg templates like '${event.data.value}' must survive to dispatch,
      // never be evaluated against page scope) and the value flows through the
      // compiled props channel: the renderer reads props.props.events.
      kind: 'prop',
      shape: { kind: 'object', fields: {} },
      compile: (value: unknown) => captureVerbatimValue(value),
      authoring: {
        displayName: 'Events',
        description:
          'ECharts event bindings keyed by flux on* names (onClick, onDataZoom, onLegendSelectChanged, ...); values are action schemas dispatched with the normalized echarts event params.',
        editorType: 'object',
      },
    },
    map: {
      key: 'map',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    empty: {
      key: 'empty',
      kind: 'region',
      regionKey: 'empty',
      valueFallback: true,
    },
  } satisfies Record<string, Slot>,
};

export const echartsRendererBinding: RendererBinding = bindComponent(
  echartsRendererDefinition,
  LazyEChartsRenderer,
);

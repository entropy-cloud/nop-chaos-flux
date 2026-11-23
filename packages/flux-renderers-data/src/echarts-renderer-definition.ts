import type { ValueShape, RendererDefinition } from '@nop-chaos/flux-core';
import { createLazyRendererComponent , bindComponent} from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { EChartsSchema } from './echarts-schemas.js';
import { validateEChartsSchema } from './echarts-schema-validation.js';

export const LazyEChartsRenderer = createLazyRendererComponent<EChartsSchema>(
  () => import('./echarts-renderer.js').then((m) => m.EChartsRenderer),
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
const ECHARTS_EVENT_FIELDS = Object.entries(ECHARTS_EVENT_CONTRACTS).map(([key, contract]) => ({
  key,
  kind: 'event' as const,
  contract,
}));

export const echartsRendererDefinition: RendererDefinition = {unknownPropPolicy: 'closed',
  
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
  fields: [
    { key: 'option', kind: 'prop' },
    { key: 'dataset', kind: 'prop' },
    {
      key: 'renderer',
      kind: 'prop',
      contract: {
        displayName: 'Renderer',
        shape: ECHARTS_RENDERER_SHAPE,
        editorType: 'select',
        defaultValue: 'canvas',
      },
    },
    { key: 'initOptions', kind: 'prop' },
    { key: 'theme', kind: 'prop' },
    {
      key: 'notMerge',
      kind: 'prop',
      valueType: 'boolean',
      contract: {
        displayName: 'Not Merge',
        shape: { kind: 'boolean' },
        editorType: 'switch',
      },
    },
    {
      key: 'lazyUpdate',
      kind: 'prop',
      valueType: 'boolean',
      contract: {
        displayName: 'Lazy Update',
        shape: { kind: 'boolean' },
        editorType: 'switch',
      },
    },
    {
      key: 'height',
      kind: 'prop',
      contract: {
        displayName: 'Height',
        shape: ECHARTS_HEIGHT_SHAPE,
        editorType: 'expression',
      },
    },
    { key: 'componentId', kind: 'prop' },
    // events 保持 raw schema（ignored = 跳过编译期深求值）：args 里的 `${event.*}`
    // 模板必须在 dispatch 期结合 normalized event 求值（对齐 button onClick 语义），
    // 渲染期求值会在 event 不存在时抛错。
    { key: 'events', kind: 'raw' },
    { key: 'map', kind: 'prop' },
    { key: 'empty', kind: 'region', valueFallback: true, regionKey: 'empty' },
    {
      key: 'events',
      kind: 'prop',
      contract: {
        displayName: 'Events',
        shape: { kind: 'object', fields: {} },
        description:
          'ECharts event bindings keyed by flux on* names (onClick, onDataZoom, onLegendSelectChanged, ...); values are action schemas dispatched with the normalized echarts event params.',
        editorType: 'object',
      },
    },
    // RM-5 (plan 607): event contracts moved from the former `eventContracts`
    // record into `fields` entries (same shared contract objects, appended at
    // the tail of the fields list).
    ...ECHARTS_EVENT_FIELDS,
  ],
};

export const echartsRendererBinding: RendererBinding = bindComponent(echartsRendererDefinition, LazyEChartsRenderer);

import type { Slot, SlotKey } from '@nop-chaos/flux-core';
import { createLazyRendererComponent, bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { TreeRenderer } from './tree-renderer.js';
import type { ChartSchema } from './chart-schemas.js';
import type { TreeSchema } from './schemas.js';

const LazyChartRenderer = createLazyRendererComponent<ChartSchema>(() =>
  import('./chart-renderer.js').then((m) => m.ChartRenderer),
);

export const chartAndTreeRendererBindings: RendererBinding[] = [
  bindComponent(
    {
      type: 'chart',
      displayName: 'Chart',
      category: 'data',
      sourcePackage: '@nop-chaos/flux-renderers-data',
      componentCapabilityContracts: [
        {
          id: 'resize',
          displayName: 'Resize',
          description: 'Request the current chart instance to recompute its layout.',
        },
      ],
      slots: {
        source: {
          key: 'source',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        series: {
          key: 'series',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        chartType: {
          key: 'chartType',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        xAxis: {
          key: 'xAxis',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        yAxis: {
          key: 'yAxis',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        height: {
          key: 'height',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        loading: {
          key: 'loading',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        empty: {
          key: 'empty',
          kind: 'region',
          regionKey: 'empty',
          valueFallback: true,
        },
        legend: {
          key: 'legend',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        stacked: {
          key: 'stacked',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        grid: {
          key: 'grid',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        colors: {
          key: 'colors',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        referenceLines: {
          key: 'referenceLines',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        band: {
          key: 'band',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        markers: {
          key: 'markers',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        brush: {
          key: 'brush',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        componentId: {
          key: 'componentId',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        onClick: {
          key: 'onClick',
          kind: 'event',
          payload: { kind: 'unknown' },
          authoring: {
            displayName: 'On Click',
            description:
              'Dispatched when the chart canvas is clicked (or activated via Enter/Space). Payload is the raw DOM event.',
          },
        },
        onHover: {
          key: 'onHover',
          kind: 'event',
          payload: { kind: 'unknown' },
          authoring: {
            displayName: 'On Hover',
            description:
              'Dispatched when the mouse enters the chart canvas. Payload is the raw DOM event.',
          },
        },
      } satisfies Record<SlotKey<ChartSchema>, Slot>,
      genericSlots: {
        title: {
          key: 'title',
          kind: 'region',
          regionKey: 'title',
          valueFallback: true,
        },
      },
    },
    LazyChartRenderer,
  ),
  bindComponent(
    {
      type: 'tree',
      displayName: 'Tree',
      category: 'data',
      sourcePackage: '@nop-chaos/flux-renderers-data',
      slots: {
        data: {
          key: 'data',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        childrenKey: {
          key: 'childrenKey',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        labelField: {
          key: 'labelField',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        keyField: {
          key: 'keyField',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        empty: {
          key: 'empty',
          kind: 'region',
          regionKey: 'empty',
          valueFallback: true,
        },
        initiallyExpanded: {
          key: 'initiallyExpanded',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        expandOnClickNode: {
          key: 'expandOnClickNode',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        statusPath: {
          key: 'statusPath',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        searchable: {
          key: 'searchable',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        showIcon: {
          key: 'showIcon',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        iconField: {
          key: 'iconField',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        showGuideLine: {
          key: 'showGuideLine',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        multiple: {
          key: 'multiple',
          kind: 'prop',
          shape: { kind: 'boolean' },
        },
        node: {
          key: 'node',
          kind: 'region',
          params: ['node', 'index', 'depth', 'key', 'parentNode'],
          isolate: false,
        },
      } satisfies Record<SlotKey<TreeSchema>, Slot>,
      genericSlots: {
        label: {
          key: 'label',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
        title: {
          key: 'title',
          kind: 'prop',
          shape: { kind: 'unknown' },
        },
      },
    },
    TreeRenderer,
  ),
];

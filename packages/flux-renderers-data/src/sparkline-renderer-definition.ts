import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { SparklineRenderer } from './sparkline-renderer.js';
import { validateSparklineSchema } from './sparkline-schema-validation.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { SparklineSchema } from './sparkline-schemas.js';
/**
 * `sparkline` renderer definition (自绘 SVG 迷你趋势图原子组件)。
 *
 * Extracted from `data-renderer-definitions.ts` to keep that file under the
 * 700-line lint cap (stat-tile precedent).
 */
export const sparklineRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'sparkline',
  displayName: 'Sparkline',
  category: 'data',
  sourcePackage: '@nop-chaos/flux-renderers-data',
  schemaValidator: validateSparklineSchema,
  slots: {
    data: {
      key: 'data',
      kind: 'prop',
      shape: { kind: 'array', item: { kind: 'number' } },
      authoring: {
        displayName: 'Data',
        description:
          'Mini trend data as number[] (or an expression resolving to one). Empty/invalid data degrades to an empty placeholder.',
        editorType: 'expression',
      },
    },
    width: {
      key: 'width',
      kind: 'prop',
      shape: { kind: 'number' },
      authoring: {
        displayName: 'Width',
        description: 'Canvas width in px. Defaults to 120.',
        editorType: 'number',
        defaultValue: 120,
      },
    },
    height: {
      key: 'height',
      kind: 'prop',
      shape: { kind: 'number' },
      authoring: {
        displayName: 'Height',
        description: 'Canvas height in px. Defaults to 32.',
        editorType: 'number',
        defaultValue: 32,
      },
    },
    color: {
      key: 'color',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [
          { kind: 'string' },
          {
            kind: 'object',
            fields: {
              status: {
                kind: 'union',
                anyOf: [
                  { kind: 'literal', value: 'up' },
                  { kind: 'literal', value: 'down' },
                  { kind: 'literal', value: 'neutral' },
                ],
              },
            },
          },
        ],
      },
      authoring: {
        displayName: 'Color',
        description:
          'Static stroke color, or { status } to resolve the trend-semantic CSS variable (up/down/neutral). Defaults to the direction derived from first vs last value.',
        editorType: 'object',
      },
    },
    fill: {
      key: 'fill',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: {
        displayName: 'Fill',
        description: 'Render a gradient fill below the line. Defaults to false.',
        editorType: 'switch',
        defaultValue: false,
      },
    },
    smooth: {
      key: 'smooth',
      kind: 'prop',
      shape: { kind: 'boolean' },
      authoring: {
        displayName: 'Smooth',
        description: 'Render a bezier-smoothed curve instead of a polyline. Defaults to false.',
        editorType: 'switch',
        defaultValue: false,
      },
    },
    min: {
      key: 'min',
      kind: 'prop',
      shape: { kind: 'number' },
      authoring: {
        displayName: 'Min',
        description: 'Explicit Y-domain lower bound. Defaults to the data minimum.',
        editorType: 'number',
      },
    },
    max: {
      key: 'max',
      kind: 'prop',
      shape: { kind: 'number' },
      authoring: {
        displayName: 'Max',
        description: 'Explicit Y-domain upper bound. Defaults to the data maximum.',
        editorType: 'number',
      },
    },
  } satisfies Record<SlotKey<SparklineSchema>, Slot>,
};

export const sparklineRendererBinding: RendererBinding = bindComponent(
  sparklineRendererDefinition,
  SparklineRenderer,
);

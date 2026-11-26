import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { StatTileRenderer } from './stat-tile-renderer.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { StatTileSchema } from './schemas.js';
/**
 * `stat-tile` renderer definition (BI KPI card).
 *
 * Extracted from `data-renderer-definitions.ts` to keep that file under the
 * 700-line lint cap.
 */
export const statTileRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'stat-tile',
  displayName: 'Stat Tile',
  category: 'data',
  sourcePackage: '@nop-chaos/flux-renderers-data',
  slots: {
    value: {
      key: 'value',
      kind: 'prop',
      shape: { kind: 'unknown' },
      authoring: {
        displayName: 'Value',
        description:
          'KPI number. Supports ${expr} expressions; null/undefined/non-numeric renders the `--` placeholder.',
        editorType: 'expression',
      },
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
    delta: {
      key: 'delta',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [
          { kind: 'number' },
          {
            kind: 'object',
            fields: {
              value: { kind: 'number' },
              label: { kind: 'string' },
              direction: {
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
        displayName: 'Delta',
        description:
          'Year-over-year / period-over-period change. A number is a percent (12.5 = +12.5%); an object adds an explicit label and direction.',
        editorType: 'object',
      },
    },
    sparkline: {
      key: 'sparkline',
      kind: 'prop',
      shape: { kind: 'array', item: { kind: 'number' } },
      authoring: {
        displayName: 'Sparkline',
        description:
          'Mini-chart data as number[] (or an expression resolving to one). Empty/invalid data degrades to no sparkline; the KPI number still renders.',
        editorType: 'expression',
      },
    },
    formatter: {
      key: 'formatter',
      kind: 'prop',
      shape: {
        kind: 'object',
        fields: {
          thousands: { kind: 'boolean' },
          decimals: { kind: 'number' },
        },
      },
      authoring: {
        displayName: 'Formatter',
        description: 'Number formatting: thousands separator and decimal places (defaults 0).',
        editorType: 'object',
      },
    },
    status: {
      key: 'status',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: [
          { kind: 'literal', value: 'up' },
          { kind: 'literal', value: 'down' },
          { kind: 'literal', value: 'neutral' },
        ],
      },
      authoring: {
        displayName: 'Status',
        description:
          'Explicit rise/fall color, overriding the delta sign derivation. up = positive color, down = negative color, neutral = muted.',
        editorType: 'select',
      },
    },
  } satisfies Record<SlotKey<StatTileSchema>, Slot>,
  genericSlots: {
    label: {
      key: 'label',
      kind: 'region',
      regionKey: 'label',
      valueFallback: true,
    },
  },
};

export const statTileRendererBinding: RendererBinding = bindComponent(
  statTileRendererDefinition,
  StatTileRenderer,
);

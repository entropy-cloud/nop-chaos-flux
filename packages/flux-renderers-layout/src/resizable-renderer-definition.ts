import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { ResizableRenderer } from './resizable-renderer.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { ResizableSchema } from './schemas.js';
/**
 * Capability contracts for collapsible resizable panels: `component:collapse` /
 * `component:expand` / `component:toggle` actions with `componentId` equal to a
 * panel's `id`/`key` drive the imperative react-resizable-panels API (same
 * contract family as dialog / drawer / palette surfaces).
 */
const resizablePanelCapabilityContracts = [
  {
    id: 'collapse',
    displayName: 'Collapse',
    description:
      'Collapse the resizable panel to its collapsedSize. No-op when already collapsed; returns { ok: true, skipped: true } in that case.',
  },
  {
    id: 'expand',
    displayName: 'Expand',
    description:
      'Expand a collapsed resizable panel back to its most recent size. No-op when already expanded; returns { ok: true, skipped: true } in that case.',
  },
  {
    id: 'toggle',
    displayName: 'Toggle',
    description: 'Toggle the resizable panel between collapsed and expanded states.',
  },
] as const;

export const resizableRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'resizable',
  displayName: 'Resizable',
  category: 'layout',
  sourcePackage: '@nop-chaos/flux-renderers-layout',
  componentCapabilityContracts: resizablePanelCapabilityContracts,
  slots: {
    direction: {
      key: 'direction',
      kind: 'prop',
      shape: {
        kind: 'union',
        anyOf: ['horizontal', 'vertical'].map((v) => ({ kind: 'literal', value: v })),
      },
      authoring: {
        displayName: 'Direction',
        description: "Split axis. Default 'horizontal' (side-by-side columns).",
        editorType: 'select',
        defaultValue: 'horizontal',
      },
    },
    persistStatePath: {
      key: 'persistStatePath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Persist State Path',
        description:
          'Scope path receiving the panel size percentages after each drag settle; seeded back on mount (corrupt values fall back to defaultSize). Omit for no persistence.',
        editorType: 'expression',
      },
    },
    panels: {
      key: 'panels',
      kind: 'prop',
      shape: {
        kind: 'array',
        item: {
          kind: 'schema-definition',
          fieldRules: {
            key: 'literal',
            defaultSize: 'literal',
            min: 'literal',
            max: 'literal',
            collapsible: 'literal',
            collapsedSize: 'literal',
            defaultCollapsed: 'literal',
            body: {
              kind: 'region',
              regionKey: 'bodyRegionKey',
              isolate: false,
            },
          },
        },
      },
      authoring: {
        displayName: 'Panels',
        description:
          'Split panes in order. key is required and unique; defaultSize/min/max are percentages; each panel body renders its own schema. A collapsible panel snaps to collapsedSize when dragged below min and exposes collapse/expand/toggle component methods (collapse/expand/toggle target the last-registered collapsible panel).',
        editorType: 'object-array',
      },
    },
  } satisfies Record<SlotKey<ResizableSchema>, Slot>,
  defaultSchema: {
    type: 'resizable',
    direction: 'horizontal',
    panels: [{ key: 'left', defaultSize: 30 }, { key: 'right' }],
  },
};

export const resizableRendererBinding: RendererBinding = bindComponent(
  resizableRendererDefinition,
  ResizableRenderer,
);

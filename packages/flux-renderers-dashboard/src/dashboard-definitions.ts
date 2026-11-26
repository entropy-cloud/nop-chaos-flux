import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { DashboardRenderer } from './dashboard-renderer.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { DashboardLayoutSchema } from './schemas.js';
/** dashboard 运行态 renderer definition（编辑态 `dashboard-editor` 见 editor/）。 */
export const dashboardRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'dashboard',
  displayName: 'Dashboard',
  category: 'layout',
  sourcePackage: '@nop-chaos/flux-renderers-dashboard',
  slots: {
    panels: {
      key: 'panels',
      kind: 'prop',
      shape: {
        kind: 'array',
        item: {
          kind: 'schema-definition',
          fieldRules: {
            id: 'prop',
            type: 'prop',
            title: 'prop',
            x: 'prop',
            y: 'prop',
            w: 'prop',
            h: 'prop',
            props: 'prop',
            source: 'prop',
          },
        },
      },
      authoring: {
        displayName: 'Panels',
        description:
          'Dashboard panel list. Each panel: { id, type, x, y, w, h, title?, props?, source? }. Grid coordinates (x/y/w/h) are shared between edit and runtime.',
        editorType: 'object-array',
      },
    },
    cols: {
      key: 'cols',
      kind: 'prop',
      shape: { kind: 'number' },
      authoring: {
        displayName: 'Columns',
        description: 'Grid column count (default 12).',
        editorType: 'expression',
      },
    },
    rowHeight: {
      key: 'rowHeight',
      kind: 'prop',
      shape: { kind: 'number' },
      authoring: {
        displayName: 'Row Height',
        description: 'Grid row height in px (default 40).',
        editorType: 'expression',
      },
    },
    gap: {
      key: 'gap',
      kind: 'prop',
      shape: { kind: 'number' },
      authoring: {
        displayName: 'Gap',
        description: 'Panel gap in px (default 8).',
        editorType: 'expression',
      },
    },
    height: {
      key: 'height',
      kind: 'prop',
      shape: { kind: 'number' },
      authoring: {
        displayName: 'Height',
        description: 'Canvas height in px (default derived from panel bounds).',
        editorType: 'expression',
      },
    },
    empty: {
      key: 'empty',
      kind: 'region',
      regionKey: 'empty',
      valueFallback: true,
    },
  } satisfies Record<SlotKey<DashboardLayoutSchema>, Slot>,
};

export const dashboardRendererBinding: RendererBinding = bindComponent(
  dashboardRendererDefinition,
  DashboardRenderer,
);

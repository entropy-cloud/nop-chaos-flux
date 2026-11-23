import type { RendererDefinition } from '@nop-chaos/flux-core';
import { DashboardRenderer } from './dashboard-renderer.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
/** dashboard 运行态 renderer definition（编辑态 `dashboard-editor` 见 editor/）。 */
export const dashboardRendererDefinition: RendererDefinition = {unknownPropPolicy: 'closed',
  
  type: 'dashboard',
  displayName: 'Dashboard',
  category: 'layout',
  sourcePackage: '@nop-chaos/flux-renderers-dashboard',
    fields: [
    {
      key: 'panels',
      kind: 'prop',
      contract: {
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
        displayName: 'Panels',
        description:
          'Dashboard panel list. Each panel: { id, type, x, y, w, h, title?, props?, source? }. Grid coordinates (x/y/w/h) are shared between edit and runtime.',
        editorType: 'object-array',
      },
    },
    {
      key: 'cols',
      kind: 'prop',
      contract: {
        shape: { kind: 'number' },
        displayName: 'Columns',
        description: 'Grid column count (default 12).',
        editorType: 'expression',
      },
    },
    {
      key: 'rowHeight',
      kind: 'prop',
      contract: {
        shape: { kind: 'number' },
        displayName: 'Row Height',
        description: 'Grid row height in px (default 40).',
        editorType: 'expression',
      },
    },
    {
      key: 'gap',
      kind: 'prop',
      contract: {
        shape: { kind: 'number' },
        displayName: 'Gap',
        description: 'Panel gap in px (default 8).',
        editorType: 'expression',
      },
    },
    {
      key: 'height',
      kind: 'prop',
      contract: {
        shape: { kind: 'number' },
        displayName: 'Height',
        description: 'Canvas height in px (default derived from panel bounds).',
        editorType: 'expression',
      },
    },
    { key: 'empty', kind: 'region', valueFallback: true, regionKey: 'empty' },
  ],
};

export const dashboardRendererBinding: RendererBinding = bindComponent(dashboardRendererDefinition, DashboardRenderer);

import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { DashboardEditorRenderer } from './dashboard-editor-renderer.js';
import { dashboardEditorHostContract } from './dashboard-editor-manifest.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { DashboardEditorSchema } from './dashboard-editor-renderer.tsx';
/** dashboard editor renderer definition（编辑态：palette/canvas/inspector + editor-core 会话）。 */
export const dashboardEditorRendererDefinition: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'dashboard-editor',
  displayName: 'Dashboard Editor',
  category: 'layout',
  sourcePackage: '@nop-chaos/flux-renderers-dashboard',
  rendererClass: 'domain-host-renderer',
  hostContract: dashboardEditorHostContract,
  // P1-MA9.2-001 (plan 748): capability declarations aligned with editor-core undo/redo/save.
  componentCapabilityContracts: [
    { id: 'undo', displayName: 'Undo', description: 'Undo the last editor operation.' },
    { id: 'redo', displayName: 'Redo', description: 'Redo the last undone editor operation.' },
    { id: 'save', displayName: 'Save', description: 'Serialize and persist the dashboard layout.' },
    {
      id: 'getLayout',
      displayName: 'Get Layout',
      description: 'Return the current working layout panels.',
      // arm9 R1: implemented in use-dashboard-editor-handles.ts (was declared-only).
      args: { kind: 'object', fields: {} },
      result: {
        kind: 'array',
        item: {
          kind: 'object',
          fields: {
            id: { kind: 'string' },
            type: { kind: 'string' },
            x: { kind: 'number' },
            y: { kind: 'number' },
            w: { kind: 'number' },
            h: { kind: 'number' },
            title: { kind: 'string' },
          },
        },
      },
    },
    {
      id: 'setMode',
      displayName: 'Set Mode',
      description: 'Switch between edit and preview mode.',
      // arm9 R1: implemented in use-dashboard-editor-handles.ts (was declared-only).
      args: {
        kind: 'object',
        fields: {
          mode: {
            kind: 'union',
            anyOf: ['edit', 'preview'].map((v) => ({ kind: 'literal', value: v })),
          },
        },
      },
    },
  ],
  slots: {
    layout: {
      key: 'layout',
      kind: 'prop',
      shape: { kind: 'unknown' },
      authoring: {
        displayName: 'Layout',
        description:
          'Initial layout document: { panels: [{ id, type, x, y, w, h, title?, props?, source? }] } (object or JSON string; expression usable).',
        editorType: 'expression',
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
        description: 'Canvas height in px (default 600).',
        editorType: 'expression',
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
        description: 'Initial editor mode (default edit).',
        editorType: 'select',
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
        description: 'manual (default): explicit Save commits; auto: every change commits.',
        editorType: 'select',
        defaultValue: 'manual',
      },
    },
    onSave: {
      key: 'onSave',
      kind: 'event',
      payload: {
        kind: 'object',
        fields: {
          serialized: { kind: 'string' },
        },
      },
      authoring: {
        displayName: 'On Save',
        description:
          'Dispatched as dashboard-editor:save after a successful commit. Payload: { serialized }.',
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
        displayName: 'On Error',
        description:
          'Dispatched as dashboard-editor:error when a save fails. Payload: { code, message }.',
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
          dirty: { kind: 'boolean' },
          selection: { kind: 'array', item: { kind: 'string' } },
          mode: { kind: 'string' },
        },
      },
      authoring: {
        displayName: 'Session Change',
        description:
          'Dispatched as dashboard-editor:sessionChange on any session notify (P3.2 minimal event set). Payload: session summary.',
      },
    },
    onModeChange: {
      key: 'onModeChange',
      kind: 'event',
      payload: {
        kind: 'object',
        fields: {
          mode: { kind: 'string' },
        },
      },
      authoring: {
        displayName: 'Mode Change',
        description:
          'Dispatched as dashboard-editor:modeChange when the editor switches edit/preview (P3.2). Payload: { mode }.',
      },
    },
    statusPath: {
      key: 'statusPath',
      kind: 'prop',
      shape: { kind: 'string' },
      authoring: {
        displayName: 'Status Path',
        description:
          'Host runtime status publication path (P3.3): {kind, dirty, busy, error, canUndo, canRedo, selectionCount}.',
        editorType: 'expression',
      },
    },
  } satisfies Record<SlotKey<DashboardEditorSchema>, Slot>,
};

export const dashboardEditorRendererBinding: RendererBinding = bindComponent(
  dashboardEditorRendererDefinition,
  DashboardEditorRenderer,
);

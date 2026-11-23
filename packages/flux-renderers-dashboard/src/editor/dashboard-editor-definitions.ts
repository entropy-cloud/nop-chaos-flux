import type { RendererDefinition } from '@nop-chaos/flux-core';
import { DashboardEditorRenderer } from './dashboard-editor-renderer.js';
import { dashboardEditorHostContract } from './dashboard-editor-manifest.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
/** dashboard editor renderer definition（编辑态：palette/canvas/inspector + editor-core 会话）。 */
export const dashboardEditorRendererDefinition: RendererDefinition = {unknownPropPolicy: 'closed',
  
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
    { id: 'setMode', displayName: 'Set Mode', description: 'Switch between edit and preview mode.' },
  ],
  fields: [
    {
      key: 'layout',
      kind: 'prop',
      contract: {
        shape: { kind: 'unknown' },
        displayName: 'Layout',
        description:
          'Initial layout document: { panels: [{ id, type, x, y, w, h, title?, props?, source? }] } (object or JSON string; expression usable).',
        editorType: 'expression',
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
        description: 'Canvas height in px (default 600).',
        editorType: 'expression',
      },
    },
    {
      key: 'mode',
      kind: 'prop',
      contract: {
        shape: {
          kind: 'union',
          anyOf: [
            { kind: 'literal', value: 'edit' },
            { kind: 'literal', value: 'preview' },
          ],
        },
        displayName: 'Mode',
        description: 'Initial editor mode (default edit).',
        editorType: 'select',
      },
    },
    {
      key: 'commitPolicy',
      kind: 'prop',
      contract: {
        shape: {
          kind: 'union',
          anyOf: [
            { kind: 'literal', value: 'manual' },
            { kind: 'literal', value: 'auto' },
          ],
        },
        displayName: 'Commit Policy',
        description: 'manual (default): explicit Save commits; auto: every change commits.',
        editorType: 'select',
        defaultValue: 'manual',
      },
    },
    {
      key: 'onSave',
      kind: 'event',
      contract: {
        displayName: 'On Save',
        description:
          'Dispatched as dashboard-editor:save after a successful commit. Payload: { serialized }.',
        payload: {
          kind: 'object',
          fields: {
            serialized: { kind: 'string' },
          },
        },
      },
    },
    {
      key: 'onError',
      kind: 'event',
      contract: {
        displayName: 'On Error',
        description:
          'Dispatched as dashboard-editor:error when a save fails. Payload: { code, message }.',
        payload: {
          kind: 'object',
          fields: {
            code: { kind: 'string' },
            message: { kind: 'string' },
          },
        },
      },
    },
    {
      key: 'onSessionChange',
      kind: 'event',
      contract: {
        displayName: 'Session Change',
        description:
          'Dispatched as dashboard-editor:sessionChange on any session notify (P3.2 minimal event set). Payload: session summary.',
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
      },
    },
    {
      key: 'onModeChange',
      kind: 'event',
      contract: {
        displayName: 'Mode Change',
        description:
          'Dispatched as dashboard-editor:modeChange when the editor switches edit/preview (P3.2). Payload: { mode }.',
        payload: {
          kind: 'object',
          fields: {
            mode: { kind: 'string' },
          },
        },
      },
    },
    {
      key: 'statusPath',
      kind: 'prop',
      contract: {
        shape: { kind: 'string' },
        displayName: 'Status Path',
        description: 'Host runtime status publication path (P3.3): {kind, dirty, busy, error, canUndo, canRedo, selectionCount}.',
        editorType: 'expression',
      },
    },
  ],
};

export const dashboardEditorRendererBinding: RendererBinding = bindComponent(dashboardEditorRendererDefinition, DashboardEditorRenderer);

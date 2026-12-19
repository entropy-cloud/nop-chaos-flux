import { defineRendererFamily } from '@nop-chaos/flux-core';
import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import { DiffViewRenderer } from './diff-view-renderer.js';
import type { DiffViewSchema } from '../schemas.js';
import type { Slot, SlotKey } from '@nop-chaos/flux-core';

/**
 * RM-5 (plan 607) sibling-extraction precedent (wizard-renderer-definition /
 * list-renderer-definition): the diff-view definition's absorbed event
 * contracts pushed `content-renderer-definitions.ts` past the 700-line cap.
 */
const defineDiffViewRenderer = defineRendererFamily({
  sourcePackage: '@nop-chaos/flux-renderers-content',
  defaultSchema: (type) => ({ type }),
});

export const diffViewRendererBinding: RendererBinding = bindComponent(
  defineDiffViewRenderer({
    unknownPropPolicy: 'closed',

    type: 'diff-view',
    displayName: 'Diff View',
    category: 'content',
    defaultSchema: { type: 'diff-view', viewType: 'split', showLineNumbers: true },
    componentCapabilityContracts: [
      {
        id: 'toggleViewType',
        displayName: 'Toggle View Type',
        description:
          'Toggle between split and unified view (dispatches the schema reaction on invoke).',
        result: {
          kind: 'object',
          fields: { viewType: { kind: 'string' } },
        },
      },
      {
        id: 'setViewType',
        displayName: 'Set View Type',
        description:
          'Set the single-file view type to split or unified (dispatches the schema reaction on invoke).',
        args: {
          kind: 'object',
          fields: {
            viewType: {
              kind: 'union',
              anyOf: ['split', 'unified'].map((v) => ({ kind: 'literal', value: v })),
            },
          },
        },
        result: {
          kind: 'object',
          fields: { viewType: { kind: 'string' } },
        },
      },
      {
        id: 'expandAll',
        displayName: 'Expand All',
        description: 'Expand all folded hunks (dispatches the schema reaction on invoke).',
      },
      {
        id: 'collapseAll',
        displayName: 'Collapse All',
        description: 'Collapse all expanded hunks (dispatches the schema reaction on invoke).',
      },
    ],
    slots: {
      oldContent: {
        key: 'oldContent',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      newContent: {
        key: 'newContent',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      middleContent: {
        key: 'middleContent',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      files: {
        key: 'files',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      activeFileIndex: {
        key: 'activeFileIndex',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      language: {
        key: 'language',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      viewType: {
        key: 'viewType',
        kind: 'prop',
        shape: {
          kind: 'union',
          anyOf: ['split', 'unified'].map((v) => ({ kind: 'literal', value: v })),
        },
        authoring: {
          displayName: 'View Type',
          editorType: 'select',
          defaultValue: 'split',
        },
      },
      showLineNumbers: {
        key: 'showLineNumbers',
        kind: 'prop',
        shape: { kind: 'boolean' },
        authoring: { displayName: 'Show Line Numbers' },
      },
      showInlineDiff: {
        key: 'showInlineDiff',
        kind: 'prop',
        shape: { kind: 'boolean' },
        authoring: { displayName: 'Show Inline Diff' },
      },
      defaultCollapsedLines: {
        key: 'defaultCollapsedLines',
        kind: 'prop',
        shape: { kind: 'unknown' },
      },
      wrapLines: {
        key: 'wrapLines',
        kind: 'prop',
        shape: { kind: 'boolean' },
      },
      onLineClick: {
        key: 'onLineClick',
        kind: 'event',
        payload: {
          kind: 'object',
          fields: {
            lineNumber: { kind: 'number' },
            side: { kind: 'string' },
            type: { kind: 'string' },
          },
        },
        authoring: {
          displayName: 'On Line Click',
          description:
            'Dispatched when a diff line is clicked (split/unified/three-column panes). Payload: { lineNumber, side, type } — side is old|new (split/unified) or old|middle|new (three-column); type is the row diff type (add|delete|context, or the three-way row types in three-column mode).',
        },
      },
      onHunkExpand: {
        key: 'onHunkExpand',
        kind: 'event',
        payload: {
          kind: 'object',
          fields: {
            type: { kind: 'literal', value: 'diff:hunk-expand' },
            hunkIndex: { kind: 'number' },
            expanded: { kind: 'boolean' },
          },
        },
        authoring: {
          displayName: 'On Hunk Expand',
          description:
            "Dispatched when a folded hunk is expanded or an expanded hunk is collapsed. Payload: { hunkIndex, expanded }; the canonical `type: 'diff:hunk-expand'` discriminator rides on the emitted event object.",
        },
      },
      toggleViewType: {
        key: 'toggleViewType',
        kind: 'reaction',
      },
      setViewType: {
        key: 'setViewType',
        kind: 'reaction',
      },
      expandAll: {
        key: 'expandAll',
        kind: 'reaction',
      },
      collapseAll: {
        key: 'collapseAll',
        kind: 'reaction',
      },
    } satisfies Record<SlotKey<DiffViewSchema>, Slot>,
  }),
  DiffViewRenderer,
);

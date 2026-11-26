import type { RendererDefinition, Slot, SlotKey } from '@nop-chaos/flux-core';
import { PaginationRenderer } from './pagination-renderer.js';
import { StatisticsRenderer } from './statistics-renderer.js';

import { bindComponent } from '@nop-chaos/flux-react';
import type { RendererBinding } from '@nop-chaos/flux-react';
import type { StatisticsSchema } from './schemas.js';
import type { PaginationSchema } from './schemas.js';
/**
 * W2a data-composition renderer definitions (pagination + statistics).
 *
 * Extracted from `data-renderer-definitions.ts` to keep that file under the
 * 700-line lint cap.
 */
export const w2aDataCompositionBindings: RendererBinding[] = [
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'pagination',
      displayName: 'Pagination',
      category: 'data',
      sourcePackage: '@nop-chaos/flux-renderers-data',
      slots: {
        currentPage: {
          key: 'currentPage',
          kind: 'prop',
          shape: { kind: 'number' },
          authoring: {
            displayName: 'Current Page',
            description:
              'Current page number (1-based). Out-of-range values are normalized to [1, totalPages].',
            editorType: 'expression',
            defaultValue: 1,
          },
        },
        pageSize: {
          key: 'pageSize',
          kind: 'prop',
          shape: { kind: 'number' },
          authoring: {
            displayName: 'Page Size',
            description: 'Items per page. Defaults to 10.',
            editorType: 'expression',
            defaultValue: 10,
          },
        },
        total: {
          key: 'total',
          kind: 'prop',
          shape: { kind: 'number' },
          authoring: {
            displayName: 'Total',
            description: 'Total item count used to derive totalPages = ceil(total / pageSize).',
            editorType: 'expression',
          },
        },
        pageSizeOptions: {
          key: 'pageSizeOptions',
          kind: 'prop',
          shape: { kind: 'array', item: { kind: 'number' } },
          authoring: {
            displayName: 'Page Size Options',
            description:
              'Selectable page sizes when mode is "with-page-size". Defaults to [10, 20, 50, 100].',
            editorType: 'expression',
          },
        },
        mode: {
          key: 'mode',
          kind: 'prop',
          shape: {
            kind: 'union',
            anyOf: [
              { kind: 'literal', value: 'simple' },
              { kind: 'literal', value: 'with-page-size' },
            ],
          },
          authoring: {
            displayName: 'Mode',
            description:
              'simple = page numbers only; with-page-size = includes a page-size selector.',
            editorType: 'select',
            defaultValue: 'simple',
          },
        },
        statusPath: {
          key: 'statusPath',
          kind: 'prop',
          shape: { kind: 'string' },
          authoring: {
            displayName: 'Status Path',
            description: 'Scope path publishing a read-only pagination summary.',
            editorType: 'expression',
          },
        },
        onChange: {
          key: 'onChange',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              currentPage: { kind: 'number' },
              pageSize: { kind: 'number' },
              total: { kind: 'number' },
            },
          },
          authoring: {
            displayName: 'On Change',
            description:
              'Dispatched when currentPage changes (page click, prev/next, or page-size reset). Payload: { currentPage, pageSize, total }. Reports the normalized page value.',
          },
        },
        onPageSizeChange: {
          key: 'onPageSizeChange',
          kind: 'event',
          payload: {
            kind: 'object',
            fields: {
              pageSize: { kind: 'number' },
              currentPage: { kind: 'number' },
              totalPages: { kind: 'number' },
              total: { kind: 'number' },
            },
          },
          authoring: {
            displayName: 'On Page Size Change',
            description:
              'Dispatched when the page size is changed via the selector. Resets currentPage to 1 to avoid empty pages. Payload: { pageSize, currentPage, totalPages, total }.',
          },
        },
      } satisfies Record<SlotKey<PaginationSchema>, Slot>,
    },
    PaginationRenderer,
  ),
  bindComponent(
    {
      unknownPropPolicy: 'closed',

      type: 'statistics',
      displayName: 'Statistics',
      category: 'data',
      sourcePackage: '@nop-chaos/flux-renderers-data',
      slots: {
        total: {
          key: 'total',
          kind: 'prop',
          shape: { kind: 'number' },
          authoring: {
            displayName: 'Total',
            description: 'Total item count to display.',
            editorType: 'expression',
          },
        },
      } satisfies Record<SlotKey<StatisticsSchema>, Slot>,
    },
    StatisticsRenderer,
  ),
];

export const w2aDataCompositionDefinitions: RendererDefinition[] = w2aDataCompositionBindings.map(
  (binding) => binding.definition,
);

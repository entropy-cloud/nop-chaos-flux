import type { RendererDefinition } from '@nop-chaos/flux-core';
import { firstCompiledRoot, createRendererRegistry } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createSchemaCompiler } from '../index.js';

export function createCompiler(...definitions: RendererDefinition[]) {
  return createSchemaCompiler({
    registry: createRendererRegistry(definitions),
    expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
  });
}

export function compileNode(
  compiler: ReturnType<typeof createSchemaCompiler>,
  schema: Record<string, unknown>,
) {
  const compiled = compiler.compile(schema as any);
  return firstCompiledRoot(compiled)!;
}

export const dialogRenderer: RendererDefinition = {
  type: 'dialog',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
    actions: {
      key: 'actions',
      kind: 'region',
      regionKey: 'actions',
    },
    onOpen: {
      key: 'onOpen',
      kind: 'event',
    },
    onClose: {
      key: 'onClose',
      kind: 'event',
    },
    container: {
      key: 'container',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    showMask: {
      key: 'showMask',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
  genericSlots: {
    title: {
      key: 'title',
      kind: 'region',
      regionKey: 'title',
      valueFallback: true,
    },
  },
};

export const drawerRenderer: RendererDefinition = {
  type: 'drawer',
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
    actions: {
      key: 'actions',
      kind: 'region',
      regionKey: 'actions',
    },
    onOpen: {
      key: 'onOpen',
      kind: 'event',
    },
    onClose: {
      key: 'onClose',
      kind: 'event',
    },
    container: {
      key: 'container',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    showMask: {
      key: 'showMask',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
  genericSlots: {
    title: {
      key: 'title',
      kind: 'region',
      regionKey: 'title',
      valueFallback: true,
    },
  },
};

export const loopRenderer: RendererDefinition = {
  type: 'loop',
  defaultSchema: { type: 'loop', body: [] },
  slots: {
    empty: {
      key: 'empty',
      kind: 'region',
      regionKey: 'empty',
    },
    items: {
      key: 'items',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    itemName: {
      key: 'itemName',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    indexName: {
      key: 'indexName',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    keyName: {
      key: 'keyName',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    itemData: {
      key: 'itemData',
      kind: 'prop',
      shape: { kind: 'unknown' },
      lazyEval: true,
      params: ['item', 'index', 'key'],
    },
    keyBy: {
      key: 'keyBy',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    body: {
      key: 'body',
      kind: 'region',
      params: ['item', 'index'],
    },
  },
};

export const recurseRenderer: RendererDefinition = {
  type: 'recurse',
  slots: {
    items: {
      key: 'items',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    itemName: {
      key: 'itemName',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    indexName: {
      key: 'indexName',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    keyName: {
      key: 'keyName',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    itemData: {
      key: 'itemData',
      kind: 'prop',
      shape: { kind: 'unknown' },
      lazyEval: true,
      params: ['item', 'index', 'key'],
    },
    keyBy: {
      key: 'keyBy',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    maxDepth: {
      key: 'maxDepth',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
  },
};

export const tabsRenderer: RendererDefinition = {
  unknownPropPolicy: 'closed',

  type: 'tabs',
  slots: {
    toolbar: {
      key: 'toolbar',
      kind: 'region',
      regionKey: 'toolbar',
    },
    onChange: {
      key: 'onChange',
      kind: 'event',
    },
    items: {
      key: 'items',
      kind: 'prop',
      shape: {
        kind: 'array',
        item: {
          kind: 'schema-definition',
          fieldRules: {
            label: { kind: 'region', regionKey: 'labelRegionKey' },
            title: {
              kind: 'region',
              regionKey: 'titleRegionKey',
              params: ['item', 'index', 'key'],
              isolate: true,
            },
            body: {
              kind: 'region',
              regionKey: 'bodyRegionKey',
              params: ['item', 'index', 'key'],
              isolate: true,
            },
            toolbar: {
              kind: 'region',
              regionKey: 'toolbarRegionKey',
              params: ['item', 'index', 'key'],
              isolate: true,
            },
            disabled: 'literal',
          },
        },
      },
      authoring: { displayName: 'Items' },
    },
  },
};

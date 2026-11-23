import type { HostCapabilityProjectionManifest, RendererDefinition } from '@nop-chaos/flux-core';
import { createRendererRegistry } from '@nop-chaos/flux-core';
import { createExpressionCompiler, createFormulaCompiler } from '@nop-chaos/flux-formula';
import { createSchemaCompiler } from './index.js';

export const strictTextRenderer: RendererDefinition = {unknownPropPolicy: 'closed',
  
  type: 'strict-text',
  fields: [{ key: 'text', kind: 'prop', contract: { shape: { kind: 'unknown' }, displayName: 'text' } }],
};

export const actionHostRenderer: RendererDefinition = {
  type: 'action-host',
  fields: [{ key: 'onClick', kind: 'event' }],
};

export const openRenderer: RendererDefinition = {
  type: 'open-renderer',
  fields: [{ key: 'label', kind: 'prop' }],
};

export const designerManifest: HostCapabilityProjectionManifest = {
  family: 'designer',
  version: '1.0.0',
  projection: {
    fields: {
      doc: { schema: { kind: 'object', fields: {} } },
      activeNode: {
        schema: { kind: 'union', anyOf: [{ kind: 'null' }, { kind: 'object', fields: {} }] },
      },
    },
  },
  capabilities: {
    namespace: 'designer',
    methods: {
      addNode: {
        args: {
          kind: 'object',
          fields: {
            nodeType: { kind: 'string' },
          },
        },
      },
    },
  },
};

export function createCompiler(...definitions: RendererDefinition[]) {
  return createSchemaCompiler({
    registry: createRendererRegistry(definitions),
    expressionCompiler: createExpressionCompiler(createFormulaCompiler()),
  });
}

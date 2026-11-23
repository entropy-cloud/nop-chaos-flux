import type { RendererDefinition } from '@nop-chaos/flux-core';
import { createCompiler, designerManifest } from './schema-compiler-diagnostics.test-support.js';

export { createCompiler, designerManifest };

export const eventRenderer: RendererDefinition = {unknownPropPolicy: 'closed',
  
  type: 'event-text',
  fields: [
    { key: 'text', kind: 'prop', contract: { shape: { kind: 'unknown' }, displayName: 'text' } },
    { key: 'onClick', kind: 'event' },
  ],
};

export const pageRenderer: RendererDefinition = {
  type: 'page',
  fields: [{ key: 'body', kind: 'region', regionKey: 'body' }],
};

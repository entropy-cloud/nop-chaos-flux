import React from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CompiledSchema, RendererPlugin, SchemaInput } from '@nop-chaos/flux-core';
import {
  createDefaultFluxEnv,
  createFluxRendererRegistry,
  createFluxSchemaRendererWithRegistry,
  type FluxSchemaRendererProps,
} from '../index.js';

describe('@nop-chaos/flux facade schemaRevision provenance forwarding', () => {
  it('forwards distinct schemaRevision values to distinct compiled outputs and omits revision when absent', () => {
    const compiledSnapshots: Array<{ snapshotId?: CompiledSchema['snapshotId']; schemaUrl?: string; schemaRevision?: string }> = [];
    const observerPlugin: RendererPlugin = {
      name: 'revision-observer',
      afterCompile(compiled: CompiledSchema) {
        compiledSnapshots.push({
          snapshotId: compiled.snapshotId,
          schemaUrl: compiled.schemaUrl,
          schemaRevision: compiled.schemaRevision,
        });
        return compiled;
      },
    };

    const registry = createFluxRendererRegistry();
    const FluxRenderer = createFluxSchemaRendererWithRegistry(registry);
    const env = createDefaultFluxEnv();
    const sharedSchema: SchemaInput = {
      type: 'page',
      body: [{ type: 'text', text: 'MES Work Reporting' }],
    };

    const baseProps: Omit<FluxSchemaRendererProps, 'schemaRevision'> = {
      schema: sharedSchema,
      schemaUrl: 'asset://mes/work-reporting.json',
      env,
      plugins: [observerPlugin],
    };

    const { rerender, unmount } = render(<FluxRenderer {...baseProps} schemaRevision="rev-100" />);
    expect(compiledSnapshots).toHaveLength(1);
    expect(compiledSnapshots[0]).toMatchObject({
      schemaUrl: 'asset://mes/work-reporting.json',
      schemaRevision: 'rev-100',
    });

    // Re-rendering with the exact same schema object but a new schemaRevision must recompile with rev-200
    rerender(<FluxRenderer {...baseProps} schemaRevision="rev-200" />);
    expect(compiledSnapshots).toHaveLength(2);
    expect(compiledSnapshots[1]).toMatchObject({
      schemaUrl: 'asset://mes/work-reporting.json',
      schemaRevision: 'rev-200',
    });
    expect(compiledSnapshots[1]!.snapshotId).not.toBe(compiledSnapshots[0]!.snapshotId);

    // Omitting schemaRevision must NOT fabricate a revision or keep rev-200
    rerender(<FluxRenderer {...baseProps} />);
    expect(compiledSnapshots).toHaveLength(3);
    expect(compiledSnapshots[2]!.schemaRevision).toBeUndefined();
    expect(compiledSnapshots[2]!.snapshotId).not.toBe(compiledSnapshots[1]!.snapshotId);

    unmount();
  });
});

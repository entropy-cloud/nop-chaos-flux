import React from 'react';
import { describe, expect, it } from 'vitest';
import type { DesignerCore } from '@nop-chaos/flow-designer-core';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { render, waitFor } from '@testing-library/react';
import {
  createDesignerPageSchemaRenderer,
  createRendererEnv,
  createTreeTestConfig,
  getCreateTreeDesignerCoreMock,
  getLatestCreatedTreeDesignerCore,
} from './designer-page.test-support.js';

const treeDocument = {
  id: 'tree-readonly',
  kind: 'test-tree',
  name: 'Readonly Tree',
  version: '1.0.0',
  root: {
    id: 'start',
    type: 'start',
    data: { label: 'Start' },
  },
};

// arm6 P1-MA1.5-004: tree mode must construct its core with
// { readonly: readOnly } — otherwise readOnly: true pages silently bypass the
// readonly contract (core.getSnapshot().readonly === false).
describe('DesignerPageRenderer tree mode readonly passthrough', () => {
  it('creates the tree core with readonly: true when schema readOnly is true', async () => {
    const SchemaRenderer = createDesignerPageSchemaRenderer();
    const createTreeDesignerCoreMock = getCreateTreeDesignerCoreMock();
    const config = createTreeTestConfig();

    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://flow/tree-readonly"
        schema={{
          type: 'designer-page',
          treeDocument,
          config,
          readOnly: true,
        }}
        env={createRendererEnv()}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    await waitFor(() => {
      expect(container.querySelectorAll('.react-flow__node').length).toBeGreaterThan(0);
    });

    expect(createTreeDesignerCoreMock).toHaveBeenCalledTimes(1);
    expect(createTreeDesignerCoreMock.mock.calls[0][2]).toEqual({ readonly: true });
    const core = getLatestCreatedTreeDesignerCore() as DesignerCore | undefined;
    expect(core?.getSnapshot().readonly).toBe(true);
  });

  it('creates the tree core as editable when readOnly is not set', async () => {
    const SchemaRenderer = createDesignerPageSchemaRenderer();
    const createTreeDesignerCoreMock = getCreateTreeDesignerCoreMock();
    const config = createTreeTestConfig();

    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://flow/tree-editable"
        schema={{
          type: 'designer-page',
          treeDocument,
          config,
        }}
        env={createRendererEnv()}
        formulaCompiler={createFormulaCompiler()}
      />,
    );

    await waitFor(() => {
      expect(container.querySelectorAll('.react-flow__node').length).toBeGreaterThan(0);
    });

    expect(createTreeDesignerCoreMock.mock.calls[0][2]).toEqual({ readonly: false });
    const core = getLatestCreatedTreeDesignerCore() as DesignerCore | undefined;
    expect(core?.getSnapshot().readonly).toBe(false);
  });
});

import React from 'react';
import { describe, expect, it } from 'vitest';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { render, waitFor } from '@testing-library/react';
import {
  createDesignerPageSchemaRenderer,
  createGraphTestConfig,
  createRendererEnv,
  getCreateDesignerCoreMock,
} from './designer-page.test-support.js';

// P0-MA3.1-001 regression: after a palette/programmatic addNode the toolbar's
// schema-driven disabled templates (`${!canUndo}` / `${!isDirty}`) must
// re-resolve. The chain is core.subscribe → DesignerPageBody statusSnapshot →
// useHostScope projection replace → DesignerToolbarContent re-evaluation; the
// historical defect was the toolbar never re-rendering after the projection
// replace (undo/redo/save stuck disabled, dirty badge frozen).
describe('DesignerPage toolbar reactivity (P0-MA3.1-001)', () => {
  it('enables schema-driven undo/save buttons after addNode mutates the document', async () => {
    const SchemaRenderer = createDesignerPageSchemaRenderer();
    const config: ReturnType<typeof createGraphTestConfig> & { toolbar?: unknown } = {
      ...createGraphTestConfig(),
      toolbar: {
        items: [
          { type: 'button', label: 'Undo', action: 'designer:undo', disabled: '${!canUndo}' },
          { type: 'button', label: 'Save', action: 'designer:save', disabled: '${!isDirty}' },
        ],
      },
    };

    const { container } = render(
      <React.StrictMode>
        <SchemaRenderer
          schemaUrl="test://flow/toolbar-reactivity"
          schema={{
            type: 'designer-page',
            document: {
              id: 'toolbar-reactivity',
              name: 'Toolbar Reactivity',
              nodes: [
                { id: 'start', type: 'task', position: { x: 0, y: 0 }, data: { label: 'Start' } },
              ],
              edges: [],
            },
            config,
          }}
          env={createRendererEnv()}
          formulaCompiler={createFormulaCompiler()}
        />
      </React.StrictMode>,
    );

    await waitFor(() => {
      expect(container.querySelectorAll('.react-flow__node').length).toBeGreaterThan(0);
    });

    const undoButton = () =>
      [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Undo') as
        | HTMLButtonElement
        | undefined;
    const saveButton = () =>
      [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Save') as
        | HTMLButtonElement
        | undefined;

    expect(undoButton()).toBeTruthy();
    expect(undoButton()!.disabled).toBe(true);
    expect(saveButton()!.disabled).toBe(true);

    // Under React.StrictMode the render is double-invoked and more than one
    // core instance may be constructed; the rendered tree keeps exactly one of
    // them. Mutate every created instance so the assertion is independent of
    // which one React kept (in production only one is ever created).
    const createdCores = getCreateDesignerCoreMock()
      .mock.results.map((result) => result.value)
      .filter(Boolean) as Array<ReturnType<typeof getLatestCreatedDesignerCore>>;
    expect(createdCores.length).toBeGreaterThan(0);
    for (const core of createdCores) {
      core!.addNode('task', { x: 200, y: 120 });
    }

    await waitFor(() => {
      expect(undoButton()!.disabled).toBe(false);
      expect(saveButton()!.disabled).toBe(false);
    });
  });
});

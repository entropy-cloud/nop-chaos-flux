import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import { snapshotRegistrySize } from '@nop-chaos/flux-core';
import { createSchemaRenderer } from '../schema-renderer.js';
import { env, pageRenderer } from '../test-support-core.js';
import { toRendererBindings, type RendererBindingInput } from '@nop-chaos/flux-react';
// P1-MA1.1-001 regression coverage: the snapshot index is authoritative and
// must not grow with compile count. The schema-renderer compile lifecycle
// (mount -> recompile -> unmount) is the release endpoint. Release is
// deferred-disposed, so assertions run after the microtask flush.

afterEach(cleanup);

function markerRenderer(mark: string): RendererBindingInput {
  return {
    type: 'text',
    component: (props: any) => (
      <span data-testid="registry-mark">
        {mark}:{String(props.props.text ?? '')}
      </span>
    ),
  };
}

const Renderer = createSchemaRenderer(toRendererBindings([pageRenderer, markerRenderer('A')]));

const schemaA = () => ({
  type: 'page',
  body: [{ type: 'text', text: 'hello' }],
});

const schemaB = () => ({
  type: 'page',
  body: [{ type: 'text', text: 'world' }],
});

describe('snapshot index release at render lifecycle endpoints (P1-MA1.1-001)', () => {
  it('releases the index entry when the rendered tree unmounts', async () => {
    const { unmount } = render(
      <Renderer
        schemaUrl="test://snapshot-release.json"
        schema={schemaA()}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );
    expect(screen.getByTestId('registry-mark').textContent).toContain('A:hello');
    const live = snapshotRegistrySize();
    expect(live).toBeGreaterThan(0);
    await act(async () => {
      unmount();
      await Promise.resolve();
    });
    expect(snapshotRegistrySize()).toBe(live - 1);
  });

  it('does not grow the index across recompiles of the same mount', async () => {
    const view = render(
      <Renderer
        schemaUrl="test://snapshot-release-recompile.json"
        schema={schemaA()}
        env={env}
        formulaCompiler={createFormulaCompiler()}
      />,
    );
    const afterFirst = snapshotRegistrySize();
    await act(async () => {
      view.rerender(
        <Renderer
          schemaUrl="test://snapshot-release-recompile.json"
          schema={schemaB()}
          env={env}
          formulaCompiler={createFormulaCompiler()}
        />,
      );
      await Promise.resolve();
    });
    expect(screen.getByTestId('registry-mark').textContent).toContain('A:world');
    await act(async () => {
      view.rerender(
        <Renderer
          schemaUrl="test://snapshot-release-recompile.json"
          schema={schemaA()}
          env={env}
          formulaCompiler={createFormulaCompiler()}
        />,
      );
      await Promise.resolve();
    });
    expect(snapshotRegistrySize()).toBe(afterFirst);
  });
});

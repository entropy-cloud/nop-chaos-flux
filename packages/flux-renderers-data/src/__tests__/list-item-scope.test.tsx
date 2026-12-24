import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { RendererComponentProps } from '@nop-chaos/flux-core';
import { useRenderScope } from '@nop-chaos/flux-react';
import { createDataSchemaRenderer, env, formulaCompiler } from '../test-support.js';

// WI4 Phase 3: list item scope unified construction — keyed cache/reuse by
// itemKey. The probe renderer sits inside the item region; its render scope is
// the item scope created by ListItemView, so its `id` identity pins reuse.
const scopeIds: string[] = [];

function ItemScopeProbe(_props: RendererComponentProps) {
  const scope = useRenderScope();
  scopeIds.push(scope.id);
  return <span data-slot="item-probe" data-scope-id={scope.id} />;
}

const schema = {
  type: 'page',
  body: [
    {
      type: 'list',
      items: '${rows}',
      item: { type: 'item-probe' },
    },
  ],
};

afterEach(() => {
  cleanup();
  scopeIds.length = 0;
});

describe('ListItemView unified item scope (WI4 Phase 3)', () => {
  it('reuses the cached item scope across re-renders with the same itemKey', async () => {
    const SchemaRenderer = createDataSchemaRenderer([
      { type: 'item-probe', component: ItemScopeProbe } as never,
    ]);

    const data = { rows: [{ id: 'a', label: 'Alpha' }] };
    const rendered = render(
      <SchemaRenderer
        schemaUrl="test://data/list-item-scope-cache"
        schema={schema}
        data={data}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    await waitFor(() => {
      expect(scopeIds.length).toBeGreaterThan(0);
    });
    const idAfterFirstMount = scopeIds.at(-1)!;
    const callsAfterFirstMount = scopeIds.length;

    // Same itemKey re-render (new data object, equal content): the unified
    // cache must reuse the same scope instance instead of rebuilding.
    rendered.rerender(
      <SchemaRenderer
        schemaUrl="test://data/list-item-scope-cache"
        schema={schema}
        data={{ rows: [{ id: 'a', label: 'Alpha' }] }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    await waitFor(() => {
      expect(scopeIds.length).toBeGreaterThan(callsAfterFirstMount);
    });
    expect(scopeIds.at(-1)).toBe(idAfterFirstMount);

    // Item reorder (same itemKey set, new order): the unified cache keeps the
    // per-item scope instance instead of tearing it down per mount position.
    rendered.rerender(
      <SchemaRenderer
        schemaUrl="test://data/list-item-scope-cache"
        schema={schema}
        data={{ rows: [{ id: 'b', label: 'Beta' }, { id: 'a', label: 'Alpha' }] }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );
    await waitFor(() => {
      expect(document.querySelectorAll('[data-slot="item-probe"]').length).toBe(2);
    });
    expect(scopeIds).toContain(idAfterFirstMount);
  }, 30000);
});

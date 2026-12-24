// WI4 Phase 3: content cards item scope unified construction — same factory +
// changed-roots merge + unified eviction as the data-package ListItemView
// (behavioral parity across the two surfaces).
import React from 'react';
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import type { RendererComponentProps, RendererEnv } from '@nop-chaos/flux-core';
import {
  createSchemaRenderer,
  toRendererBindings,
  useRenderScope,
  type RendererBindingInput,
} from '@nop-chaos/flux-react';
import { contentRendererBindings } from './content-renderer-definitions.js';

const mobileState = vi.hoisted(() => ({ isMobile: false }));

vi.mock('@nop-chaos/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nop-chaos/ui')>();
  return {
    ...actual,
    useIsMobile: () => mobileState.isMobile,
  };
});

const env: RendererEnv = {
  fetcher: async function <T>() {
    return { status: 0, data: null as T };
  },
  notify: () => undefined,
};

const pageRenderer: RendererBindingInput = {
  type: 'page',
  component: (props) => <section>{props.regions.body?.render() as React.ReactNode}</section>,
  slots: {
    body: {
      key: 'body',
      kind: 'region',
      regionKey: 'body',
    },
  },
};

// The probe sits inside the card region; its render scope is the CardItemView
// item scope, so its `id` identity pins cache reuse.
const scopeIds: string[] = [];

function CardScopeProbe(_props: RendererComponentProps) {
  const scope = useRenderScope();
  scopeIds.push(scope.id);
  return <span data-slot="card-probe" data-scope-id={scope.id} />;
}

function createCardsProbeSchemaRenderer() {
  return createSchemaRenderer(
    toRendererBindings([
      pageRenderer,
      { type: 'card-probe', component: CardScopeProbe } as never,
      ...contentRendererBindings,
    ]),
  );
}

const formulaCompiler = createFormulaCompiler();

const schema = {
  type: 'page',
  body: [
    {
      type: 'cards',
      items: '${rows}',
      card: { type: 'card-probe' },
    },
  ],
};

afterEach(() => {
  cleanup();
  mobileState.isMobile = false;
  scopeIds.length = 0;
});

describe('CardItemView unified item scope (WI4 Phase 3)', () => {
  it('reuses the cached card item scope across re-renders and reorders', async () => {
    const SchemaRenderer = createCardsProbeSchemaRenderer();

    const rendered = render(
      <SchemaRenderer
        schemaUrl="test://content/cards-item-scope-cache"
        schema={schema}
        data={{ rows: [{ id: 'a', label: 'Alpha' }] }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    await waitFor(() => {
      expect(scopeIds.length).toBeGreaterThan(0);
    });
    const idAfterFirstMount = scopeIds.at(-1)!;
    const callsAfterFirstMount = scopeIds.length;

    rendered.rerender(
      <SchemaRenderer
        schemaUrl="test://content/cards-item-scope-cache"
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

    // Reorder with an extra card: the cached scope for key `a` survives.
    rendered.rerender(
      <SchemaRenderer
        schemaUrl="test://content/cards-item-scope-cache"
        schema={schema}
        data={{ rows: [{ id: 'b', label: 'Beta' }, { id: 'a', label: 'Alpha' }] }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );
    await waitFor(() => {
      expect(document.querySelectorAll('[data-slot="card-probe"]').length).toBe(2);
    });
    expect(scopeIds).toContain(idAfterFirstMount);
  }, 30000);
});

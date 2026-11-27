// M3 (plan 2026-11-27-mmr-m3 Phase 2): real CardsRenderer dual-source items +
// scope-owned page slicing. The standalone authored `items` contract is
// unchanged; CRUD cards carriers build a template WITHOUT items and read
// `$crud.rows` reactively, sliced by the scope-held pagination state.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import type { RendererEnv } from '@nop-chaos/flux-core';
import React from 'react';
import {
  createSchemaRenderer,
  toRendererBindings,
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

const textRenderer: RendererBindingInput = {
  type: 'text',
  component: (props) => <span>{String(props.props.text ?? '')}</span>,
  slots: {
    text: {
      key: 'text',
      kind: 'prop',
      shape: { kind: 'unknown' },
      allowSource: true,
    },
  },
};

function createContentSchemaRenderer() {
  return createSchemaRenderer(
    toRendererBindings([pageRenderer, textRenderer, ...contentRendererBindings]),
  );
}

const formulaCompiler = createFormulaCompiler();

function makeRows(count: number) {
  return Array.from({ length: count }, (_, i) => ({ id: `r${i + 1}`, label: `L-${i + 1}` }));
}

afterEach(() => {
  cleanup();
  mobileState.isMobile = false;
});

describe('CardsRenderer M3 dual-source items + scope pagination', () => {
  it('standalone cards without pagination render all items (pre-M3 zero regression)', () => {
    const SchemaRenderer = createContentSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://content/cards-m3-standalone"
        schema={{
          type: 'page',
          body: [
            {
              type: 'cards',
              items: '${rows}',
              card: { type: 'text', text: '${$slot.item.label}' },
            },
          ],
        }}
        data={{ rows: makeRows(15) }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const root = document.querySelector('.nop-cards') as HTMLElement;
    expect(root.querySelectorAll('[data-slot="cards-item"]').length).toBe(15);
    expect(screen.getByText('L-15')).toBeTruthy();
  });

  it('scope-owned pagination slices items in place when the scope page state advances', async () => {
    const rows = makeRows(15);
    const schema = {
      type: 'page',
      body: [
        {
          type: 'cards',
          items: '${rows}',
          pagination: { enabled: true, pageSize: 10 },
          paginationOwnership: 'scope',
          paginationStatePath: 'pager',
          card: { type: 'text', text: '${$slot.item.label}' },
        },
      ],
    };
    const SchemaRenderer = createContentSchemaRenderer();
    const { rerender } = render(
      <SchemaRenderer
        schemaUrl="test://content/cards-m3-scope-pager"
        schema={schema as never}
        data={{ rows, pager: { currentPage: 1, pageSize: 10 } }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const rootBefore = document.querySelector('[data-slot="cards-root"]') as HTMLElement;
    expect(rootBefore.querySelectorAll('[data-slot="cards-item"]').length).toBe(10);
    expect(screen.getByText('L-10')).toBeTruthy();
    expect(screen.queryByText('L-11')).toBeNull();

    // Host writes the shared scope pagination path; the carrier re-slices in
    // place (no remount — the element identity is preserved).
    rerender(
      <SchemaRenderer
        schemaUrl="test://content/cards-m3-scope-pager"
        schema={schema as never}
        data={{ rows, pager: { currentPage: 2, pageSize: 10 } }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('L-11')).toBeTruthy();
    });
    const rootAfter = document.querySelector('[data-slot="cards-root"]') as HTMLElement;
    expect(rootAfter.querySelectorAll('[data-slot="cards-item"]').length).toBe(5);
    expect(rootAfter).toBe(rootBefore);
  });

  it('falls back to $crud.rows when the template declares no items, authored items win otherwise', async () => {
    const SchemaRenderer = createContentSchemaRenderer();
    render(
      <SchemaRenderer
        schemaUrl="test://content/cards-m3-crud-rows"
        schema={{
          type: 'page',
          body: [
            {
              type: 'cards',
              card: { type: 'text', text: '${$slot.item.label}' },
            },
          ],
        }}
        data={{ $crud: { rows: makeRows(3) } }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const root = document.querySelector('[data-slot="cards-root"]') as HTMLElement;
    expect(root.querySelectorAll('[data-slot="cards-item"]').length).toBe(3);
    expect(screen.getByText('L-3')).toBeTruthy();
  });
});

// M3 Phase 2 discriminators (plan 2026-11-27-mmr-m3, roadmap §3 M3):
// the carrier subtree must survive page changes and data-count changes
// without remounting once rows flow through the scope channel (red on the
// pre-M3 keyed-remount implementation: currentPage and filteredRows.length
// are remount-key segments at crud-renderer.tsx:606), and the carrier
// template must compile once per template key (red on the pre-M3
// per-render buildCrudCarrierSchema call: a fresh schema object misses the
// P14 identity cache every render).
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { RendererRuntime } from '@nop-chaos/flux-core';
import { createSchemaRenderer, toRendererBindings } from '@nop-chaos/flux-react';
import { dataRendererBindings } from '../index.js';
import {
  createDataSchemaRenderer,
  env,
  formulaCompiler,
  pageRenderer,
  textRenderer,
} from '../test-support.js';
import { stubCardsRenderer } from './stub-cards-renderer.js';

function makeRecords(count: number) {
  return Array.from({ length: count }, (_, i) => ({ id: String(i + 1), name: String(i + 1) }));
}

function listPaginationFooter() {
  return document.querySelector('[data-slot="crud-list-pagination"]') as HTMLElement | null;
}

function renderCrud(
  schema: Record<string, unknown>,
  data: { records: Array<Record<string, string>> },
) {
  const SchemaRenderer = createDataSchemaRenderer([stubCardsRenderer]);
  return render(
    <SchemaRenderer
      schemaUrl="test://m3-carrier"
      schema={{ type: 'page', body: [schema] } as never}
      data={data}
      env={env}
      formulaCompiler={formulaCompiler}
    />,
  );
}

afterEach(() => {
  cleanup();
});

describe('M3 Phase 2: CRUD carrier scope-items discriminators', () => {
  it('page change keeps the carrier subtree identity (no keyed remount)', async () => {
    renderCrud(
      {
        type: 'crud',
        id: 'm3-page-crud',
        listMode: 'cards',
        source: '${records}',
        itemKey: 'id',
        card: [{ type: 'text', text: '${$slot.item.name}' }],
        columns: [{ name: 'name', label: 'Name' }],
      },
      { records: makeRecords(15) },
    );

    const cardsBefore = await waitFor(() => screen.getByTestId('stub-cards'));
    expect(cardsBefore.getAttribute('data-items-source')).toBe('scope');
    expect(cardsBefore.getAttribute('data-items-count')).toBe('10');

    const footer = await waitFor(() => {
      const f = listPaginationFooter();
      expect(f).not.toBeNull();
      return f as HTMLElement;
    });
    fireEvent.click(
      footer.querySelector('[data-slot="pagination-link"]:last-of-type') as HTMLElement,
    );

    await waitFor(() => {
      expect(screen.getByTestId('stub-cards').getAttribute('data-items-count')).toBe('5');
    });

    // The carrier element identity is preserved across the page change — the
    // rows now flow through the scope channel instead of the remount key.
    expect(screen.getByTestId('stub-cards')).toBe(cardsBefore);
  });

  it('0→N data growth re-renders the carrier in place (first-screen + no keyed remount)', async () => {
    const schema = {
      type: 'crud',
      id: 'm3-data-crud',
      listMode: 'cards',
      source: '${records}',
      itemKey: 'id',
      card: [{ type: 'text', text: '${$slot.item.name}' }],
      columns: [{ name: 'name', label: 'Name' }],
    } as never;
    const SchemaRenderer = createDataSchemaRenderer([stubCardsRenderer]);

    const { rerender } = render(
      <SchemaRenderer
        schemaUrl="test://m3-carrier"
        schema={{ type: 'page', body: [schema] } as never}
        data={{ records: [] }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    // 0 rows: the carrier renders the empty state (count 0).
    const cardsEmpty = await waitFor(() => screen.getByTestId('stub-cards'));
    expect(cardsEmpty.getAttribute('data-items-count')).toBe('0');

    // 0→N family: row count grows through a host data update (same renderer
    // instance — the page scope store is replaced, the crud source re-evaluates,
    // and the carrier updates in place: the historic "cards empty until next
    // page" bug family).
    rerender(
      <SchemaRenderer
        schemaUrl="test://m3-carrier"
        schema={{ type: 'page', body: [schema] } as never}
        data={{ records: makeRecords(5) }}
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    const cardsAfter = await waitFor(() => {
      const el = screen.getByTestId('stub-cards');
      expect(el.getAttribute('data-items-count')).toBe('5');
      return el;
    });
    expect(cardsAfter.getAttribute('data-items-source')).toBe('scope');
    expect(screen.getByTestId('stub-cards')).toBe(cardsEmpty);
  });

  it('data refresh does not recompile the carrier template (memoized template + P14 cache)', async () => {
    const carrierCrudSchema = {
      type: 'crud',
      id: 'm3-compile-crud',
      listMode: 'cards',
      source: '${records}',
      itemKey: 'id',
      card: [{ type: 'text', text: '${$slot.item.name}' }],
      columns: [{ name: 'name', label: 'Name' }],
    } as never;
    // Stable page-schema identity: only the DATA changes across the rerender,
    // so the root compile is memoized too and the counter isolates the carrier.
    const pageSchema = { type: 'page', body: [carrierCrudSchema] } as never;

    let capturedRuntime: RendererRuntime | null = null;
    const SchemaRenderer = createSchemaRenderer(
      toRendererBindings([pageRenderer, textRenderer, stubCardsRenderer, ...dataRendererBindings]),
    );
    const { rerender } = render(
      <SchemaRenderer
        schemaUrl="test://m3-carrier-compile"
        schema={pageSchema}
        data={{ records: makeRecords(4) }}
        env={env}
        formulaCompiler={formulaCompiler}
        onRuntimeChange={(runtime) => {
          capturedRuntime = runtime;
        }}
      />,
    );

    expect(capturedRuntime).not.toBeNull();
    const runtime = capturedRuntime as unknown as RendererRuntime;

    let compileCount = 0;
    const inner = runtime.schemaCompiler.compile.bind(runtime.schemaCompiler);
    (runtime.schemaCompiler as unknown as { compile: unknown }).compile = ((...args: unknown[]) => {
      compileCount += 1;
      return (inner as (...a: unknown[]) => unknown)(...args);
    }) as unknown as typeof runtime.schemaCompiler.compile;

    await waitFor(() => {
      expect(screen.getByTestId('stub-cards').getAttribute('data-items-count')).toBe('4');
    });
    const afterFirstRender = compileCount;

    // Host data update: the carrier template key is unchanged, so the
    // memoized schema object identity survives and the P14 cache dedupes the
    // carrier compile (the pre-M3 carrier was a fresh object per render and
    // recompiled on every data change).
    rerender(
      <SchemaRenderer
        schemaUrl="test://m3-carrier-compile"
        schema={pageSchema}
        data={{ records: makeRecords(7) }}
        env={env}
        formulaCompiler={formulaCompiler}
        onRuntimeChange={(runtime) => {
          capturedRuntime = runtime;
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('stub-cards').getAttribute('data-items-count')).toBe('7');
    });
    expect(compileCount).toBe(afterFirstRender);
  });
});

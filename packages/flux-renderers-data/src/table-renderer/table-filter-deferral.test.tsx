import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { t } from '@nop-chaos/flux-i18n';
import { afterEach, describe, expect, it } from 'vitest';
import { createDataSchemaRenderer, env, formulaCompiler } from '../test-support.js';

afterEach(cleanup);

const SOURCE = [
  { id: 1, name: 'Alice' },
  { id: 2, name: 'Bob' },
  { id: 3, name: 'Anna' },
  { id: 4, name: 'Dave' },
];

function tableSchema(extraTableProps: Record<string, unknown>) {
  return {
    type: 'page',
    body: [
      {
        type: 'table',
        source: SOURCE,
        columns: [{ label: 'Name', name: 'name', searchable: true }],
        ...extraTableProps,
      },
    ],
  } as never;
}

function queryRowCount() {
  return document.querySelectorAll('tbody [data-slot="table-row"]').length;
}

async function openFilterPopover() {
  fireEvent.click(screen.getAllByRole('button', { name: t('flux.table.filter') })[0]);
  const popup = await waitFor(() => {
    const el = document.querySelector<HTMLElement>('[data-slot="popover-content"]');
    expect(el).toBeTruthy();
    return el as HTMLElement;
  });
  return popup;
}

function getSearchInput() {
  return document.querySelector<HTMLInputElement>(
    '[data-slot="popover-content"] input',
  ) as HTMLInputElement;
}

// Plan 2026-11-22-mmr-m0 Phase 4: filteredData eats useDeferredValue(filterState)
// while header controls keep the immediate value. The controlled-ownership
// discriminator pins the split through the controlled `filters` prop update:
// the open popover's search input echoes the new keyword (urgent lane) and the
// deferred filteredData derivation settles to the correct row set after act
// advances, without a lost update or partial row set mid-flight. The
// local-ownership case pins startTransition (commitFilters) + deferral
// composing without double-jumps or stuck deferrals (settle + clear).
describe('table filter deferral (plan 2026-11-22-mmr-m0 Phase 4)', () => {
  it('controlled keyword update: header echoes immediately, rows settle after deferral', async () => {
    const SchemaRenderer = createDataSchemaRenderer();
    const view = render(
      <SchemaRenderer
        schema={tableSchema({ filterOwnership: 'controlled' })}
        schemaUrl="test://data/table-filter-defer-controlled"
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    expect(await screen.findAllByText('Alice')).toBeTruthy();
    expect(queryRowCount()).toBe(4);
    await openFilterPopover();
    expect(getSearchInput().value).toBe('');

    await act(async () => {
      view.rerender(
        <SchemaRenderer
          schema={tableSchema({
            filterOwnership: 'controlled',
            filters: { name: { keyword: 'li' } },
          })}
          schemaUrl="test://data/table-filter-defer-controlled"
          env={env}
          formulaCompiler={formulaCompiler}
        />,
      );
    });

    // Control side stays on the immediate value: the open popover's search
    // input echoes the new controlled keyword.
    expect(getSearchInput().value).toBe('li');

    expect(queryRowCount()).toBe(1);
    expect(screen.getByText('Alice')).toBeTruthy();
    expect(screen.queryByText('Bob')).toBeNull();
    expect(screen.queryByText('Anna')).toBeNull();
    expect(getSearchInput().value).toBe('li');
  });

  it('local keyword search settles and clears through the deferral layer', async () => {
    const SchemaRenderer = createDataSchemaRenderer();
    render(
      <SchemaRenderer
        schema={tableSchema({})}
        schemaUrl="test://data/table-filter-defer-local"
        env={env}
        formulaCompiler={formulaCompiler}
      />,
    );

    expect(await screen.findAllByText('Alice')).toBeTruthy();
    expect(queryRowCount()).toBe(4);
    await openFilterPopover();

    const searchInput = getSearchInput();
    await act(async () => {
      fireEvent.change(searchInput, { target: { value: 'li' } });
    });

    expect(getSearchInput().value).toBe('li');
    expect(queryRowCount()).toBe(1);
    expect(screen.getByText('Alice')).toBeTruthy();

    await act(async () => {
      fireEvent.change(getSearchInput(), { target: { value: '' } });
    });

    expect(getSearchInput().value).toBe('');
    expect(queryRowCount()).toBe(4);
    expect(screen.getByText('Bob')).toBeTruthy();
    expect(screen.getByText('Dave')).toBeTruthy();
  });
});

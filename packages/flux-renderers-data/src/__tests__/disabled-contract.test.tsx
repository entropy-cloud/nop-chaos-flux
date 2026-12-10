import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import type { RendererEnv } from '@nop-chaos/flux-core';
import { createDataSchemaRenderer, env, formulaCompiler } from '../test-support.js';

describe('P1-MA1.3-001: meta.disabled contract for list and table', () => {
  afterEach(() => {
    cleanup();
  });

  it('disabled list blocks click, Enter/Space, selection changes, and onItemClick', async () => {
    const fetcher = vi.fn(async () => ({ status: 0, data: null as never })) as unknown as RendererEnv['fetcher'];
    const SchemaRenderer = createDataSchemaRenderer();

    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://data/disabled-list"
        schema={{
          type: 'page',
          body: [
            {
              type: 'list',
              disabled: true,
              selectionMode: 'multiple',
              keyField: 'id',
              items: '${rows}',
              item: { type: 'text', text: '${$slot.item.label}' },
              onItemClick: { action: 'ajax', args: { url: '/item-click' } },
              onSelectionChange: { action: 'ajax', args: { url: '/selection-change' } },
            },
          ],
        }}
        data={{
          rows: [
            { id: 'a', label: 'Alpha' },
            { id: 'b', label: 'Beta' },
          ],
        }}
        env={{ ...env, fetcher }}
        formulaCompiler={formulaCompiler}
      />,
    );

    await waitFor(() => expect(container.querySelector('[data-slot="list-item"]')).toBeTruthy());

    const root = container.querySelector('[data-slot="list-root"]') as HTMLElement;
    const firstItem = container.querySelector('[data-slot="list-item"]') as HTMLElement;
    expect(root.getAttribute('data-disabled')).toBe('true');
    expect(firstItem.getAttribute('data-disabled')).toBe('true');
    expect(firstItem.getAttribute('aria-disabled')).toBe('true');
    expect(firstItem.getAttribute('tabindex')).toBe('-1');

    fireEvent.click(firstItem);
    fireEvent.keyDown(firstItem, { key: 'Enter' });
    fireEvent.keyDown(firstItem, { key: ' ' });

    expect(firstItem.getAttribute('data-selected')).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('disabled table blocks row selection, select-all, and row click dispatch', async () => {
    const fetcher = vi.fn(async () => ({ status: 0, data: null as never })) as unknown as RendererEnv['fetcher'];
    const SchemaRenderer = createDataSchemaRenderer();

    const { container } = render(
      <SchemaRenderer
        schemaUrl="test://data/disabled-table"
        schema={{
          type: 'page',
          body: [
            {
              type: 'table',
              disabled: true,
              source: [
                { id: 'r1', name: 'Row 1' },
                { id: 'r2', name: 'Row 2' },
              ],
              columns: [{ name: 'name', label: 'Name' }],
              rowSelection: {
                type: 'checkbox',
                toggleOnRowClick: true,
              },
              onRowClick: { action: 'ajax', args: { url: '/row-click' } },
              onSelectionChange: { action: 'ajax', args: { url: '/table-selection-change' } },
            },
          ],
        }}
        env={{ ...env, fetcher }}
        formulaCompiler={formulaCompiler}
      />,
    );

    await waitFor(() => expect(container.querySelector('tbody [data-slot="table-row"]')).toBeTruthy());

    const firstRow = container.querySelector('tbody [data-slot="table-row"]') as HTMLElement;
    expect(firstRow.getAttribute('data-disabled')).toBe('true');
    expect(firstRow.getAttribute('aria-disabled')).toBe('true');
    expect(firstRow.getAttribute('tabindex')).toBe('-1');

    fireEvent.click(firstRow);
    fireEvent.keyDown(firstRow, { key: 'Enter' });

    const checkboxes = container.querySelectorAll<HTMLButtonElement>('button[role="checkbox"]');
    for (const cb of checkboxes) {
      fireEvent.click(cb);
    }

    expect(fetcher).not.toHaveBeenCalled();
  });
});

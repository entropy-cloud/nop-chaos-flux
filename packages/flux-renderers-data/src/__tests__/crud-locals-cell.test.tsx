import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { registerStoreWriteObserver } from '@nop-chaos/flux-runtime';
import { t } from '@nop-chaos/flux-i18n';
import type { BaseSchema, RendererComponentProps, ScopeRef, StoreWriteObserver } from '@nop-chaos/flux-core';
import { createCrudOwnerPaths } from '../crud-renderer-ownership.js';
import { buttonRenderer, createDataSchemaRenderer, env, formulaCompiler } from '../test-support.js';
import type { RendererBindingInput } from '@nop-chaos/flux-react';
import { useRenderScope } from '@nop-chaos/flux-react';

// WI1 followups regression pins (Phase 3): the `$_crud.<id>` owner state
// subtree lives in a writable LocalCell with byte-identical schema paths.
type ScopeSubscribeDepsView = {
  subscribeDeps?: (
    options: { deps?: { paths: string[]; wildcard: boolean; broadAccess: boolean } },
    listener: () => void,
  ) => (() => void) | undefined;
};

function CrudLocalsProbeRenderer(props: RendererComponentProps<BaseSchema>) {
  const scope = useRenderScope();
  const cellRoot = String(
    (props.props as { cellRoot?: string } | undefined)?.cellRoot ?? '',
  );
  const [hits, setHits] = React.useState(0);
  React.useEffect(() => {
    if (!cellRoot) {
      return;
    }
    const unsubscribe = (scope as ScopeRef & ScopeSubscribeDepsView).subscribeDeps?.(
      { deps: { paths: [`${cellRoot}.query`], wildcard: false, broadAccess: false } },
      () => setHits((current) => current + 1),
    );
    return () => unsubscribe?.();
  }, [cellRoot, scope]);
  const query = cellRoot ? scope.get(`${cellRoot}.query`) : undefined;
  return (
    <span>
      <pre data-testid={`probe-${cellRoot}-cell-query`}>{JSON.stringify(query ?? null)}</pre>
      <pre data-testid={`probe-${cellRoot}-sub-hits`}>{String(hits)}</pre>
    </span>
  );
}

const crudLocalsProbeRenderer: RendererBindingInput = {
  type: 'crud-locals-probe',
  component: CrudLocalsProbeRenderer,
};

function renderCrudPage(crudIds: string[]) {
  const SchemaRenderer = createDataSchemaRenderer([buttonRenderer, crudLocalsProbeRenderer]);
  render(
    <SchemaRenderer
      schemaUrl="test://data/crud-locals-cell"
      schema={{
        type: 'page',
        body: crudIds.map((id) => ({
          type: 'crud',
          id,
          source: [
            { id: '1', name: 'Alice', status: 'active' },
            { id: '2', name: 'Bob', status: 'draft' },
          ],
          queryForm: {
            body: [{ type: 'input-text', name: 'keyword', label: `Keyword ${id}` }],
          },
          columns: [{ name: 'name', label: 'Name' }],
          footerToolbar: [
            { type: 'crud-locals-probe', cellRoot: `$_crud.${id}` },
            { type: 'text', text: `Query ${id}: \${$crud.query.keyword || "none"}` },
          ],
        })),
      }}
      env={env}
      formulaCompiler={formulaCompiler}
    />,
  );
}

afterEach(() => {
  cleanup();
});

describe('CRUD $_crud.<id> LocalCell activation (WI1 followups Phase 3 pins)', () => {
  it('keeps the ownerStatePath byte-exact shape', () => {
    const paths = createCrudOwnerPaths({ id: 'query-crud', cid: undefined, schema: {} as never });
    expect(paths.ownerStatePath).toBe('$_crud.query-crud');
    expect(paths.queryStatePath).toBe('$_crud.query-crud.query');
    expect(paths.paginationStatePath).toBe('$_crud.query-crud.pagination');
    expect(paths.sortStatePath).toBe('$_crud.query-crud.sort');
    expect(paths.filterStatePath).toBe('$_crud.query-crud.filters');
    expect(paths.selectionStatePath).toBe('$_crud.query-crud.selection');

    const fallback = createCrudOwnerPaths({ id: undefined, cid: undefined, schema: {} as never });
    expect(fallback.ownerStatePath).toBe('$_crud.crud');
  });

  it('resolves query reads through the cell, keeps readOwn clean, and fires path subscriptions', async () => {
    const snapshotViolations: string[] = [];
    const stopObserver = registerStoreWriteObserver({
      onWrite: (event) => {
        if (Object.keys(event.snapshot ?? {}).some((key) => key.startsWith('$_crud'))) {
          snapshotViolations.push(JSON.stringify(Object.keys(event.snapshot ?? {})));
        }
      },
    } as StoreWriteObserver);

    renderCrudPage(['probe-crud']);
    await screen.findByText('Alice');

    expect(screen.getByTestId('probe-$_crud.probe-crud-cell-query').textContent).toBe('{}');
    const hitsBeforeSearch = Number(screen.getByTestId('probe-$_crud.probe-crud-sub-hits').textContent);
    expect(hitsBeforeSearch).toBeGreaterThanOrEqual(0);

    fireEvent.change(screen.getByLabelText('Keyword probe-crud'), { target: { value: 'Ali' } });
    fireEvent.click(
      screen.getByText(t('flux.common.search'), { selector: '[data-slot="form-actions"] button' }),
    );

    await waitFor(() => {
      expect(screen.getByText('Query probe-crud: Ali')).toBeTruthy();
    });
    expect(screen.getByTestId('probe-$_crud.probe-crud-cell-query').textContent).toBe(
      '{"keyword":"Ali"}',
    );
    expect(Number(screen.getByTestId('probe-$_crud.probe-crud-sub-hits').textContent)).toBeGreaterThan(
      hitsBeforeSearch,
    );
    stopObserver();
    expect(snapshotViolations).toEqual([]);
  });

  it('keeps sibling crud instance cells isolated (no cross-writes)', async () => {
    renderCrudPage(['crud-a', 'crud-b']);
    await screen.findAllByText('Alice');

    fireEvent.change(screen.getAllByLabelText('Keyword crud-a')[0], {
      target: { value: 'Ali' },
    });
    fireEvent.click(
      screen.getAllByText(t('flux.common.search'), {
        selector: '[data-slot="form-actions"] button',
      })[0],
    );

    await waitFor(() => {
      expect(screen.getByText('Query crud-a: Ali')).toBeTruthy();
    });
    expect(screen.getByText('Query crud-b: none')).toBeTruthy();
    expect(screen.getByTestId('probe-$_crud.crud-a-cell-query').textContent).toBe(
      '{"keyword":"Ali"}',
    );
    expect(screen.getByTestId('probe-$_crud.crud-b-cell-query').textContent).toBe('{}');
  });
});

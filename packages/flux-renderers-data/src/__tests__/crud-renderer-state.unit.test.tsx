import React from 'react';
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyQueryToRows,
  createCrudNormalizedSourceContext,
  createCrudEvaluationBindings,
  normalizeCrudSourceValue,
  normalizePagination,
  normalizeSort,
  useCrudRuntimeState,
  useCrudStatusPublisher,
} from '../crud-renderer-state.js';

const mockState: {
  currentRegistry: { register: ReturnType<typeof vi.fn> } | undefined;
  scopeData: Record<string, unknown>;
} = {
  currentRegistry: undefined,
  scopeData: {},
};

vi.mock('@nop-chaos/flux-react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nop-chaos/flux-react')>();
  return {
    ...actual,
    useCurrentComponentRegistry: () => mockState.currentRegistry,
    useScopeSelector: (selector: (value: Record<string, unknown>) => unknown) =>
      selector(mockState.scopeData),
  };
});

function StatusProbe(props: { scope?: any; statusPath?: string; summary: any }) {
  useCrudStatusPublisher(props.scope, props.statusPath, props.summary);
  return null;
}

function RuntimeStateProbe(props: { args: any; onReady: (value: any) => void }) {
  const state = useCrudRuntimeState(props.args);
  React.useEffect(() => {
    props.onReady(state);
  });
  return null;
}

describe('crud-renderer-state helpers', () => {
  it('normalizes pagination and sort values with fallbacks', () => {
    expect(normalizePagination({ currentPage: 3, pageSize: '25' }, 10)).toEqual({
      currentPage: 3,
      pageSize: 25,
    });
    expect(normalizePagination(undefined, 20)).toEqual({ currentPage: 1, pageSize: 20 });
    expect(normalizeSort({ field: 'name', order: 'asc' })).toEqual({
      column: 'name',
      direction: 'asc',
    });
    expect(normalizeSort({ field: 3, order: 'bad' })).toEqual({
      column: undefined,
      direction: undefined,
    });
  });

  it('applies query filtering for scalars, arrays, keywords, and non-record rows', () => {
    const rows = [
      { id: 1, role: 'admin', name: 'Alice', city: 'Paris' },
      { id: 2, role: 'user', name: 'Bob', city: 'London' },
      { id: 3, role: 'admin', name: 'Carol', city: 'Berlin' },
      'bad-row',
    ];

    expect(
      applyQueryToRows(rows as any, {
        role: ['admin'],
        name: 'ali',
      }),
    ).toEqual([{ id: 1, role: 'admin', name: 'Alice', city: 'Paris' }]);

    expect(
      applyQueryToRows(rows as any, {
        keyword: 'ber',
        id: 3,
      }),
    ).toEqual([{ id: 3, role: 'admin', name: 'Carol', city: 'Berlin' }]);

    expect(applyQueryToRows(rows as any, { name: '   ' })).toBe(rows);
  });

  // Plan 550 / IS-advanced-query-001: dict-shaped cells and range query keys.
  it('matches dict-shaped { value, label } cells by their raw value', () => {
    const rows = [
      { id: 1, role: { value: 'admin', label: '管理员' } },
      { id: 2, role: { value: 'guest', label: '访客' } },
    ];

    expect(applyQueryToRows(rows as any, { role: 'admin' })).toEqual([rows[0]]);
    expect(applyQueryToRows(rows as any, { role: ['guest'] })).toEqual([rows[1]]);
  });

  it('applies min<Field>/max<Field> numeric bounds to the target row field', () => {
    const rows = [{ id: 1 }, { id: 5 }, { id: 12 }];

    expect(applyQueryToRows(rows as any, { minId: 5 })).toEqual([{ id: 5 }, { id: 12 }]);
    expect(applyQueryToRows(rows as any, { maxId: 5 })).toEqual([{ id: 1 }, { id: 5 }]);
    expect(applyQueryToRows(rows as any, { minId: 5, maxId: 11 })).toEqual([{ id: 5 }]);
    // A bound on a missing field excludes the row instead of passing it.
    expect(applyQueryToRows([{ name: 'x' }] as any, { minId: 5 })).toEqual([]);
  });

  it('applies <field>Range pair bounds (string or array) lexicographically for dates', () => {
    const rows = [
      { id: 1, createTime: '2024-06-01 10:00:00' },
      { id: 2, createTime: '2024-07-15 09:30:00' },
      { id: 3, createTime: '2024-08-02 12:00:00' },
    ];

    expect(applyQueryToRows(rows as any, { createTimeRange: '2024-07-01,2024-07-31' })).toEqual([
      rows[1],
    ]);
    expect(applyQueryToRows(rows as any, { createTimeRange: ['2024-07-01', '2024-08-31'] })).toEqual([
      rows[1],
      rows[2],
    ]);
    // A single-sided bound keeps the convention honest.
    expect(applyQueryToRows(rows as any, { createTimeRange: '2024-07-01,' })).toEqual([rows[1], rows[2]]);
  });

  it('normalizes array and record-based CRUD source values', () => {
    expect(normalizeCrudSourceValue([{ id: 1 }])).toEqual({ rows: [{ id: 1 }], total: 1 });
    expect(normalizeCrudSourceValue({ items: [{ id: 2 }], total: 9 })).toEqual({
      rows: [{ id: 2 }],
      total: 9,
    });
    expect(normalizeCrudSourceValue({ rows: [{ id: 3 }], count: 4 })).toEqual({
      rows: [{ id: 3 }],
      total: 4,
    });
    expect(normalizeCrudSourceValue({ records: [{ id: 4 }] })).toEqual({
      rows: [{ id: 4 }],
      total: 1,
    });
    expect(normalizeCrudSourceValue({ list: [{ id: 5 }] })).toEqual({
      rows: [{ id: 5 }],
      total: 1,
    });
    expect(normalizeCrudSourceValue(undefined)).toEqual({ rows: [], total: 0 });
  });

  it('creates a normalized source context with a single stable PageBean-like shape', () => {
    expect(createCrudNormalizedSourceContext([{ id: 1 }])).toEqual({
      rows: [{ id: 1 }],
      total: 1,
      page: undefined,
      pageSize: undefined,
    });
    expect(createCrudNormalizedSourceContext({ items: [{ id: 2 }], total: 9, page: 3, pageSize: 20 })).toEqual({
      rows: [{ id: 2 }],
      total: 9,
      page: 3,
      pageSize: 20,
    });
  });

  it('normalizes nullish items/total without infinite pagination (B3.1 / T27)', () => {
    // { items: null } -> empty rows, total 0 -> totalPages = max(1, ceil(0/ps)) = 1
    expect(normalizeCrudSourceValue({ items: null })).toEqual({ rows: [], total: 0 });
    expect(normalizeCrudSourceValue({ items: undefined })).toEqual({ rows: [], total: 0 });
    expect(normalizeCrudSourceValue({})).toEqual({ rows: [], total: 0 });

    // { total: null } falls back to rows.length
    expect(
      normalizeCrudSourceValue({ items: [{ id: 1 }, { id: 2 }], total: null }),
    ).toEqual({ rows: [{ id: 1 }, { id: 2 }], total: 2 });
    expect(
      normalizeCrudSourceValue({ items: [{ id: 1 }], total: undefined, count: null }),
    ).toEqual({ rows: [{ id: 1 }], total: 1 });

    // Empty rows + missing total -> total 0; consumer clamps totalPages to >= 1 (no loop).
    const empty = normalizeCrudSourceValue({ items: null, total: null });
    expect(empty.rows).toHaveLength(0);
    expect(Math.max(1, Math.ceil(empty.rows.length / 10))).toBe(1);
  });

  it('treats a falsy-but-present filter value 0 as an active filter (B3.1 / F1)', () => {
    const rows = [
      { id: 1, count: 0 },
      { id: 2, count: 1 },
      { id: 3, count: 0 },
    ];

    // number 0 is kept (not dropped as "no filter") and matched via cell === value
    expect(applyQueryToRows(rows as any, { count: 0 })).toEqual([
      { id: 1, count: 0 },
      { id: 3, count: 0 },
    ]);

    // string "0" is also kept (trim().length > 0); matched via cell === value
    expect(applyQueryToRows(rows as any, { count: '0' })).toEqual([
      { id: 1, count: 0 },
      { id: 3, count: 0 },
    ]);

    // null / undefined / empty string are still treated as "no filter" (return all rows)
    expect(applyQueryToRows(rows as any, { count: null })).toBe(rows);
    expect(applyQueryToRows(rows as any, { count: undefined })).toBe(rows);
    expect(applyQueryToRows(rows as any, { count: '' })).toBe(rows);
  });
});

describe('createCrudEvaluationBindings', () => {
  it('assembles flat query.* fields into evaluationBindings without values wrapper or refreshCount', () => {
    const bindings = createCrudEvaluationBindings({
      pagination: { currentPage: 2, pageSize: 20 },
      query: { keyword: 'Ali', status: 'active' },
      sort: { column: 'name', direction: 'asc' },
      filters: { status: { filters: ['active'] } },
      selection: ['r1', 'r2'],
    });

    expect(bindings).toEqual({
      pagination: { currentPage: 2, pageSize: 20 },
      query: { keyword: 'Ali', status: 'active' },
      sort: { column: 'name', direction: 'asc' },
      filters: { status: { filters: ['active'] } },
      selection: ['r1', 'r2'],
      __autoPagination: { page: 2, perPage: 20 },
    });
  });

  it('exposes query fields directly (query.keyword) with no values wrapper', () => {
    const bindings = createCrudEvaluationBindings({
      pagination: { currentPage: 1, pageSize: 10 },
      query: { keyword: 'test' },
      sort: {},
      filters: {},
      selection: [],
    });

    expect((bindings.query as Record<string, unknown>).keyword).toBe('test');
    expect((bindings.query as Record<string, unknown>).values).toBeUndefined();
    expect(bindings.refreshCount).toBeUndefined();
  });
});

describe('useCrudStatusPublisher', () => {
  it('publishes only when scope/path exist and summary changes', () => {
    const update = vi.fn();
    const scope = { update };
    const summary = { kind: 'crud', total: 1 };

    const { rerender } = render(
      <StatusProbe scope={scope} statusPath="status.path" summary={summary} />,
    );
    expect(update).toHaveBeenCalledWith('status.path', summary);

    rerender(
      <StatusProbe scope={scope} statusPath="status.path" summary={{ kind: 'crud', total: 1 }} />,
    );
    expect(update).toHaveBeenCalledTimes(1);

    rerender(
      <StatusProbe scope={scope} statusPath="status.path" summary={{ kind: 'crud', total: 2 }} />,
    );
    expect(update).toHaveBeenCalledTimes(2);
    expect(update.mock.calls[1]).toEqual(['status.path', { kind: 'crud', total: 2 }]);

    rerender(
      <StatusProbe
        scope={undefined}
        statusPath="status.path"
        summary={{ kind: 'crud', total: 3 }}
      />,
    );
    rerender(
      <StatusProbe scope={scope} statusPath={undefined} summary={{ kind: 'crud', total: 4 }} />,
    );
    expect(update).toHaveBeenCalledTimes(3);
    expect(update.mock.calls[2]).toEqual(['status.path', undefined]);
  });

  it('clears previously published status on unmount', () => {
    const update = vi.fn();
    const scope = { update };

    const view = render(
      <StatusProbe scope={scope} statusPath="status.path" summary={{ kind: 'crud', total: 1 }} />,
    );

    view.unmount();

    expect(update).toHaveBeenLastCalledWith('status.path', undefined);
  });
});


describe('useCrudRuntimeState', () => {
  beforeEach(() => {
    mockState.scopeData = {};
  });

  it('reads owner/scope state and initializes missing scope branches', () => {
    mockState.scopeData = {
      owner: {
        query: { role: 'admin' },
        pagination: { currentPage: 4, pageSize: 25 },
        sort: { field: 'name', order: 'desc' },
        filters: { status: 'active' },
        selection: ['r2'],
      },
    };
    const update = vi.fn();
    const scope = {
      update,
      readVisible: () => ({
        owner: {
          query: { role: 'admin' },
          pagination: { currentPage: 4, pageSize: 25 },
          sort: { field: 'name', order: 'desc' },
          filters: { status: 'active' },
          selection: ['r2'],
        },
      }),
    };
    let runtimeState: any;

    render(
      <RuntimeStateProbe
        args={{
          scope,
          queryStatePath: 'query',
          paginationStatePath: 'pagination',
          sortStatePath: 'sort',
          filterStatePath: 'filters',
          selectionStatePath: 'selection',
          defaultQuery: { role: 'user' },
          fallbackPageSize: 10,
        }}
        onReady={(value) => {
          runtimeState = value;
        }}
      />,
    );

    expect(runtimeState.queryState).toEqual({ role: 'user' });
    expect(runtimeState.paginationState).toEqual({ currentPage: 1, pageSize: 10 });
    expect(runtimeState.sortState).toEqual({ column: undefined, direction: undefined });
    expect(runtimeState.filterState).toEqual({});
    expect(runtimeState.selectedRowKeys).toEqual([]);
    expect(update).toHaveBeenCalledWith('query', { role: 'user' });
    expect(update).toHaveBeenCalledWith('pagination', { currentPage: 1, pageSize: 10 });
    expect(update).toHaveBeenCalledWith('sort', {});
    expect(update).toHaveBeenCalledWith('filters', {});
    expect(update).toHaveBeenCalledWith('selection', []);
  });

  it('prefers explicit scope state over owner fallbacks and avoids initialization when already present', () => {
    mockState.scopeData = {
      owner: {
        query: { role: 'owner' },
        pagination: { currentPage: 9, pageSize: 50 },
        sort: { field: 'ownerField', order: 'asc' },
        filters: { status: 'owner' },
        selection: ['owner-key'],
      },
      query: { role: 'scope' },
      pagination: { currentPage: 2, pageSize: 15 },
      sort: { field: 'scopeField', order: 'desc' },
      filters: { status: 'scope' },
      selection: ['scope-key'],
    };

    const update = vi.fn();
    const scope = {
      update,
      readVisible: () => mockState.scopeData,
    };
    let runtimeState: any;

    render(
      <RuntimeStateProbe
        args={{
          scope,
          queryStatePath: 'query',
          paginationStatePath: 'pagination',
          sortStatePath: 'sort',
          filterStatePath: 'filters',
          selectionStatePath: 'selection',
          defaultQuery: {},
          fallbackPageSize: 10,
        }}
        onReady={(value) => {
          runtimeState = value;
        }}
      />,
    );

    expect(runtimeState.queryState).toEqual({ role: 'scope' });
    expect(runtimeState.paginationState).toEqual({ currentPage: 2, pageSize: 15 });
    expect(runtimeState.sortState).toEqual({ column: 'scopeField', direction: 'desc' });
    expect(runtimeState.filterState).toEqual({ status: { filters: ['scope'] } });
    expect(runtimeState.selectedRowKeys).toEqual(['scope-key']);
    expect(update).not.toHaveBeenCalled();
  });

  it('does not subscribe through ownerStatePath fallbacks once slice paths exist', () => {
    mockState.scopeData = {
      owner: {
        query: { role: 'owner' },
        pagination: { currentPage: 9, pageSize: 99 },
        sort: { field: 'ownerField', order: 'asc' },
        filters: { status: 'owner' },
        selection: ['owner-key'],
      },
      query: { role: 'scope' },
      pagination: { currentPage: 3, pageSize: 20 },
      sort: { field: 'scopeField', order: 'desc' },
      filters: { status: 'scope' },
      selection: ['scope-key'],
    };

    const update = vi.fn();
    const scope = {
      update,
      readVisible: () => mockState.scopeData,
    };
    let runtimeState: any;

    const view = render(
      <RuntimeStateProbe
        args={{
          scope,
          queryStatePath: 'query',
          paginationStatePath: 'pagination',
          sortStatePath: 'sort',
          filterStatePath: 'filters',
          selectionStatePath: 'selection',
          defaultQuery: {},
          fallbackPageSize: 10,
        }}
        onReady={(value) => {
          runtimeState = value;
        }}
      />,
    );

    expect(runtimeState.queryState).toEqual({ role: 'scope' });

    mockState.scopeData = {
      ...mockState.scopeData,
      owner: {
        query: { role: 'owner-updated' },
        pagination: { currentPage: 5, pageSize: 15 },
        sort: { field: 'ownerOnly', order: 'asc' },
        filters: { status: 'owner-updated' },
        selection: ['owner-updated'],
      },
      query: { role: 'scope' },
      pagination: { currentPage: 3, pageSize: 20 },
      sort: { field: 'scopeField', order: 'desc' },
      filters: { status: 'scope' },
      selection: ['scope-key'],
    };

    view.rerender(
      <RuntimeStateProbe
        args={{
          scope,
          queryStatePath: 'query',
          paginationStatePath: 'pagination',
          sortStatePath: 'sort',
          filterStatePath: 'filters',
          selectionStatePath: 'selection',
          defaultQuery: {},
          fallbackPageSize: 10,
        }}
        onReady={(value) => {
          runtimeState = value;
        }}
      />,
    );

    expect(runtimeState.queryState).toEqual({ role: 'scope' });
    expect(runtimeState.paginationState).toEqual({ currentPage: 3, pageSize: 20 });
    expect(runtimeState.sortState).toEqual({ column: 'scopeField', direction: 'desc' });
    expect(runtimeState.filterState).toEqual({ status: { filters: ['scope'] } });
    expect(runtimeState.selectedRowKeys).toEqual(['scope-key']);
    expect(update).not.toHaveBeenCalled();
  });
});

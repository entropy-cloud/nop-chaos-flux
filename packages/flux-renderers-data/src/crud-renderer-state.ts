import { useEffect, useMemo, useRef } from 'react';
import {
  getIn,
  type ActionContext,
  type RendererComponentProps,
  type ScopeRef,
} from '@nop-chaos/flux-core';
import {
  useCurrentComponentRegistry,
  useScopeSelector,
  useStatusPathPublication,
} from '@nop-chaos/flux-react';
import type { CrudSchema, CrudStatusSummary } from './crud-schema.js';

export const EMPTY_ROWS: unknown[] = [];
export const DEFAULT_PAGE_SIZE = 10;
export const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

export interface CrudPaginationState {
  currentPage: number;
  pageSize: number;
}

export interface CrudSortState {
  column?: string;
  direction?: 'asc' | 'desc';
}

export type CrudFilterState = Record<string, { filters?: string[]; keyword?: string }>;

// Flat query state: query fields are stored directly under the query scope path
// (e.g. $_crud.<id>.query.keyword) with no `values` wrapper. `refreshCount` is
// tracked internally by the component (not exposed to CRUD scope/bindings).
export type CrudQueryState = Record<string, unknown>;

export interface CrudResolvedSource {
  rows: unknown[];
  total?: number;
  serverPagination?: { currentPage?: number; pageSize?: number };
}

export interface CrudNormalizedSourceContext {
  rows: unknown[];
  total: number;
  page?: number;
  pageSize?: number;
}

import {
  isRecord,
  toRecord,
  toPositiveNumber,
  toStringArray,
  shallowEqualRecords,
} from '@nop-chaos/flux-core';
import { toPartialActionContext } from './table-renderer/capability-action-context.js';

export function normalizePagination(value: unknown, fallbackPageSize: number): CrudPaginationState {
  const record = toRecord(value);
  return {
    currentPage: toPositiveNumber(record.currentPage, 1),
    pageSize: toPositiveNumber(record.pageSize, fallbackPageSize),
  };
}

export function normalizeSort(value: unknown): CrudSortState {
  const record = toRecord(value);
  const column =
    typeof record.column === 'string'
      ? record.column
      : typeof record.field === 'string'
        ? record.field
        : undefined;
  const direction =
    record.direction === 'asc' || record.direction === 'desc'
      ? record.direction
      : record.order === 'asc' || record.order === 'desc'
        ? record.order
        : undefined;
  return {
    column,
    direction,
  };
}

function normalizeCrudFilterEntry(value: unknown) {
  if (typeof value === 'string' && value.length > 0) {
    return { filters: [value] };
  }

  if (Array.isArray(value)) {
    const filters = value.filter((item): item is string => typeof item === 'string');
    return filters.length > 0 ? { filters } : undefined;
  }

  if (!isRecord(value)) {
    return undefined;
  }

  const filters = Array.isArray(value.filters)
    ? value.filters.filter((item): item is string => typeof item === 'string')
    : undefined;
  const keyword = typeof value.keyword === 'string' && value.keyword.length > 0 ? value.keyword : undefined;

  if ((!filters || filters.length === 0) && keyword === undefined) {
    return undefined;
  }

  return { filters, keyword };
}

export function normalizeCrudFilters(value: unknown): CrudFilterState {
  if (!isRecord(value)) {
    return {};
  }

  const normalized: CrudFilterState = {};

  for (const [key, entry] of Object.entries(value)) {
    const nextEntry = normalizeCrudFilterEntry(entry);
    if (nextEntry !== undefined) {
      normalized[key] = nextEntry;
    }
  }

  return normalized;
}

function areCrudFilterStatesEqual(left: CrudFilterState, right: CrudFilterState): boolean {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);

  if (leftKeys.length !== rightKeys.length) {
    return false;
  }

  return leftKeys.every((key) => {
    const leftEntry = left[key];
    const rightEntry = right[key];

    if (!leftEntry || !rightEntry) {
      return leftEntry === rightEntry;
    }

    if (leftEntry.keyword !== rightEntry.keyword) {
      return false;
    }

    const leftFilters = leftEntry.filters ?? [];
    const rightFilters = rightEntry.filters ?? [];

    if (leftFilters.length !== rightFilters.length) {
      return false;
    }

    return leftFilters.every((value, index) => value === rightFilters[index]);
  });
}

// Dict-projection cells arrive as { value, label } records (e.g. role columns);
// query values are the raw option values, so matching resolves through `.value`.
function resolveComparableCell(cell: unknown): unknown {
  if (isRecord(cell) && 'value' in cell) {
    return cell.value;
  }
  return cell;
}

function asRangeBound(value: unknown): string | number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : value.trim();
  }
  return undefined;
}

// Plan 550 IS-advanced-query-001: the client-side query channel (loadAllData
// mode) must honor the same range conventions the request channel documents:
// `min<Field>`/`max<Field>` bound a comparable row field, `<field>Range`
// carries a 'start,end' (or [start, end]) pair. Bounds compare numerically
// when both sides are numeric, otherwise as strings (ISO dates compare
// lexicographically).
const MIN_RANGE_KEY = /^min([A-Z])(.*)$/;
const MAX_RANGE_KEY = /^max([A-Z])(.*)$/;
const FIELD_RANGE_KEY = /^(.+[a-z])Range$/;

function compareRangeCell(cell: unknown, bound: string | number, side: 'min' | 'max'): boolean {
  const cellNumber =
    typeof cell === 'number'
      ? cell
      : typeof cell === 'string' && cell.trim() !== '' && Number.isFinite(Number(cell))
        ? Number(cell)
        : undefined;
  if (cellNumber !== undefined && typeof bound === 'number') {
    return side === 'min' ? cellNumber >= bound : cellNumber <= bound;
  }
  const cellText = String(cell ?? '');
  if (!cellText) {
    return false;
  }
  return side === 'min' ? cellText >= String(bound) : cellText <= String(bound);
}

function resolveQueryRangeFilter(
  row: Record<string, unknown>,
  field: string,
  value: unknown,
): boolean | undefined {
  const minMatch = MIN_RANGE_KEY.exec(field);
  const maxMatch = MAX_RANGE_KEY.exec(field);
  if (minMatch || maxMatch) {
    const bound = asRangeBound(value);
    if (bound === undefined) {
      return undefined;
    }
    const match = (minMatch ?? maxMatch)!;
    const target = match[1].toLowerCase() + match[2];
    return compareRangeCell(row[target], bound, minMatch ? 'min' : 'max');
  }

  const fieldRangeMatch = FIELD_RANGE_KEY.exec(field);
  if (fieldRangeMatch) {
    const parts = Array.isArray(value)
      ? value
      : typeof value === 'string' && value.includes(',')
        ? value.split(',')
        : undefined;
    if (!parts) {
      return undefined;
    }
    const start = asRangeBound(parts[0]);
    const end = asRangeBound(parts[1]);
    if (start === undefined && end === undefined) {
      return undefined;
    }
    const cell = row[fieldRangeMatch[1]];
    if (start !== undefined && !compareRangeCell(cell, start, 'min')) {
      return false;
    }
    if (end !== undefined && !compareRangeCell(cell, end, 'max')) {
      return false;
    }
    return true;
  }

  return undefined;
}

export function applyQueryToRows(rows: unknown[], query: Record<string, unknown>) {
  const entries = Object.entries(query).filter(([, value]) => {
    if (value == null) return false;
    if (typeof value === 'string') return value.trim().length > 0;
    if (Array.isArray(value)) return value.length > 0;
    return true;
  });

  if (entries.length === 0) {
    return rows;
  }

  return rows.filter((row) => {
    if (!isRecord(row)) {
      return false;
    }

    return entries.every(([field, value]) => {
      const rangeResult = resolveQueryRangeFilter(row, field, value);
      if (rangeResult !== undefined) {
        return rangeResult;
      }
      const cell = resolveComparableCell(row[field]);
      if (Array.isArray(value)) {
        return value.includes(cell as never);
      }
      if (typeof value === 'string') {
        const needle = value.trim().toLowerCase();
        if (!needle) {
          return true;
        }
        if (field.toLowerCase().includes('keyword')) {
          return Object.values(row).some((part) =>
            String(resolveComparableCell(part) ?? '')
              .toLowerCase()
              .includes(needle),
          );
        }
        return String(cell ?? '')
          .toLowerCase()
          .includes(needle);
      }
      return cell === value;
    });
  });
}

export function normalizeCrudSourceValue(value: unknown): CrudResolvedSource {
  if (Array.isArray(value)) {
    return {
      rows: value,
      total: value.length,
    };
  }

  const record = toRecord(value);
  const rows = Array.isArray(record.items)
    ? record.items
    : Array.isArray(record.rows)
      ? record.rows
      : Array.isArray(record.records)
        ? record.records
        : Array.isArray(record.list)
          ? record.list
          : EMPTY_ROWS;

  const total =
    typeof record.total === 'number' && Number.isFinite(record.total)
      ? record.total
      : typeof record.count === 'number' && Number.isFinite(record.count)
        ? record.count
        : rows.length;

  const serverPage =
    typeof record.page === 'number' && Number.isFinite(record.page)
      ? record.page
      : typeof record.currentPage === 'number' && Number.isFinite(record.currentPage)
        ? record.currentPage
        : undefined;
  const serverPageSize =
    typeof record.pageSize === 'number' && Number.isFinite(record.pageSize)
      ? record.pageSize
      : typeof record.perPage === 'number' && Number.isFinite(record.perPage)
        ? record.perPage
        : undefined;

  const serverPagination =
    serverPage !== undefined || serverPageSize !== undefined
      ? { currentPage: serverPage, pageSize: serverPageSize }
      : undefined;

  return {
    rows,
    total,
    serverPagination,
  };
}

/**
 * Normalizes a CRUD source value into a compact source context
 * (rows/total/page/pageSize) for host-side consumption.
 *
 * Exported from the package root barrel as a stable public utility. Currently
 * has no external consumers; kept public as an intentional maintenance
 * surface (see docs/audits/multi-audit-r2-verdicts.md 01-03).
 */
export function createCrudNormalizedSourceContext(value: unknown): CrudNormalizedSourceContext {
  const normalized = normalizeCrudSourceValue(value);
  return {
    rows: normalized.rows,
    total: normalized.total ?? normalized.rows.length,
    page: normalized.serverPagination?.currentPage,
    pageSize: normalized.serverPagination?.pageSize,
  };
}

export function useCrudStatusPublisher(
  scope: ScopeRef | undefined,
  statusPath: string | undefined,
  summary: CrudStatusSummary,
) {
  useStatusPathPublication(scope, statusPath, summary);
}

export function createCrudEvaluationBindings(args: {
  pagination: CrudPaginationState;
  query: Record<string, unknown>;
  sort: CrudSortState;
  filters: CrudFilterState;
  selection: string[];
  pageField?: string;
  pageSizeField?: string;
}): Record<string, unknown> {
  return {
    pagination: { currentPage: args.pagination.currentPage, pageSize: args.pagination.pageSize },
    query: { ...args.query },
    sort: { column: args.sort.column, direction: args.sort.direction },
    filters: { ...args.filters },
    selection: [...args.selection],
    __autoPagination: {
      [args.pageField ?? 'page']: args.pagination.currentPage,
      [args.pageSizeField ?? 'perPage']: args.pagination.pageSize,
    },
  };
}

export function useCrudHandle(
  props: RendererComponentProps<CrudSchema>,
  selectedRowKeys: unknown[],
  clearSelection: () => void,
  handleRefresh: (ctx?: Partial<ActionContext>) => void,
  toggleSelection: (key: unknown) => void,
  handleLoadMore: () => Promise<unknown> | void,
  querySubmit?: (payload?: { values?: Record<string, unknown> }) => Promise<void>,
  queryReset?: () => void,
  setSelection?: (keys: unknown[]) => void,
) {
  const componentRegistry = useCurrentComponentRegistry();
  const cid = props.meta.cid;
  const id = props.id;
  const name = (props.props as CrudSchema).name as string | undefined;
  const nodeScope = props.node?.scope;

  // Latest-mirror pattern (calendar navRef / kanban surface precedent): the
  // registry surface reads handlers + selection through a ref so selection
  // toggles and query churn no longer tear down/re-register all six handle
  // indexes per state change (plan 2026-09-29-4 R2-P15). Re-registration is
  // keyed on identity + method-set presence only.
  const latestRef = useRef({ selectedRowKeys, clearSelection, handleRefresh, toggleSelection, handleLoadMore, querySubmit, queryReset, setSelection });
  useEffect(() => {
    latestRef.current = { selectedRowKeys, clearSelection, handleRefresh, toggleSelection, handleLoadMore, querySubmit, queryReset, setSelection };
  });

  const hasQuerySubmit = querySubmit != null;
  const hasQueryReset = queryReset != null;

  useEffect(() => {
    if (!componentRegistry || cid === undefined) {
      return;
    }

    const methods = ['refresh', 'getSelection', 'clearSelection', 'toggleSelection', 'loadMore'];
    if (latestRef.current.setSelection) methods.push('setSelection');
    if (latestRef.current.querySubmit) methods.push('querySubmit');
    if (latestRef.current.queryReset) methods.push('queryReset');

    return componentRegistry.register(
      {
        id,
        name,
        type: 'crud',
        scope: nodeScope,
        capabilities: {
          hasMethod(method) {
            return methods.includes(method);
          },
          listMethods() {
            return methods;
          },
          async invoke(method, payload, ctx) {
            const latest = latestRef.current;
            switch (method) {
              case 'refresh':
                latest.handleRefresh(toPartialActionContext(ctx));
                return { ok: true };
              case 'getSelection':
                return { ok: true, data: latest.selectedRowKeys };
              case 'clearSelection':
                latest.clearSelection();
                return { ok: true };
              case 'setSelection':
                if (latest.setSelection) {
                  // Permissive payload face (matches the table setSelection
                  // contract kind:unknown): accept a bare array, the
                  // {selectedRowKeys} envelope, or a preserve-literal wrapper.
                  const raw = payload as
                    | { selectedRowKeys?: unknown[]; value?: unknown }
                    | unknown[]
                    | undefined;
                  const keys = Array.isArray(raw)
                    ? raw
                    : Array.isArray((raw as { selectedRowKeys?: unknown[] })?.selectedRowKeys)
                      ? (raw as { selectedRowKeys: unknown[] }).selectedRowKeys
                      : Array.isArray((raw as { value?: unknown[] })?.value)
                        ? (raw as { value: unknown[] }).value
                        : [];
                  latest.setSelection(keys);
                  return { ok: true };
                }
                return { ok: false, error: new Error('setSelection not available') };
              case 'toggleSelection':
                latest.toggleSelection((payload as { key?: unknown } | undefined)?.key);
                return { ok: true };
              case 'loadMore':
                latest.handleLoadMore();
                return { ok: true };
              case 'querySubmit':
                if (latest.querySubmit) {
                  // payload.values carries external target-submission values
                  // (AMIS form.target, e.g. an aside filter form)
                  await latest.querySubmit(
                    (payload as { values?: Record<string, unknown> } | undefined),
                  );
                  return { ok: true };
                }
                return { ok: false, error: new Error('querySubmit not available') };
              case 'queryReset':
                if (latest.queryReset) {
                  latest.queryReset();
                  return { ok: true };
                }
                return { ok: false, error: new Error('queryReset not available') };
              default:
                return { ok: false, error: new Error(`Unknown method: ${method}`) };
            }
          },
        },
      },
      { cid },
    );
  }, [componentRegistry, cid, id, name, nodeScope, hasQuerySubmit, hasQueryReset]);
}

export function useCrudRuntimeState(args: {
  scope: ScopeRef | undefined;
  queryStatePath: string;
  paginationStatePath: string;
  sortStatePath: string;
  filterStatePath: string;
  selectionStatePath: string;
  defaultQuery: Record<string, unknown>;
  fallbackPageSize: number;
}) {
  const {
    scope,
    queryStatePath,
    paginationStatePath,
    sortStatePath,
    filterStatePath,
    selectionStatePath,
    defaultQuery,
    fallbackPageSize,
  } = args;

  const queryState = useScopeSelector(
    (scopeData) => {
      const query = getIn(scopeData, queryStatePath);
      return isRecord(query) ? toRecord(query) : defaultQuery;
    },
    shallowEqualRecords,
    { paths: [queryStatePath] },
  );

  const paginationState = useScopeSelector(
    (scopeData) => normalizePagination(getIn(scopeData, paginationStatePath), fallbackPageSize),
    (a, b) => a.currentPage === b.currentPage && a.pageSize === b.pageSize,
    { paths: [paginationStatePath] },
  );

  const sortState = useScopeSelector(
    (scopeData) => normalizeSort(getIn(scopeData, sortStatePath)),
    (a, b) => a.column === b.column && a.direction === b.direction,
    { paths: [sortStatePath] },
  );

  const filterState = useScopeSelector(
    (scopeData) => normalizeCrudFilters(getIn(scopeData, filterStatePath)),
    areCrudFilterStatesEqual,
    { paths: [filterStatePath] },
  );

  const selectedRowKeys = useScopeSelector(
    (scopeData) => toStringArray(getIn(scopeData, selectionStatePath)),
    (a, b) => a.length === b.length && a.every((value, index) => value === b[index]),
    { paths: [selectionStatePath] },
  );

  useEffect(() => {
    if (!scope) {
      return;
    }

    const snapshot = scope.readVisible();

    if (!isRecord(getIn(snapshot, queryStatePath))) {
      scope.update(queryStatePath, defaultQuery);
    }
    if (!getIn(snapshot, paginationStatePath)) {
      scope.update(paginationStatePath, { currentPage: 1, pageSize: fallbackPageSize });
    }
    if (!isRecord(getIn(snapshot, sortStatePath))) {
      scope.update(sortStatePath, {});
    }
    if (!isRecord(getIn(snapshot, filterStatePath))) {
      scope.update(filterStatePath, {});
    }
    if (!Array.isArray(getIn(snapshot, selectionStatePath))) {
      scope.update(selectionStatePath, []);
    }
  }, [
    fallbackPageSize,
    filterStatePath,
    defaultQuery,
    paginationStatePath,
    queryStatePath,
    scope,
    selectionStatePath,
    sortStatePath,
  ]);

  return useMemo(
    () => ({ queryState, paginationState, sortState, filterState, selectedRowKeys }),
    [queryState, paginationState, sortState, filterState, selectedRowKeys],
  );
}


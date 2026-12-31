import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getIn, type RendererComponentProps } from '@nop-chaos/flux-core';
import { useOwnershipScopeValue, useRenderScope } from '@nop-chaos/flux-react';
import type { TableSchema } from '../schemas.js';
import { createTableEventContext } from './table-event-context.js';
import type { MultiSortState, SortEntry, SortState } from './types.js';

function isDevRuntime() {
  const importMeta = import.meta as ImportMeta & { env?: { DEV?: boolean } };
  return importMeta.env?.DEV === true;
}

function toSortDirection(value: unknown): SortState['direction'] {
  return value === 'asc' || value === 'desc' ? value : null;
}

function toSingleSortState(value: unknown): SortState {
  const record = value as { column?: unknown; field?: unknown; direction?: unknown; order?: unknown } | undefined;
  return {
    column:
      typeof record?.column === 'string'
        ? record.column
        : typeof record?.field === 'string'
          ? record.field
          : '',
    direction: toSortDirection(record?.direction ?? record?.order),
  };
}

function toMultiSortState(value: unknown): MultiSortState {
  if (Array.isArray(value)) {
    return value
      .map((entry) => {
        if (!entry || typeof entry !== 'object') return null;
        const record = entry as { column?: unknown; field?: unknown; direction?: unknown; order?: unknown };
        const column =
          typeof record.column === 'string'
            ? record.column
            : typeof record.field === 'string'
              ? record.field
              : '';
        const direction = toSortDirection(record.direction ?? record.order);
        if (!column || !direction) return null;
        return { column, direction } satisfies SortEntry;
      })
      .filter((entry): entry is SortEntry => entry !== null);
  }
  const single = toSingleSortState(value);
  if (!single.column || !single.direction) return [];
  return [{ column: single.column, direction: single.direction }];
}

function singleToEntries(state: SortState): MultiSortState {
  if (!state.column || !state.direction) return [];
  return [{ column: state.column, direction: state.direction }];
}

function entriesToSingle(entries: MultiSortState): SortState {
  if (entries.length === 0) return { column: '', direction: null };
  const first = entries[0]!;
  return { column: first.column, direction: first.direction };
}

function entriesEqual(a: MultiSortState, b: MultiSortState): boolean {
  if (a.length !== b.length) return false;
  return a.every((entry, index) => {
    const other = b[index];
    return Boolean(other) && entry.column === other.column && entry.direction === other.direction;
  });
}

export interface UseTableSortApi {
  sortState: SortState;
  sortEntries: MultiSortState;
  handleSort: (columnName: string, multiKey?: boolean) => void;
}

export function useTableSort(
  schemaProps: TableSchema,
  onSortChange: RendererComponentProps<TableSchema>['events']['onSortChange'],
  columns: NonNullable<TableSchema['columns']>,
): UseTableSortApi {
  const controlledSortInput = schemaProps as TableSchema & {
    sortColumn?: unknown;
    sortDirection?: unknown;
    sort?: unknown;
    sortEntries?: unknown;
  };
  const renderScope = useRenderScope();
  const sortOwnership = schemaProps.sortOwnership ?? 'local';
  const sortStatePath =
    typeof schemaProps.sortStatePath === 'string' ? schemaProps.sortStatePath : undefined;

  // FM-016 (RM-11, mirrors use-column-resize): scope ownership without a
  // statePath degrades to local with a dev warning (per-render, same shape as
  // the use-column-resize precedent) — the old code fell between the scope
  // and local write branches, so sorting was a fully silent no-op under this
  // misconfiguration.
  if (sortOwnership === 'scope' && !sortStatePath && isDevRuntime()) {
    console.warn(
      '[TableRenderer] sortOwnership: "scope" requires sortStatePath; falling back to local sort state.',
    );
  }
  const effectiveSortOwnership =
    sortOwnership === 'scope' && !sortStatePath ? 'local' : sortOwnership;
  const multiSortEnabled = schemaProps.multiSort === true;

  const [localSingleSort, setLocalSingleSort] = useState<SortState>({ column: '', direction: null });
  const [localMultiEntries, setLocalMultiEntries] = useState<MultiSortState>([]);
  const [localMultiActive, setLocalMultiActive] = useState<boolean>(multiSortEnabled);
  // 快速连点竞态（stripe-replica-interactions aria-sort 恒 ascending 根因）：handleSort 的方向
  // 翻转读渲染闭包里的 sortState/sortEntries，而排序写入经 startTransition 延迟提交——第二次
  // 点击在提交前到达时读到的仍是旧方向（asc→asc，丢一次翻转）。ref 镜像 handleSort 自己写下
  // 的最新态（提交后由 effect 对齐权威值），使连点序列确定性推进 none→asc→desc。
  const lastSortStateRef = useRef<SortState | null>(null);
  const lastSortEntriesRef = useRef<MultiSortState | null>(null);

  const controlledSingleSort = useMemo<SortState>(() => {
    if (multiSortEnabled) {
      const entries = toMultiSortState(
        controlledSortInput.sortEntries ?? controlledSortInput.sort,
      );
      if (entries.length === 0) return { column: '', direction: null };
      return { column: entries[0]!.column, direction: entries[0]!.direction };
    }
    return toSingleSortState({
      column: controlledSortInput.sortColumn,
      field: (controlledSortInput.sort as { column?: unknown } | undefined)?.column,
      direction: controlledSortInput.sortDirection,
      order: (controlledSortInput.sort as { direction?: unknown } | undefined)?.direction,
    });
  }, [controlledSortInput, multiSortEnabled]);

  const controlledMultiEntries = useMemo<MultiSortState>(
    () =>
      multiSortEnabled
        ? toMultiSortState(controlledSortInput.sortEntries ?? controlledSortInput.sort)
        : singleToEntries(controlledSingleSort),
    [controlledSortInput.sort, controlledSortInput.sortEntries, controlledSingleSort, multiSortEnabled],
  );

  const scopeSortActive = effectiveSortOwnership === 'scope' && !!sortStatePath;
  const scopeSingleSort = useOwnershipScopeValue<SortState | undefined>(
    scopeSortActive && !multiSortEnabled ? 'scope' : 'local',
    sortStatePath,
    {
      select: (scopeData) => toSingleSortState(getIn(scopeData, sortStatePath as string)),
      equality: (a, b) => a?.column === b?.column && a?.direction === b?.direction,
    },
  );

  const scopeMultiEntries = useOwnershipScopeValue<MultiSortState | undefined>(
    scopeSortActive && multiSortEnabled ? 'scope' : 'local',
    sortStatePath,
    {
      select: (scopeData) => toMultiSortState(getIn(scopeData, sortStatePath as string)),
      equality: (a, b) => (a && b ? entriesEqual(a, b) : a === b),
    },
  );

  const isMultiMode = multiSortEnabled || localMultiActive;

  const sortEntries = useMemo<MultiSortState>(() => {
    if (isMultiMode) {
      if (effectiveSortOwnership === 'controlled') {
        if (multiSortEnabled && controlledMultiEntries.length === 0) {
          const importMeta = import.meta as ImportMeta & { env?: { DEV?: boolean } };
          if (importMeta.env?.DEV === true) {
            console.warn(
              '[TableRenderer] multiSort: true with sortOwnership: "controlled" but no sort state provided; falling back to empty (no active sort).',
            );
          }
        }
        return controlledMultiEntries;
      }
      if (effectiveSortOwnership === 'scope') return scopeMultiEntries ?? [];
      return localMultiEntries;
    }
    return singleToEntries(effectiveSortOwnership === 'controlled' ? controlledSingleSort : effectiveSortOwnership === 'scope' ? (scopeSingleSort ?? { column: '', direction: null }) : localSingleSort);
  }, [
    controlledMultiEntries,
    controlledSingleSort,
    isMultiMode,
    localMultiEntries,
    localSingleSort,
    multiSortEnabled,
    scopeMultiEntries,
    scopeSingleSort,
    effectiveSortOwnership,
  ]);

  const sortState = useMemo<SortState>(() => {
    if (isMultiMode) {
      if (effectiveSortOwnership === 'controlled') return controlledSingleSort;
      if (effectiveSortOwnership === 'scope') {
        const entries = scopeMultiEntries ?? [];
        return entries.length === 0
          ? { column: '', direction: null }
          : { column: entries[0]!.column, direction: entries[0]!.direction };
      }
      return entriesToSingle(localMultiEntries);
    }
    if (effectiveSortOwnership === 'controlled') return controlledSingleSort;
    if (effectiveSortOwnership === 'scope') return scopeSingleSort ?? { column: '', direction: null };
    return localSingleSort;
  }, [
    controlledSingleSort,
    isMultiMode,
    localMultiEntries,
    localSingleSort,
    scopeMultiEntries,
    scopeSingleSort,
    effectiveSortOwnership,
  ]);

  useEffect(() => {
    lastSortStateRef.current = null;
    lastSortEntriesRef.current = null;
  }, [sortEntries, sortState]);

  const handleSort = useCallback(
    (columnName: string, multiKey?: boolean) => {
      if (!columnName || !columns.find((c) => c.name === columnName && c.sortable)) {
        return;
      }

      const accumulate = multiSortEnabled || multiKey === true;

      if (accumulate) {
        const baseEntries = lastSortEntriesRef.current ?? sortEntries;
        const current = baseEntries.find((entry) => entry.column === columnName);
        let nextDirection: 'asc' | 'desc' | null;
        if (!current) {
          nextDirection = 'asc';
        } else if (current.direction === 'asc') {
          nextDirection = 'desc';
        } else if (current.direction === 'desc') {
          nextDirection = null;
        } else {
          nextDirection = 'asc';
        }

        let nextEntries: MultiSortState;
        if (nextDirection === null) {
          nextEntries = baseEntries.filter((entry) => entry.column !== columnName);
        } else if (!current) {
          nextEntries = [...baseEntries, { column: columnName, direction: nextDirection }];
        } else {
          nextEntries = baseEntries.map((entry) =>
            entry.column === columnName ? { column: columnName, direction: nextDirection } : entry,
          );
        }
        lastSortEntriesRef.current = nextEntries;
        lastSortStateRef.current = nextEntries[0]
          ? { column: nextEntries[0].column, direction: nextEntries[0].direction }
          : { column: columnName, direction: null };

        startTransition(() => {
          if (effectiveSortOwnership === 'scope' && sortStatePath) {
            renderScope.update(sortStatePath, nextEntries);
          } else if (effectiveSortOwnership === 'local') {
            setLocalMultiEntries(nextEntries);
            setLocalMultiActive(true);
            const primary = nextEntries[0];
            setLocalSingleSort(
              primary
                ? { column: primary.column, direction: primary.direction }
                : { column: columnName, direction: null },
            );
          }
        });

        const payload = {
          type: 'table:sort-change' as const,
          column: columnName,
          direction: nextDirection,
          sort: nextEntries,
          sortEntries: nextEntries,
        };

        onSortChange?.(
          null,
          createTableEventContext(payload, {
            scope: renderScope,
            event: payload,
          }),
        );
        return;
      }

      const prev = lastSortStateRef.current ?? sortState;
      let newDirection: 'asc' | 'desc' | null;
      if (prev.column !== columnName) {
        newDirection = 'asc';
      } else if (prev.direction === 'asc') {
        newDirection = 'desc';
      } else if (prev.direction === 'desc') {
        newDirection = null;
      } else {
        newDirection = 'asc';
      }

      const newState = { column: columnName, direction: newDirection } satisfies SortState;
      lastSortStateRef.current = newState;
      lastSortEntriesRef.current = newDirection === null ? [] : [{ column: columnName, direction: newDirection }];

      startTransition(() => {
        if (effectiveSortOwnership === 'scope' && sortStatePath) {
          renderScope.update(sortStatePath, newState);
        } else if (effectiveSortOwnership === 'local') {
          setLocalSingleSort(newState);
          setLocalMultiActive(false);
          setLocalMultiEntries([]);
        }
      });

      const payload = {
        type: 'table:sort-change' as const,
        column: columnName,
        direction: newDirection,
        sort: newState,
      };

      onSortChange?.(
        null,
        createTableEventContext(payload, {
          scope: renderScope,
          event: payload,
        }),
      );
    },
    [columns, multiSortEnabled, onSortChange, renderScope, sortEntries, effectiveSortOwnership, sortState, sortStatePath],
  );

  return { sortState, sortEntries, handleSort };
}

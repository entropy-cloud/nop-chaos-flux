export { asReactNode } from '@nop-chaos/flux-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ComponentHandleRegistry,
  InstanceFrame,
  RendererComponentProps,
} from '@nop-chaos/flux-core';
import { getIn, toPositiveNumber } from '@nop-chaos/flux-core';
import { t } from '@nop-chaos/flux-i18n';
import {
  hasRendererSlotContent,
  resolveRendererSlotContent,
  useCurrentComponentRegistry,
  useRenderInstancePath,
  useRenderScope,
} from '@nop-chaos/flux-react';
import { Button, Spinner, cn, useIsMobile } from '@nop-chaos/ui';
import { optionRowValueMatches, useScopeSelector } from '@nop-chaos/flux-react';
import type { ListSchema, ListSelectionMode, OptionRowConfig } from './schemas.js';
import {
  resolveListPaginationOwnership,
  useListPagination,
  type ResolvedListPagination,
} from './list-pagination.js';
import { useInfiniteScroll } from './use-infinite-scroll.js';
import { consumeLoadResult } from './infinite-load.js';
import { useListWindowing } from './use-list-windowing.js';
import { useListReorder } from './list-reorder.js';
import { ListItemView } from './list-item-view.js';

// Windowing gate (plan 2026-09-29-6): only infinite mode above this count
// virtualizes; pagination/page mode and small lists render fully mounted.
import { isDevRuntime } from './table-renderer/use-table-tree.js';

const DEFAULT_LIST_KEY_FIELD = 'id';
const EMPTY_SET: ReadonlySet<string> = new Set();

export type ListOwner = RendererComponentProps<ListSchema>;

function toListItems(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function toListItemKey(item: unknown, keyField: string, index: number): string {
  const explicit =
    item !== null && typeof item === 'object'
      ? getIn(item as Record<string, unknown>, keyField)
      : undefined;

  if (explicit !== undefined && explicit !== null && explicit !== '') {
    return String(explicit);
  }

  return `item:${index}`;
}

function resolveSelectionMode(value: unknown): ListSelectionMode {
  return value === 'single' || value === 'multiple' ? value : 'none';
}

function resolveOptionRowConfig(value: unknown): OptionRowConfig | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as OptionRowConfig)
    : undefined;
}

function optionRowBindingValue(binding: unknown): unknown {
  return binding === undefined || binding === null || binding === '' ? undefined : binding;
}

export interface ListItemOptionRowState {
  selected: boolean;
  disabled: boolean;
  selectedClass?: string;
}

function createListRepeatedTemplateId(ownerId: string): string {
  return `list-item:${ownerId}`;
}

function computeVisibleItems(items: unknown[], pagination: ResolvedListPagination): unknown[] {
  if (!pagination.enabled) {
    return items;
  }
  if (pagination.mode === 'infinite') {
    return items.slice(0, pagination.currentPage * pagination.pageSize);
  }
  const start = (pagination.currentPage - 1) * pagination.pageSize;
  return items.slice(start, start + pagination.pageSize);
}

interface UseListHandleArgs {
  componentRegistry: ComponentHandleRegistry | undefined;
  id: string | number | undefined;
  cid: number | undefined;
  gotoPage: (next: number) => number;
  pagination: ResolvedListPagination;
}

function useListHandle(args: UseListHandleArgs): void {
  const { componentRegistry, id, cid, gotoPage, pagination } = args;

  useEffect(() => {
    if (!componentRegistry || cid === undefined) {
      return;
    }
    const snapshot = {
      currentPage: pagination.currentPage,
      pageSize: pagination.pageSize,
      totalPages: pagination.totalPages,
      total: pagination.total,
    };
    return componentRegistry.register(
      {
        id: id == null ? undefined : String(id),
        type: 'list',
        capabilities: {
          hasMethod(method: string) {
            return method === 'gotoPage' || method === 'getPagination';
          },
          listMethods() {
            return ['gotoPage', 'getPagination'];
          },
          async invoke(method: string, payload?: unknown) {
            if (method === 'getPagination') {
              return { ok: true, data: snapshot };
            }
            if (method === 'gotoPage') {
              const requested = toPositiveNumber(
                (payload as { page?: unknown } | undefined)?.page,
                pagination.currentPage,
              );
              const applied = gotoPage(requested);
              return {
                ok: true,
                data: {
                  currentPage: applied,
                  pageSize: pagination.pageSize,
                  totalPages: pagination.totalPages,
                  total: pagination.total,
                },
              };
            }
            return { ok: false, error: new Error(`Unknown method: ${method}`) };
          },
        },
      },
      { cid },
    );
  }, [componentRegistry, id, cid, gotoPage, pagination]);
}

export function ListRenderer(props: ListOwner) {
  const schemaProps = props.props as ListSchema;
  // M3 (plan 2026-11-27-mmr-m3 Phase 2): dual-source items. `props.items` is
  // the standalone authored channel (unchanged — expression-backed authored
  // lists keep evaluating through compiled props). CRUD list/cards carriers
  // build a template WITHOUT items; their rows arrive reactively through the
  // `$crud.rows` scope binding (scope-selector re-read on crud re-renders —
  // no remount involved). Precedence is fixed: authored items win when the
  // template declares them.
  const crudRows = useScopeSelector(
    (scopeData: Record<string, unknown>) =>
      (scopeData['$crud'] as { rows?: unknown[] } | undefined)?.rows,
  );
  const items = toListItems(schemaProps.items !== undefined ? schemaProps.items : crudRows);
  const selectionMode = resolveSelectionMode(schemaProps.selectionMode);
  const keyField =
    typeof schemaProps.keyField === 'string' && schemaProps.keyField
      ? schemaProps.keyField
      : DEFAULT_LIST_KEY_FIELD;
  const optionRowConfig = resolveOptionRowConfig(schemaProps.optionRow);
  const optionRowActive = optionRowConfig !== undefined;
  const optionRowBinding = optionRowActive
    ? optionRowBindingValue(optionRowConfig.value)
    : undefined;
  const optionRowHasBinding = optionRowBinding !== undefined;
  const optionRowValueField =
    optionRowActive && typeof optionRowConfig.valueField === 'string' && optionRowConfig.valueField
      ? optionRowConfig.valueField
      : keyField;
  const optionRowSelectedClass =
    optionRowActive && typeof optionRowConfig.selectedClass === 'string'
      ? optionRowConfig.selectedClass
      : undefined;
  const listDisabled = props.meta.disabled === true;
  const emptyContent = resolveRendererSlotContent(props, 'empty', {
    fallback: t('flux.common.noData'),
  });
  const parentInstancePath = useRenderInstancePath();
  const repeatedTemplateId = createListRepeatedTemplateId(props.id);
  const [selectedKeys, setSelectedKeys] = useState<ReadonlySet<string>>(() => EMPTY_SET);
  const scope = useRenderScope();
  const componentRegistry = useCurrentComponentRegistry();
  const isMobile = useIsMobile();

  const pagination = useListPagination({
    config: schemaProps.pagination,
    ownership: resolveListPaginationOwnership(schemaProps.paginationOwnership),
    paginationStatePath: schemaProps.paginationStatePath,
    pageSizeStatePath: schemaProps.pageSizeStatePath,
    scope,
    itemCount: items.length,
  });

  const visibleItems = computeVisibleItems(items, pagination);
  const lastDispatchedPageRef = useRef<number>(pagination.currentPage);

  const { virtualRows, measureElement, listRootRef, windowBottomSpacerHeight, windowingActive } =
    useListWindowing(visibleItems, pagination);

  // G6 (arc-component-gap): drag reorder with preconditions from design.md §4 —
  // stable explicit keys, non-paged pagination, no windowing. A violation
  // disables reorder entirely (zero handle DOM) and warns once per mount in dev.
  const reorderRequested = schemaProps.reorderable === true;
  const pagePaginated = pagination.enabled && pagination.mode === 'page';
  const hasExplicitKeys = Boolean(
    keyField &&
    items.length > 0 &&
    items.every((item) => {
      const value =
        item !== null && typeof item === 'object'
          ? getIn(item as Record<string, unknown>, keyField)
          : undefined;
      return value !== undefined && value !== null && value !== '';
    }),
  );
  const reorderGateViolation =
    reorderRequested && (!hasExplicitKeys || pagePaginated || windowingActive);
  const reorderWarnedRef = useRef(false);
  useEffect(() => {
    if (!reorderGateViolation || reorderWarnedRef.current || !isDevRuntime()) {
      return;
    }
    reorderWarnedRef.current = true;
    console.warn(
      '[flux:list] reorderable requires stable explicit keys (keyField), non-paged pagination, and no windowing — reorder is disabled. ' +
        `Violated by: ${[
          !hasExplicitKeys ? 'missing-explicit-keys' : null,
          pagePaginated ? 'paged-pagination' : null,
          windowingActive ? 'windowing' : null,
        ]
          .filter(Boolean)
          .join(', ')}.`,
    );
  }, [hasExplicitKeys, pagePaginated, reorderGateViolation, windowingActive]);
  const reorderActive = reorderRequested && !reorderGateViolation;
  const reorderKeys = reorderActive
    ? visibleItems.map((item, index) => toListItemKey(item, keyField, index))
    : [];
  const reorder = useListReorder({
    enabled: reorderActive,
    items: reorderActive ? visibleItems : [],
    keys: reorderKeys,
    onReorder: (payload) => {
      void props.events.onReorder?.(payload, {
        scope: props.node.scope,
        event: payload,
        evaluationBindings: payload,
      });
    },
  });

  // opt-row-selection-clash: an explicit optionRow.value binding exclusively
  // drives the row state markers; warn once in dev when it coexists with the
  // internal selectionMode so the override is visible to authors.
  useEffect(() => {
    if (!optionRowActive || !optionRowHasBinding || selectionMode === 'none') {
      return;
    }
    if (!isDevRuntime()) {
      return;
    }
    console.warn(
      '[flux:list] optionRow.value overrides selectionMode for row state markers. ' +
        'Internal selection still updates and dispatches onSelectionChange, but visual ' +
        'selected markers follow the binding.',
    );
  }, [optionRowActive, optionRowHasBinding, selectionMode]);

  // G12: derive the effective selection by evicting keys that no longer exist in
  // the current data set, so stale keys never leak into onSelectionChange or the
  // rendered `selected` state. Computed at render time (mirrors CRUD
  // `autoClearSelectionOnRefresh` for the standalone list) instead of mirroring
  // data into state via an effect.
  let effectiveSelectedKeys: ReadonlySet<string> = selectedKeys;
  if (selectedKeys.size > 0) {
    const validKeys = new Set(items.map((item, index) => toListItemKey(item, keyField, index)));
    let changed = false;
    const next = new Set<string>();
    for (const key of selectedKeys) {
      if (validKeys.has(key)) {
        next.add(key);
      } else {
        changed = true;
      }
    }
    if (changed) {
      effectiveSelectedKeys = next;
    }
  }

  function dispatchPageChange(page: number) {
    const payload = {
      type: 'list:page-change',
      currentPage: page,
      pageSize: pagination.pageSize,
      totalPages: pagination.totalPages,
      total: pagination.total,
    };
    void props.events.onPageChange?.(payload, {
      scope: props.node.scope,
      event: payload,
      evaluationBindings: payload,
    });
  }

  const gotoPage = (next: number): number => {
    const applied = pagination.applyPage(next);
    if (applied !== undefined && applied !== lastDispatchedPageRef.current) {
      lastDispatchedPageRef.current = applied;
      dispatchPageChange(applied);
    }
    return applied ?? pagination.currentPage;
  };

  const infiniteActive = pagination.enabled && pagination.mode === 'infinite';
  const infiniteSentinelEnabled = infiniteActive && visibleItems.length > 0 && pagination.hasMore;
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const handleLoadMore = (): Promise<unknown> | void => {
    if (!infiniteActive || !pagination.hasMore) {
      return;
    }
    const nextPage = pagination.currentPage + 1;
    const applied = pagination.applyPage(nextPage);
    const effectivePage = applied ?? nextPage;
    const loadPayload = {
      type: 'list:load-more',
      currentPage: effectivePage,
      pageSize: pagination.pageSize,
      total: pagination.total,
    };
    // Return the load promise so the infinite-scroll hook can drive loading/error
    // state and guard against concurrent triggers (G5).
    const loadResult = props.events.onLoadMore?.(loadPayload, {
      scope: props.node.scope,
      event: loadPayload,
      evaluationBindings: loadPayload,
    });
    if (applied !== undefined && applied !== lastDispatchedPageRef.current) {
      lastDispatchedPageRef.current = applied;
      dispatchPageChange(applied);
    }
    return loadResult;
  };

  const infiniteState = useInfiniteScroll({
    enabled: infiniteSentinelEnabled,
    sentinelRef,
    onLoadMore: handleLoadMore,
  });

  // G3-视角5-03 (plan 485 Phase 2): a failed infinite load is user-visible
  // (status line) AND re-triggerable. The retry re-dispatches onLoadMore for
  // the CURRENT page — the page pointer was already advanced by the failed
  // attempt's applyPage, so retrying must not advance it again. Mirrors the
  // crud-infinite-scroll-area retry contract (clear error → load → settle).
  const retryLoadMore = (): Promise<unknown> | void => {
    const loadPayload = {
      type: 'list:load-more',
      currentPage: pagination.currentPage,
      pageSize: pagination.pageSize,
      total: pagination.total,
    };
    return props.events.onLoadMore?.(loadPayload, {
      scope: props.node.scope,
      event: loadPayload,
      evaluationBindings: loadPayload,
    });
  };

  useListHandle({
    componentRegistry,
    id: props.id,
    cid: props.meta.cid,
    gotoPage,
    pagination,
  });

  // Stable identity so the memoized ListItemView comparator (below) can skip
  // unchanged items. The latest-ref pattern keeps the callback identity stable
  // while the implementation closure always sees current selection state.
  const handleSelectImpl = (key: string) => {
    if (listDisabled || selectionMode === 'none') {
      return;
    }

    const prev = effectiveSelectedKeys;
    let next: Set<string>;

    if (selectionMode === 'single') {
      next = prev.has(key) ? new Set<string>() : new Set<string>([key]);
    } else {
      next = new Set<string>(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
    }

    setSelectedKeys(next);

    // CX-10 / bug-83 family convention: the second dispatch arg carries
    // { event, evaluationBindings, scope } so action args templates can read
    // payload keys (${selectionMode} / ${selectedKeys}) as bare bindings.
    const payload = {
      type: 'list:selection-change',
      selectedKeys: Array.from(next),
      selectionMode,
    };
    void props.events.onSelectionChange?.(payload, {
      event: payload,
      evaluationBindings: payload,
      scope: props.node.scope,
    });
  };
  const handleSelectImplRef = useRef(handleSelectImpl);
  useEffect(() => {
    handleSelectImplRef.current = handleSelectImpl;
  });
  const handleSelect = useCallback((key: string) => handleSelectImplRef.current(key), []);

  if (items.length === 0) {
    return (
      <div
        className={cn('nop-list', props.meta.className)}
        data-testid={props.meta.testid || undefined}
        data-cid={props.meta.cid || undefined}
        data-slot="list-root"
        data-empty="true"
        data-disabled={listDisabled ? 'true' : undefined}
        aria-disabled={listDisabled ? true : undefined}
        data-responsive={isMobile ? 'narrow' : undefined}
        role="list"
      >
        {hasRendererSlotContent(emptyContent) ? (
          <div data-slot="list-empty" className="px-3 py-3 text-sm text-muted-foreground">
            {emptyContent}
          </div>
        ) : null}
      </div>
    );
  }

  const infiniteListLoading =
    infiniteActive && pagination.hasMore && !infiniteState.error && infiniteState.loading;
  const infiniteStatus = infiniteActive
    ? pagination.hasMore
      ? infiniteState.error
        ? t('flux.list.loadFailed')
        : infiniteState.loading
          ? t('flux.list.loadingMore')
          : ''
      : t('flux.list.noMore')
    : '';

  return (
    <div
      ref={listRootRef}
      className={cn(
        // Inter-item dividers migrated to per-item `nop-hairline` (M0.1); the root keeps the
        // outer rounded border. Mobile adds `touch-pan-y` for fluid vertical touch scrolling.
        'nop-list overflow-hidden rounded-md border border-border',
        isMobile ? 'touch-pan-y' : null,
        props.meta.className,
      )}
      data-testid={props.meta.testid || undefined}
      data-cid={props.meta.cid || undefined}
      data-slot="list-root"
      data-disabled={listDisabled ? 'true' : undefined}
      aria-disabled={listDisabled ? true : undefined}
      data-responsive={isMobile ? 'narrow' : undefined}
      data-current-page={pagination.enabled ? pagination.currentPage : undefined}
      data-page-size={pagination.enabled ? pagination.pageSize : undefined}
      data-total-pages={pagination.enabled ? pagination.totalPages : undefined}
      data-pagination-mode={pagination.enabled ? pagination.mode : undefined}
      role="list"
    >
      {virtualRows ? (
        <>
          {virtualRows[0]!.start > 0 ? (
            <div
              data-slot="list-window-spacer-top"
              style={{ height: virtualRows[0]!.start }}
              aria-hidden="true"
            />
          ) : null}
          {virtualRows.map((virtualRow) => {
            const item = visibleItems[virtualRow.index]!;
            const index = virtualRow.index;
            const itemKey = toListItemKey(item, keyField, index);
            const instancePath: InstanceFrame[] = [
              ...(parentInstancePath ?? []),
              { repeatedTemplateId, instanceKey: itemKey },
            ];
            const markedSelected = optionRowActive
              ? optionRowHasBinding
                ? optionRowValueMatches(
                    getIn(item as Record<string, unknown>, optionRowValueField),
                    optionRowBinding,
                  )
                : effectiveSelectedKeys.has(itemKey)
              : effectiveSelectedKeys.has(itemKey);
            return (
              <ListItemView
                key={itemKey}
                data-index={virtualRow.index}
                ref={measureElement}
                owner={props}
                item={item}
                index={index}
                itemKey={itemKey}
                instancePath={instancePath}
                selectionMode={selectionMode}
                selected={markedSelected}
                ownerDisabled={listDisabled}
                onSelect={handleSelect}
                isLast={index === visibleItems.length - 1}
                isMobile={isMobile}
                optionRow={
                  optionRowActive
                    ? {
                        selected: markedSelected,
                        disabled: listDisabled,
                        selectedClass: optionRowSelectedClass,
                      }
                    : undefined
                }
              />
            );
          })}
          {windowBottomSpacerHeight > 0 ? (
            <div
              data-slot="list-window-spacer-bottom"
              style={{ height: windowBottomSpacerHeight }}
              aria-hidden="true"
            />
          ) : null}
        </>
      ) : (
        visibleItems.map((item, index) => {
          // Use the GLOBAL index (offset by the page window) for the fallback key
          // so keys stay unique across pages. Without this, every page reuses
          // `item:0..pageSize-1`, which lets React reconcile ListItemView across
          // unrelated records and leaks per-item scope/selection state between
          // pages (P0-4). Infinite/disabled modes already slice from index 0, so
          // their window index equals the global index (offset 0). The `index`
          // binding passed to the item region stays the within-window position.
          const keyGlobalIndex =
            pagination.enabled && pagination.mode === 'page'
              ? (pagination.currentPage - 1) * pagination.pageSize + index
              : index;
          const itemKey = toListItemKey(item, keyField, keyGlobalIndex);
          const instancePath: InstanceFrame[] = [
            ...(parentInstancePath ?? []),
            { repeatedTemplateId, instanceKey: itemKey },
          ];
          // D1 option-row marker driver: explicit binding > internal selection.
          // Without the contract this reduces to the legacy internal-selection value.
          const markedSelected = optionRowActive
            ? optionRowHasBinding
              ? optionRowValueMatches(
                  getIn(item as Record<string, unknown>, optionRowValueField),
                  optionRowBinding,
                )
              : effectiveSelectedKeys.has(itemKey)
            : effectiveSelectedKeys.has(itemKey);
          return (
            <ListItemView
              key={itemKey}
              owner={props}
              item={item}
              index={index}
              itemKey={itemKey}
              instancePath={instancePath}
              selectionMode={selectionMode}
              selected={markedSelected}
              ownerDisabled={listDisabled}
              onSelect={handleSelect}
              isLast={index === visibleItems.length - 1}
              isMobile={isMobile}
              reorder={
                reorderActive
                  ? {
                      handleProps: reorder.handleProps(itemKey, index),
                      dragging: reorder.isDragging(itemKey),
                      over: reorder.isOver(itemKey),
                    }
                  : undefined
              }
              optionRow={
                optionRowActive
                  ? {
                      selected: markedSelected,
                      disabled: listDisabled,
                      selectedClass: optionRowSelectedClass,
                    }
                  : undefined
              }
            />
          );
        })
      )}
      {infiniteActive ? (
        <div
          className="nop-list-infinite flex flex-col items-start gap-2 px-3 py-2 text-sm text-muted-foreground"
          data-slot="list-infinite"
        >
          <div data-slot="list-infinite-status" className="inline-flex items-center gap-2">
            {infiniteListLoading ? (
              <>
                <Spinner className="size-4" aria-hidden="true" />
                <span>{t('flux.list.loadingMore')}</span>
              </>
            ) : (
              infiniteStatus
            )}
          </div>
          {infiniteState.error ? (
            <Button
              variant="outline"
              size="sm"
              data-slot="list-infinite-retry"
              onClick={() => {
                infiniteState.setError(undefined);
                consumeLoadResult(retryLoadMore(), infiniteState);
              }}
            >
              {t('flux.common.retry')}
            </Button>
          ) : null}
          {infiniteSentinelEnabled ? (
            <div
              ref={sentinelRef}
              data-slot="list-infinite-sentinel"
              style={{ height: 1 }}
              aria-hidden
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

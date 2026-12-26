import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toRecord } from '@nop-chaos/flux-core';
import type { BaseSchema, RendererComponentProps } from '@nop-chaos/flux-core';
import {
  hasRendererSlotContent,
  useCurrentComponentRegistry,
  useRenderScope,
  useRendererEnv,
  useSchemaProps,
} from '@nop-chaos/flux-react';
import { t } from '@nop-chaos/flux-i18n';
import { cn, useIsMobile } from '@nop-chaos/ui';
import type { CrudSchema, CrudStatusSummary } from './crud-schema.js';
import { projectBinding } from './projected-scope.js';
import type { LocalsHost } from './item-scope.js';
import type { TableSchema } from './schemas.js';
import { normalizeCrudSchema } from './crud-schema.js';
import { TableRenderer } from './table-renderer.js';
import {
  applyQueryToRows,
  DEFAULT_PAGE_SIZE,
  EMPTY_ROWS,
  normalizeCrudSourceValue,
  useCrudHandle,
  useCrudRuntimeState,
  useCrudStatusPublisher,
} from './crud-renderer-state.js';
import { useCrudDataProjection, useCrudLoadRevision } from './crud-renderer-projections.js';
import { useCrudLoadAction, type CrudLoadState } from './crud-renderer-load.js';
import { resolveCrudToolbarBlockState } from './crud-renderer-toolbar-blocks.js';
import {
  buildCrudCarrierComponentTargets,
  buildCrudCarrierSchema,
  buildCrudTableSchema,
} from './crud-renderer-schema-builders.js';
import { createCrudQueryFormId } from './crud-query-form-id.js';
import {
  createCrudOwnerPaths,
  useCrudQueryBridge,
  useCrudVisibleColumnNames,
} from './crud-renderer-ownership.js';
import { useCrudPolling } from './use-crud-polling.js';
import { resolvePaginationMode, isAtLastPage } from './crud-query-region.js';
import { useInfiniteScroll } from './use-infinite-scroll.js';
import {
  asReactNode,
  delegateTableRendererProps,
  resolveCrudSlotContent,
} from './crud-renderer-delegate.js';
import { useCrudFilterToggle } from './use-crud-filter-toggle.js';
import { CrudQueryCard } from './crud-query-card.js';
import { useCrudQueryFormScope } from './use-crud-query-form-scope.js';
import { useCrudUrlSync } from './use-crud-url-sync.js';
import { CrudListPagination } from './crud-list-pagination.js';
import { CrudInfiniteScrollArea } from './crud-infinite-scroll-area.js';
import { CrudFooterToolbar, CrudHeaderToolbar } from './crud-renderer-toolbar-sections.js';

type CrudRefreshContext = Parameters<
  NonNullable<RendererComponentProps<CrudSchema>['events']['onRefresh']>
>[1];

export function CrudRenderer(props: RendererComponentProps<CrudSchema>) {
  const defaultEmptyLabel = t('flux.common.noData');
  const onRefresh = props.events.onRefresh;
  const nodeScope = props.node.scope;
  const schemaProps = useSchemaProps(props);
  // Memoize the normalized schema on the resolved props so its nested fields
  // (defaultParams / queryForm) stay referentially stable across renders, which
  // in turn lets `defaultQuery` memoize cleanly (H18).
  const normalizedSchema = useMemo(
    () => normalizeCrudSchema(schemaProps as CrudSchema),
    [schemaProps],
  );
  const scope = useRenderScope();
  const componentRegistry = useCurrentComponentRegistry();
  const env = useRendererEnv();
  const isMobile = useIsMobile();
  const refreshCountRef = useRef(0);
  // Source mode (no loadAction): the fetch is dispatched through the onRefresh
  // event; track its in-flight window so `$crud.refreshing` / statusPath can
  // express the refresh state (2-2). loadAction mode derives it from
  // `loadResult.loading && hasRows` (mirrors data-source isRefreshing precedent).
  const [sourceRefreshInFlight, setSourceRefreshInFlight] = useState(false);

  const ownerPaths = createCrudOwnerPaths({
    id: props.id,
    cid: props.meta.cid,
    schema: normalizedSchema,
  });
  // H18: stabilize defaultQuery identity on the (now-memoized) normalizedSchema so
  // downstream memoization (useCrudRuntimeState init effect, useCrudQueryBridge,
  // CrudQueryRegion) does not bust every render.
  const defaultQuery = useMemo(
    () => ({
      ...toRecord(normalizedSchema.defaultParams),
      ...toRecord(normalizedSchema.queryForm?.defaultParams),
      ...toRecord(normalizedSchema.queryForm?.data),
    }),
    [normalizedSchema],
  );

  // WI1 followups (WI5 Deferred reopen): the crud owner state subtree lives
  // in a writable LocalCell (design §2.3 rule 2). Path names stay
  // byte-identical; whole-root and per-path writes route through the locals
  // channel instead of the business snapshot. The channel is keyed by head
  // segment, so the cell root is `$_crud` and the instance id is the subtree
  // key — instance isolation stays carried by `$_crud.<id>` per instance
  // scope; sibling instances under one scope merge disjoint id keys
  // (re-registration never resets live keys).
  (scope as LocalsHost).__registerLocalsCell__?.('$_crud', {
    [String(props.id ?? props.meta.cid ?? 'crud')]: {
      query: defaultQuery,
      pagination: { currentPage: 1, pageSize: DEFAULT_PAGE_SIZE },
      sort: {},
      filters: {},
      selection: [],
    },
  });

  const { queryState, paginationState, sortState, filterState, selectedRowKeys } =
    useCrudRuntimeState({
      scope,
      queryStatePath: ownerPaths.queryStatePath,
      paginationStatePath: ownerPaths.paginationStatePath,
      sortStatePath: ownerPaths.sortStatePath,
      filterStatePath: ownerPaths.filterStatePath,
      selectionStatePath: ownerPaths.selectionStatePath,
      defaultQuery,
      fallbackPageSize: DEFAULT_PAGE_SIZE,
    });

  const filterToggle = useCrudFilterToggle(normalizedSchema, queryState);
  const filterToggleConfig =
    typeof normalizedSchema.filterTogglable === 'object' &&
    normalizedSchema.filterTogglable !== null
      ? normalizedSchema.filterTogglable
      : undefined;

  useEffect(() => {
    if (!scope) {
      return;
    }

    scope.update(ownerPaths.ownerStatePath, {
      query: queryState,
      pagination: paginationState,
      sort: sortState,
      filters: filterState,
      selection: selectedRowKeys,
    });
  }, [
    filterState,
    ownerPaths.ownerStatePath,
    paginationState,
    queryState,
    scope,
    selectedRowKeys,
    sortState,
  ]);

  const loadReaction = props.reactions.loadAction;
  const useLoadAction = Boolean(loadReaction);
  const loadAllData = normalizedSchema.loadAllData === true;
  const dataStatePath = normalizedSchema.dataStatePath;
  const paginationMode = resolvePaginationMode(normalizedSchema.pagination, undefined);
  const loadDataOnce = normalizedSchema.clientMode?.loadDataOnce === true;

  const urlSyncInstanceKey = normalizedSchema.id ?? normalizedSchema.name ?? 'crud';
  useCrudUrlSync({
    schemaSyncLocation: normalizedSchema.syncLocation === true,
    instanceId: String(urlSyncInstanceKey),
    queryStatePath: ownerPaths.queryStatePath,
    componentId: props.id,
    componentPath: props.path,
    query: queryState,
    defaultQuery,
  });

  const queryStatePath = ownerPaths.queryStatePath;
  const queryDraftStatePath = `${queryStatePath}.$draft`;
  const paginationStatePath = ownerPaths.paginationStatePath;
  const sortStatePath = ownerPaths.sortStatePath;
  const filterStatePath = ownerPaths.filterStatePath;
  const selectionStatePath = ownerPaths.selectionStatePath;

  const loadResult = useCrudLoadAction({
    enabled: useLoadAction,
    loadReaction,
    loadAllData,
    accumulateRows: paginationMode === 'infinite' && !loadDataOnce && !loadAllData,
    onError: props.events.onError,
    helpers: props.helpers,
    env,
    scope,
    nodeScope,
    pagination: paginationState,
    query: queryState,
    sort: sortState,
    filters: filterState,
    selection: selectedRowKeys,
    paginationStatePath,
    queryStatePath,
    sortStatePath,
    filterStatePath,
    selectionStatePath,
    ownerStatePath: ownerPaths.ownerStatePath,
    statusPath: normalizedSchema.statusPath,
    dataStatePath: normalizedSchema.dataStatePath,
    totalField: normalizedSchema.totalField,
    pageField: normalizedSchema.pageField,
    pageSizeField: normalizedSchema.pageSizeField,
  });

  const clientSideQueryFiltering =
    !useLoadAction || loadAllData || normalizedSchema.clientMode?.loadDataOnce === true;
  const resolvedSource = useLoadAction
    ? { rows: loadResult.rows, total: loadResult.total }
    : normalizeCrudSourceValue(schemaProps.source);
  const source = resolvedSource.rows.length > 0 ? resolvedSource.rows : EMPTY_ROWS;
  const effectiveQuery = queryState;
  const filteredRows = clientSideQueryFiltering ? applyQueryToRows(source, effectiveQuery) : source;

  useCrudDataProjection({ dataStatePath, scope, source });
  useCrudLoadRevision({ enabled: useLoadAction, scope, loadResult });
  const shouldFetchOnQueryChange =
    useLoadAction || normalizedSchema.clientMode?.loadDataOnce !== true
      ? true
      : normalizedSchema.clientMode.fetchOnFilter === true;
  const defaultColumnNames = (normalizedSchema.columns ?? [])
    .filter((column) => column.hidden !== true)
    .map((column, index) => column.name ?? `column-${index}`);
  const visibleColumnNames = useCrudVisibleColumnNames({
    schema: normalizedSchema,
    defaultColumnNames,
    toggledColumnsStatePath: ownerPaths.toggledColumnsStatePath,
    orderedColumnsStatePath: ownerPaths.orderedColumnsStatePath,
  });

  const summary: CrudStatusSummary = {
    loading: useLoadAction ? loadResult.loading : false,
    refreshing: useLoadAction
      ? loadResult.loading && filteredRows.length > 0
      : sourceRefreshInFlight,
    itemCount: filteredRows.length,
    total: resolvedSource.total,
    hasSelection: selectedRowKeys.length > 0,
    selectionCount: selectedRowKeys.length,
    selectedRowKeys,
    query: effectiveQuery,
    pagination: paginationState,
    sort: sortState,
    filters: filterState,
    visibleColumnNames,
    // M3 (plan 2026-11-27-mmr-m3 Phase 2): the reactive rows channel for the
    // list/cards carrier — the carrier template no longer bakes items, the
    // list renderer reads `$crud.rows` through the scope selector.
    rows: filteredRows,
  };
  const selectionField = normalizedSchema.selectionField ?? 'ids';
  // WI5 (design §2.4): `$crud` publishes through the unified locals channel as
  // a readonly computed view on the crud node scope (write rejection per §6
  // risk 4). The 22-04 identity-stable queryForm binding below keeps the WI3
  // binding flavor (D-2 host adapter).
  (scope as LocalsHost).__registerLocals__?.({
    // Declaration-driven names (§2.3 rule 3): `$crud` is the crud-definition
    // core's `injectedLocals` declared name; the runtime channel publishes it.
    $crud: () => summary,
    // AMIS 兼容：批量操作 URL 模板 ${ids}（或 selectionField 自定义名）解析到选中行键
    [selectionField]: () => selectedRowKeys,
  });
  // Per-render published scope: identity churn keeps the slot/region render
  // cache honest (downstream consumers memoize on scope identity), while the
  // `$crud` data itself lives in the base-scope locals channel above.
  const crudScope = projectBinding(scope, {
    key: '$crud',
    getSummary: () => summary,
    getExtraBindings: () => ({
      // AMIS 兼容：批量操作 URL 模板 ${ids}（或 selectionField 自定义名）解析到选中行键
      [selectionField]: selectedRowKeys,
    }),
  });
  // 22-04: identity-stable $crud binding for the embedded query form (keeps the draft alive across crud re-renders).
  const queryFormScope = useCrudQueryFormScope(scope, selectionField, summary, selectedRowKeys);

  const handleRefresh = (ctx?: CrudRefreshContext): Promise<unknown> | void => {
    if (normalizedSchema.autoClearSelectionOnRefresh) {
      scope?.update(selectionStatePath, []);
    }

    if (useLoadAction) {
      loadResult.reload();
    }

    refreshCountRef.current += 1;

    const refreshSummary = {
      type: 'refresh',
      refreshCount: refreshCountRef.current,
      query: queryState,
      selectionCleared: normalizedSchema.autoClearSelectionOnRefresh === true,
      selectedRowKeys,
    };

    const dispatchResult = onRefresh?.(refreshSummary, {
      scope: scope ?? ctx?.scope ?? nodeScope,
      event: refreshSummary,
      actionScope: ctx?.actionScope,
      componentRegistry: ctx?.componentRegistry,
      form: ctx?.form,
      page: ctx?.page,
      nodeInstance: ctx?.nodeInstance,
      instancePath: ctx?.instancePath,
      interactionId: ctx?.interactionId,
      signal: ctx?.signal,
      evaluationBindings: {
        ...(ctx?.evaluationBindings ?? {}),
        ...refreshSummary,
        $crud: summary,
      },
    });

    if (!useLoadAction) {
      // Source mode: the fetch is dispatched through the onRefresh event; keep
      // the summary's `refreshing` true until the dispatch settles so the
      // refresh-in-flight state is observable (2-2).
      setSourceRefreshInFlight(true);
      if (dispatchResult && typeof (dispatchResult as Promise<unknown>).then === 'function') {
        void Promise.resolve(dispatchResult).then(
          () => setSourceRefreshInFlight(false),
          () => setSourceRefreshInFlight(false),
        );
      } else {
        setSourceRefreshInFlight(false);
      }
    }

    return dispatchResult;
  };

  const queryFormId = createCrudQueryFormId(props.id, props.path);
  const { handleQuerySubmit, handleQueryReset } = useCrudQueryBridge({
    componentRegistry,
    queryFormId,
    scope,
    queryStatePath,
    queryDraftStatePath,
    paginationStatePath,
    queryState,
    paginationState,
    defaultQuery,
    shouldFetchOnQueryChange,
    onQuerySubmit: props.events.onQuerySubmit,
    onQueryReset: props.events.onQueryReset,
  });

  useCrudStatusPublisher(scope, normalizedSchema.statusPath, summary);

  const pollingState = useCrudPolling({
    polling: normalizedSchema.polling,
    componentRegistry,
    scope,
  });

  const atLastPage = isAtLastPage(
    resolvedSource.total,
    paginationState.currentPage,
    paginationState.pageSize,
  );
  const infiniteActive = paginationMode === 'infinite' && !loadDataOnce;
  const infiniteSentinelEnabled = infiniteActive && filteredRows.length > 0;
  const infiniteSentinelRef = useRef<HTMLDivElement | null>(null);

  const handleLoadMore = (): Promise<unknown> | void => {
    if (loadDataOnce || atLastPage) {
      return;
    }
    if (normalizedSchema.autoClearSelectionOnRefresh) {
      scope?.update(selectionStatePath, []);
    }
    // When the renderer owns fetching (no loadAction), drive the refresh and
    // return its promise so the infinite-scroll hook can track loading/error
    // and guard concurrent triggers (G5). With a loadAction, the owner hook
    // drives fetching (the page bump below re-dispatches it); arm a
    // settle-driven promise so the infinite hook still gets thenable feedback
    // and its G5 concurrent guard stays effective.
    if (!useLoadAction) {
      scope?.update(paginationStatePath, {
        currentPage: paginationState.currentPage + 1,
        pageSize: paginationState.pageSize,
      });
      return handleRefresh();
    }
    const loadMorePromise = loadResult.loadMore();
    scope?.update(paginationStatePath, {
      currentPage: paginationState.currentPage + 1,
      pageSize: paginationState.pageSize,
    });
    return loadMorePromise;
  };

  // Retry the CURRENT (failed) page instead of bumping to the next one: the
  // failed load-more already advanced `currentPage`, so re-dispatching with the
  // live pagination state re-requests the failed page (2-9). loadAction mode
  // re-runs the imperative load effect with the current page; source mode
  // re-fires onRefresh with the current page — the source slice is not skipped.
  const handleRetry = (): Promise<unknown> | void => {
    if (loadDataOnce || atLastPage) {
      return;
    }
    if (!useLoadAction) {
      return handleRefresh();
    }
    const retryPromise = loadResult.loadMore();
    loadResult.reload();
    return retryPromise;
  };

  // autoJumpToTopOnPagerChange (amis: autoJumpToTopOnPagerChange): scroll the
  // table container to the top when the page changes (skipping the initial
  // mount so first paint is not disturbed).
  const tableContainerRef = useRef<HTMLDivElement | null>(null);
  const previousPageRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (normalizedSchema.autoJumpToTopOnPagerChange !== true) {
      previousPageRef.current = paginationState.currentPage;
      return;
    }
    const previousPage = previousPageRef.current;
    previousPageRef.current = paginationState.currentPage;
    if (previousPage === undefined || previousPage === paginationState.currentPage) {
      return;
    }
    tableContainerRef.current?.scrollIntoView?.({ block: 'start' });
  }, [normalizedSchema.autoJumpToTopOnPagerChange, paginationState.currentPage]);

  const infiniteState = useInfiniteScroll({
    enabled: infiniteSentinelEnabled,
    sentinelRef: infiniteSentinelRef,
    onLoadMore: handleLoadMore,
  });

  const toolbarContent = resolveCrudSlotContent('toolbar', props, crudScope);
  const listActionsContent = resolveCrudSlotContent('listActions', props, crudScope);
  const footerToolbarContent = resolveCrudSlotContent('footerToolbar', props, crudScope);
  const tableEmptyContent = useMemo(
    () => normalizedSchema.empty ?? defaultEmptyLabel,
    [normalizedSchema, defaultEmptyLabel],
  );

  const hasToolbar = hasRendererSlotContent(asReactNode(toolbarContent));
  const hasListActions = hasRendererSlotContent(asReactNode(listActionsContent));
  const hasFooterToolbar = hasRendererSlotContent(asReactNode(footerToolbarContent));

  const { headerBlocks, footerBlocks, hasExternalPaginationControl, pollingToggleProps } =
    resolveCrudToolbarBlockState({
      normalizedSchema,
      props,
      paginationMode,
      isMobile,
      hasListActions,
      pollingState,
    });

  const tableSchema = buildCrudTableSchema({
    id: props.id,
    source: filteredRows,
    schema: normalizedSchema,
    selectionStatePath,
    paginationStatePath,
    sortStatePath,
    filterStatePath,
    paginationMode,
    paginationState,
    useLoadAction,
    loadAllData,
    total: resolvedSource.total,
    loading: useLoadAction ? loadResult.loading : sourceRefreshInFlight,
    selectedRowKeys,
    empty: tableEmptyContent,
    hideBar: hasExternalPaginationControl,
  });
  const tableResolvedProps: RendererComponentProps<TableSchema>['props'] = {
    ...tableSchema,
    disabled: props.props.disabled,
    className: props.props.className,
    frameClassName: props.props.frameClassName,
    testid: props.props.testid,
    cid: props.props.cid,
  };
  const tableRendererProps = delegateTableRendererProps(props, tableResolvedProps, crudScope);
  const hasQueryForm = Boolean(props.regions.queryFormRegion?.templateNode);
  // The queryForm region carries its own submit/reset buttons (explicit
  // `queryForm.actions` or the auto-generated 搜索/重置 from
  // createCrudQueryFormRegion). Suppress the synthesized CrudQueryActions row
  // in that case — otherwise the query card renders two identical button sets.
  const queryFormTemplateNode = props.regions.queryFormRegion?.templateNode;
  type QueryFormRegionSchemaShape = { schema?: { actions?: unknown } } | undefined;
  const queryFormRegionSchema = Array.isArray(queryFormTemplateNode)
    ? (queryFormTemplateNode[0] as QueryFormRegionSchemaShape)?.schema
    : (queryFormTemplateNode as QueryFormRegionSchemaShape)?.schema;
  const queryFormOwnsActions =
    Array.isArray(queryFormRegionSchema?.actions) && queryFormRegionSchema.actions.length > 0;

  const handleClearSelection = () => {
    scope?.update(selectionStatePath, []);
  };

  const handleToggleSelection = (key: unknown) => {
    if (!scope || key === undefined || key === null) {
      return;
    }
    const keyStr = String(key);
    const next = selectedRowKeys.includes(keyStr)
      ? selectedRowKeys.filter((existing) => existing !== keyStr)
      : [...selectedRowKeys, keyStr];
    scope.update(selectionStatePath, next);
  };

  const handleSetSelection = (keys: unknown[]) => {
    if (!scope) {
      return;
    }
    scope.update(selectionStatePath, keys.map((key) => String(key)));
  };

  const handleQuerySubmitForHandle = useCallback(
    async (payload?: { values?: Record<string, unknown> }) => {
      try {
        await handleQuerySubmit(payload?.values);
      } catch (error) {
        env.notify?.(
          'warning',
          error instanceof Error
            ? t('flux.common.queryFailedDetail', { message: error.message })
            : t('flux.common.queryFailed'),
        );
      }
    },
    [handleQuerySubmit, env],
  );

  useCrudHandle(
    props,
    selectedRowKeys,
    handleClearSelection,
    handleRefresh,
    handleToggleSelection,
    handleLoadMore,
    handleQuerySubmitForHandle,
    handleQueryReset,
    handleSetSelection,
  );

  const handleToolbarPageChange = (page: number) => {
    const newPagination = { currentPage: page, pageSize: paginationState.pageSize };
    scope?.update(paginationStatePath, newPagination);
    if (!useLoadAction) {
      handleRefresh();
    }
  };

  const handleToolbarPageSizeChange = (pageSize: number) => {
    scope?.update(paginationStatePath, { currentPage: 1, pageSize });
    if (!useLoadAction) {
      handleRefresh();
    }
  };

  const listMode = normalizedSchema.listMode ?? 'table';
  const nonTableMode = listMode === 'cards' || listMode === 'list';
  const listTotalPages = Math.max(1, Math.ceil(filteredRows.length / paginationState.pageSize));
  const listAtLastPage = paginationState.currentPage >= listTotalPages;

  // M3 (plan 2026-11-27-mmr-m3 Phase 2): the carrier is a memoized TEMPLATE
  // (keyed on listMode/pageSize/itemKey/empty/region-handle identity + the
  // pagination state path) — rows flow through `$crud.rows` and the carrier
  // list updates reactively via the scope selector. The former data-version
  // remount key (the "cards empty until next page" workaround) is gone: data
  // changes re-render the persistent carrier instead of remounting it, and
  // page slicing happens in the carrier renderer's own pagination (the cards
  // template now carries the same scope-owned pagination config as list).
  const itemRegion = props.regions.item as { templateNode: unknown } | undefined;
  const cardRegion = props.regions.card as { templateNode: unknown } | undefined;
  const carrierSchema: BaseSchema | null = useMemo(
    () =>
      nonTableMode
        ? buildCrudCarrierSchema({
            listMode: listMode as 'cards' | 'list',
            pageSize: paginationState.pageSize,
            itemKey: normalizedSchema.itemKey,
            empty: tableEmptyContent,
            itemRegion,
            cardRegion,
            paginationStatePath,
          })
        : null,
    [
      nonTableMode,
      listMode,
      paginationState.pageSize,
      normalizedSchema.itemKey,
      tableEmptyContent,
      itemRegion,
      cardRegion,
      paginationStatePath,
    ],
  );

  const carrierRenderOptions = { scope: crudScope, pathSuffix: listMode, compileOptions: { componentTargets: buildCrudCarrierComponentTargets(props.id) } };
  const carrierNode =
    carrierSchema && nonTableMode
      ? props.helpers.render(carrierSchema, carrierRenderOptions)
      : null;

  // C2 (plan 593): project the CRUD load lifecycle onto the root as
  // `data-load-state`. loadAction mode uses the load-state machine (first-frame
  // honest); source mode projects the known refresh in-flight window and stays
  // `idle` when loading is unknowable (honest absence, never guessed).
  const loadState: CrudLoadState = useLoadAction
    ? loadResult.loadState
    : sourceRefreshInFlight
      ? 'loading'
      : 'idle';

  return (
    <div
      className={cn('nop-crud flex flex-col gap-4', props.meta.className)}
      data-testid={props.meta.testid || undefined}
      data-cid={props.meta.cid || undefined}
      data-responsive={isMobile ? 'narrow' : undefined}
      data-load-state={loadState}
    >
      {hasQueryForm ? (
        <CrudQueryCard
          filterToggle={filterToggle}
          filterToggleConfig={filterToggleConfig}
          queryFormNode={asReactNode(
            props.regions.queryFormRegion?.render({
              pathSuffix: 'queryForm',
              scope: queryFormScope,
            }),
          )}
          queryFormOwnsActions={queryFormOwnsActions}
          onSearch={() => {
            if (loadResult) {
              void handleQuerySubmitForHandle();
            }
          }}
          onReset={() => {
            void handleQueryReset();
          }}
        />
      ) : null}

      <CrudHeaderToolbar
        hasToolbar={hasToolbar}
        toolbarNode={asReactNode(toolbarContent)}
        hasListActions={hasListActions}
        listActionsNode={asReactNode(listActionsContent)}
        headerBlocks={headerBlocks}
        summary={summary}
        pagination={paginationState}
        onPageChange={handleToolbarPageChange}
        onPageSizeChange={handleToolbarPageSizeChange}
        pollingToggle={pollingToggleProps}
      />

      {nonTableMode ? (
        <div className="nop-crud-list-body" data-slot="crud-list-body" data-list-mode={listMode}>
          <div data-slot="crud-list-carrier">{asReactNode(carrierNode)}</div>
          {paginationMode === 'pages' ? (
            <CrudListPagination
              paginationState={paginationState}
              listTotalPages={listTotalPages}
              listAtLastPage={listAtLastPage}
              onPageChange={handleToolbarPageChange}
            />
          ) : null}
        </div>
      ) : (
        <div className="nop-crud-table" data-slot="crud-table" ref={tableContainerRef}>
          <TableRenderer {...tableRendererProps} />
        </div>
      )}

      {paginationMode === 'infinite' ? (
        <CrudInfiniteScrollArea
          loadDataOnce={loadDataOnce}
          filteredRowCount={filteredRows.length}
          atLastPage={atLastPage}
          infiniteState={infiniteState}
          infiniteSentinelRef={infiniteSentinelEnabled ? infiniteSentinelRef : null}
          onRetry={handleRetry}
        />
      ) : null}

      <CrudFooterToolbar
        hasFooterToolbar={hasFooterToolbar}
        footerToolbarNode={asReactNode(footerToolbarContent)}
        footerBlocks={footerBlocks}
        summary={summary}
        listActionsNode={asReactNode(listActionsContent)}
        hasListActions={hasListActions}
        pagination={paginationState}
        onPageChange={handleToolbarPageChange}
        onPageSizeChange={handleToolbarPageSizeChange}
        pollingToggle={pollingToggleProps}
      />
    </div>
  );
}

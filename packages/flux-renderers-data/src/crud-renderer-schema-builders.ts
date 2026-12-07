import type { BaseSchema, TemplateNode } from '@nop-chaos/flux-core';
import type { CrudSchema, CrudSelectionConfig, CrudSelectionInput } from './crud-schema.js';
import type { TableSchema } from './schemas.js';
import { DEFAULT_PAGE_SIZE_OPTIONS } from './crud-renderer-state.js';
import { crudComponentCapabilityContracts } from './crud-definition/contracts.js';

/**
 * Normalize the `selection` shorthand forms into a config object.
 * - `true` / `'multiple'` / `{}` → `{ type: 'checkbox' }`
 * - `'single'` → `{ type: 'radio' }`
 * - object → passthrough (type defaults to checkbox)
 */
export function normalizeCrudSelection(
  selection: CrudSelectionInput | undefined,
): CrudSelectionConfig | undefined {
  if (selection == null || selection === false) {
    return undefined;
  }
  if (selection === true || selection === 'multiple') {
    return { type: 'checkbox' };
  }
  if (selection === 'single') {
    return { type: 'radio' };
  }
  return { ...selection, type: selection.type ?? 'checkbox' };
}

export function buildCrudTableSchema(input: {
  id: string;
  source: unknown[];
  schema: CrudSchema;
  selectionStatePath: string;
  paginationStatePath: string;
  sortStatePath: string;
  filterStatePath: string;
  paginationMode: 'pages' | 'infinite';
  paginationState: { currentPage: number; pageSize: number };
  useLoadAction: boolean;
  loadAllData: boolean;
  total: number | undefined;
  loading: boolean;
  selectedRowKeys: string[];
  empty: unknown;
  hideBar: boolean;
}): TableSchema {
  const {
    id,
    source,
    schema,
    selectionStatePath,
    paginationStatePath,
    sortStatePath,
    filterStatePath,
    paginationMode,
    paginationState,
    useLoadAction,
    loadAllData,
    total,
    loading,
    selectedRowKeys,
    empty,
    hideBar,
  } = input;

  const base: Record<string, unknown> = {
    type: 'table',
    id: `${id}-table`,
    source,
    columns: schema.columns ?? [],
    itemKey: schema.itemKey,
    selectionOwnership: 'scope',
    selectionStatePath,
    paginationOwnership: 'scope',
    paginationStatePath,
    sortOwnership: 'scope',
    sortStatePath,
    filterOwnership: 'scope',
    filterStatePath,
    pagination: {
      enabled: paginationMode === 'pages',
      serverPaged: useLoadAction && !loadAllData,
      total: useLoadAction && !loadAllData ? total : undefined,
      currentPage: paginationState.currentPage,
      pageSize:
        paginationMode === 'infinite'
          ? Math.max(
              paginationState.pageSize,
              paginationState.currentPage * paginationState.pageSize,
            )
          : paginationState.pageSize,
      pageSizeOptions: DEFAULT_PAGE_SIZE_OPTIONS,
      showSizeChanger: paginationMode === 'pages',
      mode: paginationMode,
      hideBar: hideBar || undefined,
    },
    // C3 (plan 593): the caller resolves the knowable loading signal
    // (loadAction machine's loading, or source-refresh in-flight; unknowable
    // is false). Project it whenever true — the DOM contract attributes
    // (data-loading / aria-busy / empty-row data-loading-placeholder) light
    // for every mode. The full-table TableLoadingOverlay stays pages-only
    // (infinite expresses loading via the infinite-status area) — the overlay
    // gate lives in TableRenderer, not here.
    loading: loading || undefined,
    empty,
    quickSaveAction: schema.quickSaveAction,
    quickSaveItemAction: schema.quickSaveItemAction,
  };

  const selection = normalizeCrudSelection(schema.selection);
  if (selection) {
    base.rowSelection = {
      type: selection.type ?? 'checkbox',
      selectedRowKeys,
      keepOnPageChange: selection.keepOnPageChange,
      maxSelectionLength: selection.maxSelectionLength,
      checkableWhen: selection.checkableWhen,
      toggleOnRowClick: selection.toggleOnRowClick,
      selectAllMode: selection.selectAllMode,
    };
  }

  if (schema.onRefresh) {
    base.onRefresh = schema.onRefresh;
  }

  if (schema.onRowClick) {
    base.onRowClick = schema.onRowClick;
  }

  if (schema.columnSettings) {
    base.columnSettings = schema.columnSettings;
  }

  if (schema.responsive) {
    base.responsive = schema.responsive;
  }

  return base as TableSchema;
}

/**
 * Compile-time component-target context for the derived carrier compile
 * (P1-MA3.1b-R07). The carrier is assembled from root-validated region
 * templates (extractRegionSchema), so its re-compile cannot see ancestor
 * component ids and would emit false `unvalidated-component-target` errors
 * for carrier template actions like `component:toggleSelection`. Re-declaring
 * the crud node's own capability contracts keeps those actions validating
 * against the same owner contracts the page-level pass used.
 */
export function buildCrudCarrierComponentTargets(
  componentId: string | undefined,
): ReadonlyMap<string, import('@nop-chaos/flux-core').ComponentTargetContract> {
  if (!componentId) {
    return new Map();
  }
  return new Map([
    [
      componentId,
      {
        rendererType: 'crud',
        componentCapabilityContracts: crudComponentCapabilityContracts,
      },
    ],
  ]);
}

function extractRegionSchema(
  region: { templateNode: unknown } | undefined,
): BaseSchema | BaseSchema[] | undefined {
  if (!region?.templateNode) return undefined;
  const nodes = Array.isArray(region.templateNode) ? region.templateNode : [region.templateNode];
  const schemas = nodes.map((n) => (n as TemplateNode).schema);
  if (schemas.length === 0) return undefined;
  if (schemas.length === 1) return schemas[0] as BaseSchema;
  return schemas;
}

/**
 * Build the nested carrier schema (list/cards) — a pure TEMPLATE (M3 plan
 * 2026-11-27-mmr-m3 Phase 2): no row data is baked in. Rows flow through the
 * `$crud.rows` scope binding and the carrier renderer (list/cards dual-source
 * items) reads them reactively, sliced by the carrier's own scope-owned
 * pagination (the template carries `pagination` + `paginationOwnership:'scope'`
 * + `paginationStatePath` for both modes). The caller memoizes this build per
 * template key (listMode/pageSize/itemKey/empty/region-handle identity), so
 * the carrier compiles once; the former per-render items bake + remount-key
 * channel is gone. item/card are consumed from compiled region handles
 * (`extractRegionSchema` — template-build-time region-template assembly, the
 * adjudicated retained channel) instead of raw props.schema (compile-once).
 */
export function buildCrudCarrierSchema(input: {
  listMode: 'cards' | 'list';
  pageSize: number;
  itemKey: string | undefined;
  empty: unknown;
  itemRegion?: { templateNode: unknown };
  cardRegion?: { templateNode: unknown };
  paginationStatePath: string;
}): BaseSchema | null {
  const { listMode, pageSize, itemKey, empty, itemRegion, cardRegion, paginationStatePath } = input;

  // M3 (plan 2026-11-27-mmr-m3 Phase 2): the carrier is a TEMPLATE — no data
  // is baked into the schema. Rows flow through the `$crud.rows` scope
  // binding and the list renderer reads them reactively (falling back from
  // `props.items`, which stays the standalone-list authored channel). The
  // caller memoizes this build per template key so the carrier compiles once;
  // the former per-render items bake + remount-key channel is gone.
  const base: Record<string, unknown> = {
    selectionMode: 'none' as const,
    keyField: itemKey,
    empty,
  };
  if (listMode === 'list') {
    return {
      ...base,
      type: 'list',
      item: extractRegionSchema(itemRegion),
      pagination: { enabled: true, mode: 'page', pageSize },
      paginationOwnership: 'scope',
      paginationStatePath,
    } as BaseSchema;
  }
  return {
    ...base,
    type: 'cards',
    card: extractRegionSchema(cardRegion),
    pagination: { enabled: true, mode: 'page', pageSize },
    paginationOwnership: 'scope',
    paginationStatePath,
  } as BaseSchema;
}

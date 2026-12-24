import React, { useEffect, useState } from 'react';
import type { InstanceFrame, RendererComponentProps } from '@nop-chaos/flux-core';
import { getIn, toPositiveNumber, toRecord } from '@nop-chaos/flux-core';
import { t } from '@nop-chaos/flux-i18n';
import {
  asReactNode,
  hasRendererSlotContent,
  resolveOwnershipMode,
  resolveRendererSlotContent,
  useOwnershipScopeValue,
  useRenderInstancePath,
  useRenderScope,
  useScopeSelector,
} from '@nop-chaos/flux-react';
import { createItemScopeOn, type ItemScopeRef } from './item-scope.js';
import { Card, CardContent, cn, useIsMobile } from '@nop-chaos/ui';
import type {
  CardsPaginationConfig,
  CardsResponsiveColumns,
  CardsSchema,
  CardsSelectionMode,
} from './schemas.js';

const DEFAULT_CARDS_KEY_FIELD = 'id';
const DEFAULT_CARDS_PAGE_SIZE = 10;
const EMPTY_SET: ReadonlySet<string> = new Set();

function toCardsItems(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

interface ScopePaginationRead {
  currentPage: number | undefined;
  pageSize: number;
}

function isCardsPaginationConfig(value: unknown): CardsPaginationConfig | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as CardsPaginationConfig)
    : undefined;
}

function resolveCardsPageSize(configured: unknown): number {
  const resolved = toPositiveNumber(configured, DEFAULT_CARDS_PAGE_SIZE);
  return resolved >= 1 ? resolved : DEFAULT_CARDS_PAGE_SIZE;
}

function computeTotalPages(total: number, pageSize: number): number {
  if (total <= 0 || pageSize <= 0) {
    return 1;
  }
  return Math.ceil(total / pageSize);
}

function clampPage(page: number, totalPages: number): number {
  if (totalPages <= 0) {
    return 1;
  }
  if (!Number.isFinite(page) || page < 1) {
    return 1;
  }
  if (page > totalPages) {
    return totalPages;
  }
  return Math.trunc(page);
}

function toCardKey(item: unknown, keyField: string, index: number): string {
  const explicit =
    item !== null && typeof item === 'object'
      ? getIn(item as Record<string, unknown>, keyField)
      : undefined;
  if (explicit !== undefined && explicit !== null && explicit !== '') {
    return String(explicit);
  }
  return `card:${index}`;
}

function resolveSelectionMode(value: unknown): CardsSelectionMode {
  return value === 'single' || value === 'multiple' ? value : 'none';
}

function resolvePositiveInt(value: unknown): number | undefined {
  if (typeof value === 'number' && value > 0) {
    return Math.floor(value);
  }
  return undefined;
}

function isResponsiveColumnsObject(value: unknown): value is CardsResponsiveColumns {
  return value !== null && typeof value === 'object';
}

/**
 * Derive the cards grid layout for the current viewport.
 *
 * Adjudication (Decision B): when `columns` is provided, derive `gridTemplateColumns` via inline
 * style (consistent with grid's `buildGridStyle`). A responsive object switches the count through a
 * `useIsMobile()` runtime branch (768px threshold: < 768 → `sm`, ≥ 768 → `lg ?? md`), aligning the
 * `data-responsive="narrow"` marker with the crud/chart/grid baseline. When `columns` is unset, the
 * original Tailwind default (`sm:grid-cols-2 lg:grid-cols-3`) is preserved byte-for-byte (zero
 * regression). Per-breakpoint values fall back to the documented defaults (mobile 1, desktop 3).
 */
interface ResolvedCardsLayout {
  gridClassName: string;
  style: React.CSSProperties;
  responsiveMarker: string | undefined;
}

function resolveCardsLayout(columns: unknown, isMobile: boolean): ResolvedCardsLayout {
  if (columns === undefined) {
    return {
      gridClassName: 'nop-cards grid gap-3 sm:grid-cols-2 lg:grid-cols-3',
      style: {},
      responsiveMarker: undefined,
    };
  }

  const baseClassName = 'nop-cards grid gap-3';
  if (typeof columns === 'number') {
    const count = resolvePositiveInt(columns) ?? 3;
    return {
      gridClassName: baseClassName,
      style: { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` },
      responsiveMarker: undefined,
    };
  }

  if (isResponsiveColumnsObject(columns)) {
    const mobileCount = resolvePositiveInt(columns.sm) ?? 1;
    const desktopCount = resolvePositiveInt(columns.lg) ?? resolvePositiveInt(columns.md) ?? 3;
    const count = isMobile ? mobileCount : desktopCount;
    return {
      gridClassName: baseClassName,
      style: { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` },
      responsiveMarker: isMobile ? 'narrow' : undefined,
    };
  }

  // Unknown shape — fall back to the documented default to stay robust.
  return {
    gridClassName: 'nop-cards grid gap-3 sm:grid-cols-2 lg:grid-cols-3',
    style: {},
    responsiveMarker: undefined,
  };
}

function createCardsRepeatedTemplateId(ownerId: string): string {
  return `cards-item:${ownerId}`;
}

interface CardItemViewProps {
  owner: RendererComponentProps<CardsSchema>;
  item: unknown;
  index: number;
  itemKey: string;
  instancePath: readonly InstanceFrame[];
  selectionMode: CardsSelectionMode;
  selected: boolean;
  onSelect: (key: string) => void;
}

function CardItemView(props: CardItemViewProps) {
  const { owner, item, index, itemKey, instancePath, selectionMode, selected, onSelect } = props;
  const helpers = owner.helpers;
  // WI4: unified item scope construction (same factory + changed-roots merge
  // + unified eviction as the data-package ListItemView).
  const ownerScope = useRenderScope();
  const itemRecord = React.useMemo(() => ({ item, index }), [item, index]);
  const [itemScope] = useState<ItemScopeRef>(() => {
    const scope = createItemScopeOn(ownerScope, {
      collectionPath: 'items',
      itemKey,
      index,
      record: itemRecord,
      createScope: helpers.createScope,
      disposeScope: helpers.disposeScope,
    });
    // Cache-hit with a moved/changed item: sync synchronously so the first
    // paint already sees the current record (fresh creations carry it).
    if (scope.options.record !== itemRecord) {
      scope.mergeChangedRoots({ ...itemRecord, $slot: { record: itemRecord, index } });
    }
    return scope;
  });

  useEffect(() => {
    itemScope.mergeChangedRoots({
      ...itemRecord,
      $slot: { record: itemRecord, index },
    });
  }, [itemScope, itemRecord, index]);

  useEffect(() => {
    return () => {
      if (itemScope.__releaseItemScope__) {
        itemScope.__releaseItemScope__();
        return;
      }
      helpers.disposeScope(itemScope.id);
    };
  }, [helpers, itemScope]);

  const content = owner.regions.card
    ? asReactNode(
        owner.regions.card.render({
          scope: itemScope,
          bindings: { item, index },
          instancePath,
        }),
      )
    : null;

  const interactive = selectionMode !== 'none' || Boolean(owner.events.onItemClick);

  const handleClick = (_event: React.MouseEvent<HTMLDivElement>) => {
    onSelect(itemKey);
    const itemPayload = {
      type: 'cards:item-click',
      item,
      index,
      key: itemKey,
    };
    void owner.events.onItemClick?.(itemPayload, {
      event: itemPayload,
      evaluationBindings: itemPayload,
      scope: itemScope,
    });
  };

  return (
    <Card
      data-slot="cards-item"
      data-item-key={itemKey}
      data-selected={selected || undefined}
      role="listitem"
      // CR P2-1 (selectable-card ARIA adjudication): the interactive card's
      // role is forced to "button" by the ui Card primitive (onClick present),
      // where aria-selected is not a normative attribute. aria-pressed is the
      // ARIA-conformant toggle state for button role. Non-interactive items
      // stay plain listitems (no ui Card role override, no pressed state).
      aria-pressed={selectionMode !== 'none' ? selected : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={interactive ? handleClick : undefined}
      className={cn(
        'transition-colors',
        interactive
          ? 'cursor-pointer hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
          : null,
        selected ? 'border-primary ring-2 ring-primary/40' : null,
      )}
    >
      <CardContent>{content}</CardContent>
    </Card>
  );
}

export function CardsRenderer(props: RendererComponentProps<CardsSchema>) {
  const schemaProps = props.props;
  // M3 (plan 2026-11-27-mmr-m3 Phase 2): dual-source items, same precedence as
  // the list renderer. `props.items` is the standalone authored channel
  // (unchanged); CRUD cards carriers build a template WITHOUT items and their
  // rows arrive reactively through the `$crud.rows` scope binding.
  const crudRows = useScopeSelector(
    (scopeData: Record<string, unknown>) =>
      (scopeData['$crud'] as { rows?: unknown[] } | undefined)?.rows,
  );
  const items = toCardsItems(schemaProps.items !== undefined ? schemaProps.items : crudRows);
  const selectionMode = resolveSelectionMode(schemaProps.selectionMode);
  const keyField =
    typeof schemaProps.keyField === 'string' && schemaProps.keyField
      ? schemaProps.keyField
      : DEFAULT_CARDS_KEY_FIELD;
  const emptyContent = resolveRendererSlotContent(props, 'empty', {
    fallback: t('flux.common.noData'),
  });
  const parentInstancePath = useRenderInstancePath();
  const repeatedTemplateId = createCardsRepeatedTemplateId(props.id);
  const [selectedKeys, setSelectedKeys] = useState<ReadonlySet<string>>(() => EMPTY_SET);
  const isMobile = useIsMobile();
  const cardsLayout = resolveCardsLayout(schemaProps.columns, isMobile);

  // M3 (plan 2026-11-27-mmr-m3 Phase 2): page-mode slicing, scope-owned. The
  // CRUD carrier template declares pagination + scope ownership + the shared
  // crud paginationStatePath; the crud footer advances the page by writing
  // that path and the carrier re-slices in place (no remount). Standalone
  // cards without `pagination.enabled` render all items (pre-M3 behavior,
  // byte-for-byte). Cards renders no pagination UI of its own — ownership
  // local/controlled resolve to the seeded page (drivers write the scope).
  const paginationConfig = isCardsPaginationConfig(schemaProps.pagination);
  const paginationOwnership = resolveOwnershipMode({
    ownership: schemaProps.paginationOwnership,
    statePath: schemaProps.paginationStatePath,
  });
  const fallbackPageSize = resolveCardsPageSize(paginationConfig?.pageSize);
  const seedPage = toPositiveNumber(paginationConfig?.currentPage, 1);
  const scopePagination = useOwnershipScopeValue<ScopePaginationRead>(
    paginationOwnership.ownership,
    paginationOwnership.statePath,
    paginationOwnership.ownership === 'scope'
      ? {
          select: (scopeData) => {
            if (!paginationOwnership.statePath) {
              return { currentPage: undefined, pageSize: fallbackPageSize };
            }
            const pagRecord = toRecord(getIn(scopeData, paginationOwnership.statePath));
            const rawPage = toPositiveNumber(pagRecord.currentPage, Number.NaN);
            const ps = toPositiveNumber(pagRecord.pageSize, fallbackPageSize);
            return {
              currentPage: Number.isFinite(rawPage) ? rawPage : undefined,
              pageSize: ps >= 1 ? ps : fallbackPageSize,
            };
          },
          equality: (a, b) =>
            a === b || (!!a && !!b && a.currentPage === b.currentPage && a.pageSize === b.pageSize),
        }
      : undefined,
  );
  const resolvedPage =
    paginationOwnership.ownership === 'scope'
      ? (scopePagination?.currentPage ?? seedPage)
      : seedPage;
  const resolvedPageSize =
    paginationOwnership.ownership === 'scope'
      ? (scopePagination?.pageSize ?? fallbackPageSize)
      : fallbackPageSize;
  const pageSize = Math.max(1, Math.trunc(resolvedPageSize));
  const paginationTotal =
    typeof paginationConfig?.total === 'number' && Number.isFinite(paginationConfig.total)
      ? paginationConfig.total
      : items.length;
  const totalPages = computeTotalPages(paginationTotal, pageSize);
  const currentPage = paginationConfig?.enabled === true ? clampPage(resolvedPage, totalPages) : 1;
  const visibleItems =
    paginationConfig?.enabled === true
      ? items.slice((currentPage - 1) * pageSize, (currentPage - 1) * pageSize + pageSize)
      : items;

  const handleSelect = (key: string) => {
    if (selectionMode === 'none') return;
    const prev = selectedKeys;
    let next: Set<string>;
    if (selectionMode === 'single') {
      next = prev.has(key) ? new Set<string>() : new Set<string>([key]);
    } else {
      next = new Set<string>(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
    }
    setSelectedKeys(next);
    const payload = {
      type: 'cards:selection-change',
      selectedKeys: Array.from(next),
      selectionMode,
    };
    void props.events.onSelectionChange?.(payload, {
      event: payload,
      evaluationBindings: payload,
      scope: props.node.scope,
    });
  };

  if (items.length === 0) {
    return (
      <div
        className={cn('nop-cards', props.meta.className)}
        data-testid={props.meta.testid || undefined}
        data-cid={props.meta.cid || undefined}
        data-slot="cards-root"
        data-empty="true"
        role="list"
      >
        {hasRendererSlotContent(emptyContent) ? (
          <div data-slot="cards-empty" className="text-sm text-muted-foreground">
            {emptyContent}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={cn(cardsLayout.gridClassName, props.meta.className)}
      data-testid={props.meta.testid || undefined}
      data-cid={props.meta.cid || undefined}
      data-slot="cards-root"
      data-responsive={cardsLayout.responsiveMarker}
      style={cardsLayout.style}
      role="list"
    >
      {visibleItems.map((item, index) => {
        const itemKey = toCardKey(item, keyField, index);
        const instancePath: InstanceFrame[] = [
          ...(parentInstancePath ?? []),
          { repeatedTemplateId, instanceKey: itemKey },
        ];
        return (
          <CardItemView
            key={itemKey}
            owner={props}
            item={item}
            index={index}
            itemKey={itemKey}
            instancePath={instancePath}
            selectionMode={selectionMode}
            selected={selectedKeys.has(itemKey)}
            onSelect={handleSelect}
          />
        );
      })}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import type { InstanceFrame, RendererComponentProps, ScopeRef } from '@nop-chaos/flux-core';
import { getIn, toPositiveNumber, toRecord } from '@nop-chaos/flux-core';
import {
  useOwnershipScopeValue,
  useRenderInstancePath,
  useScopeSelector,
  type RendererBindingInput,
} from '@nop-chaos/flux-react';

/**
 * Stand-in for the real `cards` renderer (which lives in `@nop-chaos/flux-renderers-content`,
 * a sibling package this package cannot depend on). It mirrors the real renderer's contract:
 * per-item region instantiation, the M3 dual-source items channel (`props.items` authored wins,
 * otherwise `$crud.rows` scope rows), and scope-owned page-mode slicing via
 * `pagination`/`paginationOwnership`/`paginationStatePath`. Probe attributes:
 * `data-items-count` (rendered card count) and `data-items-source` ("props" | "scope" | "none")
 * so tests can pin which items channel resolved.
 */

interface StubScopePaginationRead {
  currentPage: number | undefined;
  pageSize: number;
}

const DEFAULT_STUB_CARDS_PAGE_SIZE = 10;

function StubCardItemView(props: {
  owner: RendererComponentProps;
  item: unknown;
  index: number;
  itemKey: string;
  parentInstancePath: readonly InstanceFrame[] | undefined;
}) {
  const { owner, item, index, itemKey, parentInstancePath } = props;
  const helpers = owner.helpers;
  const [itemScope] = useState<ScopeRef>(() => helpers.createScope({ item, index }));

  useEffect(() => {
    itemScope.merge({ item, index });
  }, [itemScope, item, index]);

  useEffect(() => {
    return () => {
      helpers.disposeScope(itemScope.id);
    };
  }, [helpers, itemScope.id]);

  const instancePath: InstanceFrame[] = [
    ...(parentInstancePath ?? []),
    { repeatedTemplateId: `stub-cards:${owner.id}`, instanceKey: itemKey },
  ];

  const content = owner.regions.card
    ? (owner.regions.card.render({
        scope: itemScope,
        bindings: { item, index },
        instancePath,
      }) as React.ReactNode)
    : null;

  return (
    <div data-slot="cards-item" data-item-key={itemKey}>
      {content}
    </div>
  );
}

function StubCardsRenderer(props: RendererComponentProps) {
  const schemaProps = props.props as Record<string, unknown>;
  const crudRows = useScopeSelector(
    (scopeData: Record<string, unknown>) =>
      (scopeData['$crud'] as { rows?: unknown[] } | undefined)?.rows,
  );
  const itemsSource =
    schemaProps.items !== undefined ? 'props' : crudRows !== undefined ? 'scope' : 'none';
  const rawItems = schemaProps.items !== undefined ? schemaProps.items : crudRows;
  const items = Array.isArray(rawItems) ? rawItems : [];
  const keyField = typeof schemaProps.keyField === 'string' ? schemaProps.keyField : 'id';
  const parentInstancePath = useRenderInstancePath();

  const paginationConfig =
    schemaProps.pagination !== null && typeof schemaProps.pagination === 'object'
      ? (schemaProps.pagination as { enabled?: unknown; pageSize?: unknown; total?: unknown })
      : undefined;
  const paginationEnabled = paginationConfig?.enabled === true;
  const statePath =
    typeof schemaProps.paginationStatePath === 'string' &&
    schemaProps.paginationStatePath.length > 0
      ? schemaProps.paginationStatePath
      : undefined;
  const ownership = schemaProps.paginationOwnership === 'scope' && statePath ? 'scope' : 'local';
  const configuredPageSize = toPositiveNumber(
    paginationConfig?.pageSize,
    DEFAULT_STUB_CARDS_PAGE_SIZE,
  );
  const fallbackPageSize =
    configuredPageSize >= 1 ? configuredPageSize : DEFAULT_STUB_CARDS_PAGE_SIZE;
  const scopePagination = useOwnershipScopeValue<StubScopePaginationRead>(
    ownership,
    statePath,
    ownership === 'scope'
      ? {
          select: (scopeData) => {
            if (!statePath) {
              return { currentPage: undefined, pageSize: fallbackPageSize };
            }
            const pagRecord = toRecord(getIn(scopeData, statePath));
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
  const resolvedPage = ownership === 'scope' ? (scopePagination?.currentPage ?? 1) : 1;
  const resolvedPageSize =
    ownership === 'scope' ? (scopePagination?.pageSize ?? fallbackPageSize) : fallbackPageSize;
  const pageSize = Math.max(1, Math.trunc(resolvedPageSize));
  const paginationTotal =
    typeof paginationConfig?.total === 'number' && Number.isFinite(paginationConfig.total)
      ? paginationConfig.total
      : items.length;
  const totalPages =
    paginationTotal <= 0 || pageSize <= 0 ? 1 : Math.ceil(paginationTotal / pageSize);
  const currentPage =
    !paginationEnabled || resolvedPage < 1 || !Number.isFinite(resolvedPage)
      ? 1
      : Math.min(Math.trunc(resolvedPage), totalPages);
  const visibleItems = paginationEnabled
    ? items.slice((currentPage - 1) * pageSize, (currentPage - 1) * pageSize + pageSize)
    : items;
  return (
    <div
      data-testid="stub-cards"
      data-slot="cards-root"
      data-selection-mode={String(schemaProps.selectionMode ?? 'none')}
      data-items-count={visibleItems.length}
      data-items-source={itemsSource}
      data-current-page={paginationEnabled ? currentPage : undefined}
    >
      {visibleItems.map((item, index) => {
        const record = item as Record<string, unknown> | null;
        const rawKey = record ? record[keyField] : undefined;
        const key =
          rawKey !== undefined && rawKey !== null && rawKey !== ''
            ? String(rawKey)
            : `card:${index}`;
        return (
          <StubCardItemView
            key={key}
            owner={props}
            item={item}
            index={index}
            itemKey={key}
            parentInstancePath={parentInstancePath}
          />
        );
      })}
    </div>
  );
}

export const stubCardsRenderer: RendererBindingInput = {
  type: 'cards',
  component: StubCardsRenderer,
  slots: {
    items: {
      key: 'items',
      kind: 'prop',
      shape: { kind: 'array', item: { kind: 'unknown' } },
    },
    selectionMode: {
      key: 'selectionMode',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    keyField: {
      key: 'keyField',
      kind: 'prop',
      shape: { kind: 'string' },
    },
    pagination: {
      key: 'pagination',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    paginationOwnership: {
      key: 'paginationOwnership',
      kind: 'prop',
      shape: { kind: 'unknown' },
    },
    paginationStatePath: {
      key: 'paginationStatePath',
      kind: 'prop',
      shape: { kind: 'string' },
    },
    card: {
      key: 'card',
      kind: 'region',
      params: ['item', 'index'],
      isolate: false,
    },
    empty: {
      key: 'empty',
      kind: 'region',
      regionKey: 'empty',
      valueFallback: true,
    },
  },
};

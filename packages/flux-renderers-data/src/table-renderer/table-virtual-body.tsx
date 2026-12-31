import React from 'react';
import { TableCell, TableRow } from '@nop-chaos/ui';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { TableSchema } from '../schemas.js';
import { renderGroupHeaderRow, withRadioGroupBody } from './table-body-shell.js';
import { buildGroupedFlattenedItems } from './table-flattened-items.js';
import {
  buildFlattenedItems,
  renderDataRow,
  renderExpandedRow,
} from './table-body-row-rendering.js';
import { computeCombinePlan, type CombinePlan } from './combine-cells.js';
import type { TableBodyRowsProps } from './table-body-rows.js';

/* D1 G-D note: virtual body split out of table-body-rows.tsx (file-size governance). */

const DEFAULT_ROW_ESTIMATE = 44;
const OVERSCAN = 5;

export function VirtualBody({
  props,
  columns,
  responsiveHiddenColumns,
  processedData,
  rowScopeCache,
  rowRepeatedTemplateId,
  expandedRowKeys,
  selectedRowKeys,
  columnCount,
  isStriped,
  fixedColumnLayout,
  showExpandColumn,
  expandRowByClick,
  onToggleExpand,
  onSelectRow,
  isRowCheckable,
  isAtMaxSelection,
  emptyContent,
  scrollRef,
  combineNum,
  combineFromIndex,
  expandAllByDefault,
  treeMode,
  expandedTreeRowKeys,
  onToggleTreeExpand,
  onRetryTreeLoad,
  lazyChildrenMap,
  rowDragSortApi,
  draggable,
  groupedPageItems,
  onToggleGroupCollapse,
  indexColumnOffset,
}: TableBodyRowsProps) {
  const parentRef = scrollRef;
  const schemaProps = props.props as TableSchema;
  const helpers = props.helpers;
  const radioSelectionValue =
    schemaProps.rowSelection?.type === 'radio' ? Array.from(selectedRowKeys)[0] : undefined;

  // D1 G-D: combine must not merge cells across group boundaries (group precedence).
  const combinePlan: CombinePlan | undefined = React.useMemo(
    () =>
      groupedPageItems
        ? undefined
        : computeCombinePlan(processedData, columns, combineNum, {
            virtualEnabled: true,
            combineFromIndex,
          }),
    [groupedPageItems, processedData, columns, combineNum, combineFromIndex],
  );

  const flattenedItems = React.useMemo(
    () =>
      groupedPageItems
        ? buildGroupedFlattenedItems(
            groupedPageItems,
            rowScopeCache,
            expandedRowKeys,
            selectedRowKeys,
            columnCount,
            props,
            rowRepeatedTemplateId,
            expandAllByDefault,
          )
        : buildFlattenedItems(
            processedData,
            rowScopeCache,
            expandedRowKeys,
            selectedRowKeys,
            columnCount,
            props,
            rowRepeatedTemplateId,
            expandAllByDefault,
          ),
    [
      groupedPageItems,
      processedData,
      rowScopeCache,
      expandedRowKeys,
      selectedRowKeys,
      columnCount,
      props,
      rowRepeatedTemplateId,
      expandAllByDefault,
    ],
  );

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual returns non-memoizable functions; React Compiler auto-skips this component
  const rowVirtualizer = useVirtualizer({
    count: flattenedItems.length,
    getScrollElement: () => parentRef?.current ?? null,
    estimateSize: (index) => {
      const item = flattenedItems[index];
      if (!item) return DEFAULT_ROW_ESTIMATE;
      return item.kind === 'expanded' ? 120 : DEFAULT_ROW_ESTIMATE;
    },
    overscan: OVERSCAN,
    getItemKey: (index) => {
      const item = flattenedItems[index];
      if (!item) return `item-${index}`;
      if (item.kind === 'expanded') return `expanded-${item.rowKey}`;
      if (item.kind === 'group') return `group-${item.item.group.key}`;
      return `data-${item.rowKey}`;
    },
  });

  // 15-03: row heights are measured, not trusted — the 44px/120px estimates are
  // only seeds, so wrapping content (or tall expanded bodies) cannot drift the
  // scroll spacers (same wiring as ai-message-list / kanban virtualizer).
  const measureRef = rowVirtualizer.measureElement;

  // [R.4] observation robustness: useVirtualizer's layout effect runs before
  // the parent scroll-container ref attaches, so the initial commit observes
  // a null element; browsers recover through the mount re-render chain, but
  // static harnesses (and any commit-free mount) would never observe the
  // container and render an empty body. One guaranteed follow-up commit after
  // the ref attaches closes that gap; the virtualizer observes on its next
  // layout effect and the windowed row set is unchanged (strict subset of the
  // page slice — red line 3 not coarsened).
  const [scrollElementObserved, setScrollElementObserved] = React.useState(false);
  React.useEffect(() => {
    if (!scrollElementObserved && parentRef?.current) setScrollElementObserved(true);
  }, [scrollElementObserved, parentRef]);

  // [G3-R3-视角4-01] the virtual body must keep RadioGroupItem cells inside a
  // RadioGroup exactly like the non-virtual branch — without the group wrapper
  // Base UI radios are context-less (checked reads `value === ''`, writes are
  // NOOP) and single-select is completely dead under virtualization.
  const bodyContent = (
    <>
      {flattenedItems.length === 0 ? (
        <TableRow
          data-slot="table-empty-row"
          data-loading-placeholder={schemaProps.loading === true ? '' : undefined}
        >
          <TableCell colSpan={columnCount} data-slot="table-empty-cell">
            <div
              style={{
                height: 200,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {emptyContent}
            </div>
          </TableCell>
        </TableRow>
      ) : (
        <>
          {rowVirtualizer.getTotalSize() > 0 &&
            (() => {
              const items = rowVirtualizer.getVirtualItems();
              return items.length > 0 ? (
                <tr aria-hidden style={{ height: items[0].start }} />
              ) : null;
            })()}
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const item = flattenedItems[virtualRow.index];
            if (!item) return null;

            if (item.kind === 'group') {
              return renderGroupHeaderRow(item, virtualRow.key, columnCount, onToggleGroupCollapse);
            }

            if (item.kind === 'data') {
              return (
                <React.Fragment key={virtualRow.key}>
                  {renderDataRow(
                    item,
                    schemaProps,
                    columns,
                    helpers,
                    props,
                    fixedColumnLayout,
                    showExpandColumn,
                    expandRowByClick,
                    onToggleExpand,
                    onSelectRow,
                    isStriped,
                    isRowCheckable,
                    isAtMaxSelection,
                    combinePlan,
                    virtualRow.index,
                    treeMode,
                    expandedTreeRowKeys,
                    onToggleTreeExpand,
                    onRetryTreeLoad,
                    lazyChildrenMap,
                    draggable,
                    rowDragSortApi,
                    indexColumnOffset,
                    measureRef,
                  )}
                </React.Fragment>
              );
            }

            return (
              <React.Fragment key={virtualRow.key}>
                {renderExpandedRow(
                  item,
                  schemaProps,
                  helpers,
                  props,
                  rowScopeCache,
                  rowRepeatedTemplateId,
                  responsiveHiddenColumns,
                  measureRef,
                  virtualRow.index,
                )}
              </React.Fragment>
            );
          })}
          {rowVirtualizer.getTotalSize() > 0 &&
            (() => {
              const items = rowVirtualizer.getVirtualItems();
              if (items.length === 0) return null;
              const lastItem = items[items.length - 1];
              const bottomPad = rowVirtualizer.getTotalSize() - lastItem.end;
              return bottomPad > 0 ? <tr aria-hidden style={{ height: bottomPad }} /> : null;
            })()}
        </>
      )}
    </>
  );

  return withRadioGroupBody(schemaProps, radioSelectionValue, onSelectRow, bodyContent);
}

import React from 'react';
import { Button, TableCell, TableRow } from '@nop-chaos/ui';
import { ChevronDownIcon, ChevronRightIcon } from 'lucide-react';
import { t } from '@nop-chaos/flux-i18n';

export interface TableGroupHeaderRowProps {
  groupKey: string;
  label: string;
  count: number;
  aggregateText?: string;
  collapsed: boolean;
  columnCount: number;
  onToggle: (groupKey: string) => void;
}

// H10 dual-regime note (FW-8): the React Compiler preset is only active in the
// playground vite host — test environments have no compiler — so the row-level
// bailout is an explicit React.memo (table-data-row-render.tsx precedent).
// Comparator is field-wise (non-coarsening): every prop compared, onToggle by
// identity — the skipped re-render set stays a subset of the true re-render set.
export function TableGroupHeaderRowView(props: TableGroupHeaderRowProps) {
  const { groupKey, label, count, aggregateText, collapsed, columnCount, onToggle } = props;

  return (
    <TableRow
      data-slot="table-group-header"
      data-group-key={groupKey}
      data-collapsed={collapsed || undefined}
    >
      <TableCell colSpan={columnCount} data-slot="table-group-header-cell">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            data-slot="table-group-toggle"
            aria-label={collapsed ? t('flux.table.expand') : t('flux.table.collapse')}
            aria-expanded={!collapsed}
            onClick={() => onToggle(groupKey)}
          >
            {collapsed ? (
              <ChevronRightIcon className="size-3" />
            ) : (
              <ChevronDownIcon className="size-3" />
            )}
          </Button>
          <span data-slot="table-group-label">{label}</span>
          <span data-slot="table-group-count">({count})</span>
          {aggregateText ? <span data-slot="table-group-aggregate">{aggregateText}</span> : null}
        </div>
      </TableCell>
    </TableRow>
  );
}

export function areGroupHeaderRowPropsEqual(
  prev: TableGroupHeaderRowProps,
  next: TableGroupHeaderRowProps,
): boolean {
  return (
    prev.groupKey === next.groupKey &&
    prev.label === next.label &&
    prev.count === next.count &&
    prev.aggregateText === next.aggregateText &&
    prev.collapsed === next.collapsed &&
    prev.columnCount === next.columnCount &&
    prev.onToggle === next.onToggle
  );
}

export const TableGroupHeaderRow = React.memo(
  TableGroupHeaderRowView,
  areGroupHeaderRowPropsEqual,
);

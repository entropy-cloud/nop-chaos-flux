import type { ReactNode } from 'react';
import { Separator } from '@nop-chaos/ui';
import type { CrudStatusSummary } from './crud-schema.js';
import type { CrudPaginationState } from './crud-renderer-state.js';
import type { ToolbarBlockDefinition } from './crud-renderer-toolbar.js';
import { CrudToolbarBlocks } from './crud-renderer-toolbar.js';

export function CrudHeaderToolbar(props: {
  hasToolbar: boolean;
  toolbarNode: ReactNode;
  hasListActions: boolean;
  listActionsNode: ReactNode;
  headerBlocks: ToolbarBlockDefinition[];
  summary: CrudStatusSummary;
  pagination: CrudPaginationState;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  pollingToggle?: {
    visible: boolean;
    active: boolean;
    onToggle(): void;
  };
}) {
  const { hasToolbar, toolbarNode, hasListActions, listActionsNode, headerBlocks, ...shared } = props;

  if (!hasToolbar && !hasListActions && headerBlocks.length === 0 && !shared.pollingToggle) {
    return null;
  }

  return (
    <div
      className="nop-crud-toolbar flex flex-col gap-[var(--crud-toolbar-gap)]"
      data-slot="crud-toolbar"
    >
      <div
        data-slot="crud-toolbar-row"
        className="flex flex-wrap items-center gap-[var(--crud-toolbar-gap)]"
      >
        {hasToolbar ? <div data-slot="crud-toolbar-main">{toolbarNode}</div> : null}
        {hasListActions ? <div data-slot="crud-list-actions">{listActionsNode}</div> : null}
      </div>
      <CrudToolbarBlocks
        slot="header"
        blocks={headerBlocks}
        summary={shared.summary}
        listActionsContent={listActionsNode}
        hasListActions={hasListActions}
        pagination={shared.pagination}
        onPageChange={shared.onPageChange}
        onPageSizeChange={shared.onPageSizeChange}
        pollingToggle={shared.pollingToggle}
      />
    </div>
  );
}

export function CrudFooterToolbar(props: {
  hasFooterToolbar: boolean;
  footerToolbarNode: ReactNode;
  footerBlocks: ToolbarBlockDefinition[];
  summary: CrudStatusSummary;
  listActionsNode: ReactNode;
  hasListActions: boolean;
  pagination: CrudPaginationState;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  pollingToggle?: {
    visible: boolean;
    active: boolean;
    onToggle(): void;
  };
}) {
  const {
    hasFooterToolbar,
    footerToolbarNode,
    footerBlocks,
    summary,
    listActionsNode,
    hasListActions,
    pagination,
    onPageChange,
    onPageSizeChange,
    pollingToggle,
  } = props;

  if (!hasFooterToolbar && footerBlocks.length === 0 && !pollingToggle) {
    return null;
  }

  return (
    <div className="nop-crud-footer" data-slot="crud-footer">
      {hasFooterToolbar ? (
        <div data-slot="crud-footer-toolbar">{footerToolbarNode}</div>
      ) : null}
      {footerBlocks.length > 0 || pollingToggle ? (
        <>
          <Separator />
          <CrudToolbarBlocks
            slot="footer"
            blocks={footerBlocks}
            summary={summary}
            listActionsContent={listActionsNode}
            hasListActions={hasListActions}
            pagination={pagination}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
            pollingToggle={pollingToggle}
          />
        </>
      ) : null}
    </div>
  );
}

import React, { useLayoutEffect, useMemo } from 'react';
import type { RendererComponentProps } from '@nop-chaos/flux-core';
import type { SpreadsheetHostStatusSummary } from '@nop-chaos/spreadsheet-core';
import {
    asReactNode,
  hasRendererSlotContent,
  resolveRendererSlotContent,
  useCurrentActionScope,
  useHostScope,
  useStatusPathPublication,
  useSyncExternalStoreWithSelector,
  WorkbenchShell,
} from '@nop-chaos/flux-react';
import { t } from '@nop-chaos/flux-i18n';
import {
  createSpreadsheetCore,
  createEmptyDocument,
  equalSpreadsheetPageSnapshot,
  selectSpreadsheetPageSnapshot,
  type SpreadsheetConfig,
  type SpreadsheetCommand,
  type SpreadsheetCommandResult,
  type SpreadsheetDocument,
  type SpreadsheetRuntimeSnapshot,
} from '@nop-chaos/spreadsheet-core';
import { cn } from '@nop-chaos/ui';
import { deriveHostSnapshot } from './bridge.js';
import { createSpreadsheetBridge } from './bridge.js';
import { DefaultSpreadsheetPageBody } from './default-page-body.js';
import { createSpreadsheetActionProvider } from './host-action-provider.js';
import {
  buildSpreadsheetStatusLabel,
  getRuntimeActiveSheetCellCount,
  getRuntimeActiveSheetName,
} from './page-model.js';
import type { SpreadsheetPageSchema } from './types.js';

// Page-snapshot slice trio (plan 598 G1): single source in
// @nop-chaos/spreadsheet-core (snapshot-selectors.ts); imported above and
// consumed by the workbench subscription below.

function renderFallbackBody(snapshot: SpreadsheetRuntimeSnapshot) {
  const activeSheetName = getRuntimeActiveSheetName(snapshot);
  const cellCount = getRuntimeActiveSheetCellCount(snapshot);

  return (
    <div data-slot="spreadsheet-page-fallback">
      <p>{t('flux.spreadsheet.canvasNotConfigured')}</p>
      <p>{t('flux.spreadsheet.activeSheet', { name: activeSheetName })}</p>
      <p>{t('flux.spreadsheet.cellEntries', { count: cellCount })}</p>
    </div>
  );
}

function isSpreadsheetDocument(value: unknown): value is SpreadsheetDocument {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  const workbook = candidate.workbook;
  if (!workbook || typeof workbook !== 'object') {
    return false;
  }

  const sheets = (workbook as Record<string, unknown>).sheets;
  return Array.isArray(sheets);
}

function sanitizeSpreadsheetConfig(value: unknown): SpreadsheetConfig | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const candidate = value as Record<string, unknown>;
  const config: SpreadsheetConfig = {};

  if (typeof candidate.defaultRowHeight === 'number') {
    config.defaultRowHeight = candidate.defaultRowHeight;
  }
  if (typeof candidate.defaultColumnWidth === 'number') {
    config.defaultColumnWidth = candidate.defaultColumnWidth;
  }
  if (typeof candidate.maxUndoDepth === 'number') {
    config.maxUndoDepth = candidate.maxUndoDepth;
  }

  return Object.keys(config).length > 0 ? config : undefined;
}

export function SpreadsheetPageRenderer(props: RendererComponentProps<SpreadsheetPageSchema>) {
  const titleContent = resolveRendererSlotContent(props, 'title');
  const rawDocument = props.props.document;
  const rawConfig =
    props.props.config && typeof props.props.config === 'object'
      ? (props.props.config as Record<string, unknown>)
      : undefined;
  const defaultRowHeight = typeof rawConfig?.defaultRowHeight === 'number' ? rawConfig.defaultRowHeight : undefined;
  const defaultColumnWidth = typeof rawConfig?.defaultColumnWidth === 'number' ? rawConfig.defaultColumnWidth : undefined;
  const maxUndoDepth = typeof rawConfig?.maxUndoDepth === 'number' ? rawConfig.maxUndoDepth : undefined;

  // arm5 P0-MA1.5-003: memoize fallback document and sanitized config so edits
  // or selection changes never recreate `spreadsheetCore` and wipe user state.
  const resolvedDocument = useMemo(
    () =>
      isSpreadsheetDocument(rawDocument)
        ? rawDocument
        : createEmptyDocument(`spreadsheet-page:${props.id}`),
    [rawDocument, props.id],
  );
  const resolvedConfig = useMemo(
    () =>
      sanitizeSpreadsheetConfig(
        defaultRowHeight !== undefined || defaultColumnWidth !== undefined || maxUndoDepth !== undefined
          ? { defaultRowHeight, defaultColumnWidth, maxUndoDepth }
          : undefined,
      ),
    [defaultRowHeight, defaultColumnWidth, maxUndoDepth],
  );
  const resolvedReadOnly = typeof props.props.readOnly === 'boolean' ? props.props.readOnly : undefined;

  const spreadsheetCore = useMemo(
    () =>
      createSpreadsheetCore({
        document: resolvedDocument,
        config: resolvedConfig,
        readonly: resolvedReadOnly,
      }),
    [resolvedConfig, resolvedDocument, resolvedReadOnly],
  );
  const spreadsheetProvider = useMemo(
    () =>
      createSpreadsheetActionProvider(
        (command: SpreadsheetCommand) =>
          spreadsheetCore.dispatch(command) as Promise<SpreadsheetCommandResult>,
      ),
    [spreadsheetCore],
  );
  const spreadsheetBridge = useMemo(() => createSpreadsheetBridge(spreadsheetCore), [spreadsheetCore]);
  const actionScope = useCurrentActionScope();

  useLayoutEffect(() => {
    if (!actionScope) {
      return;
    }

    return actionScope.registerNamespace('spreadsheet', spreadsheetProvider);
  }, [actionScope, spreadsheetProvider]);

  const snapshot = useSyncExternalStoreWithSelector(
    spreadsheetCore.subscribe,
    spreadsheetCore.getSnapshot,
    spreadsheetCore.getSnapshot,
    selectSpreadsheetPageSnapshot,
    equalSpreadsheetPageSnapshot,
  );

  const spreadsheet = useMemo(() => deriveHostSnapshot(snapshot), [snapshot]);
  const spreadsheetScopeData = useMemo(
    () => ({
      spreadsheet,
      workbook: spreadsheet.workbook,
      activeSheet: spreadsheet.activeSheet,
      selection: spreadsheet.selection,
      activeCell: spreadsheet.activeCell,
      activeRange: spreadsheet.activeRange,
      runtime: spreadsheet.runtime,
    }),
    [spreadsheet],
  );
  const spreadsheetScope = useHostScope(spreadsheetScopeData, props.path, 'spreadsheet');

  const toolbarContent = props.regions.toolbar
    ? props.regions.toolbar.render({
        scope: spreadsheetScope,
        actionScope,
      })
    : undefined;
  const bodyContent = props.regions.body
    ? props.regions.body.render({
        scope: spreadsheetScope,
        actionScope,
      })
    : undefined;
  const dialogsContent = props.regions.dialogs
    ? props.regions.dialogs.render({
        scope: spreadsheetScope,
        actionScope,
      })
    : undefined;
  const statusPath =
    typeof props.props.statusPath === 'string' ? props.props.statusPath : undefined;

  useStatusPathPublication<SpreadsheetHostStatusSummary>(
    props.node.scope.parent ?? props.node.scope,
    statusPath,
    {
      kind: 'spreadsheet',
      dirty: spreadsheet.runtime.dirty,
      busy: false,
      canUndo: spreadsheet.runtime.canUndo,
      canRedo: spreadsheet.runtime.canRedo,
      readonly: spreadsheet.runtime.readonly,
      activeSheetId: spreadsheet.activeSheet?.id,
      selectionKind: snapshot.selection.kind,
    },
  );

  return (
    <section
      className={cn('nop-spreadsheet-page min-h-0', props.meta.className)}
      data-testid={props.meta.testid || undefined}
      data-cid={props.meta.cid != null ? String(props.meta.cid) : undefined}
    >
      {/* P2.1（plan 549）：三栏工作台收敛 WorkbenchShell（family mapping：无 side panel，
          canvas = toolbar+body；家族 marker 于槽内层保持，契约断言不改动）。 */}
      <WorkbenchShell
        density="flush"
        header={
          <div data-slot="spreadsheet-page-header">
            <h2>
              {hasRendererSlotContent(titleContent)
                ? asReactNode(titleContent)
                : t('flux.spreadsheet.designer')}
            </h2>
            <p>{buildSpreadsheetStatusLabel(spreadsheet)}</p>
          </div>
        }
        canvas={
          <>
            {hasRendererSlotContent(asReactNode(toolbarContent)) ? (
              <div data-slot="spreadsheet-page-toolbar">{asReactNode(toolbarContent)}</div>
            ) : null}
            <main data-slot="spreadsheet-page-body">
              {hasRendererSlotContent(asReactNode(bodyContent))
                ? asReactNode(bodyContent)
                : spreadsheetBridge && snapshot.activeSheetId
                  ? (
                      <DefaultSpreadsheetPageBody
                        bridge={spreadsheetBridge}
                        snapshot={spreadsheet}
                        config={resolvedConfig}
                        showToolbar={!hasRendererSlotContent(asReactNode(toolbarContent))}
                      />
                    )
                  : renderFallbackBody(snapshot)}
            </main>
          </>
        }
        dialogs={
          hasRendererSlotContent(asReactNode(dialogsContent)) ? (
            <div data-slot="spreadsheet-page-dialogs">{asReactNode(dialogsContent)}</div>
          ) : undefined
        }
      />
    </section>
  );
}

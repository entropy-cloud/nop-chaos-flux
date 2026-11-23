import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import '@nop-chaos/spreadsheet-renderers/canvas-styles.css';
import {
  createSchemaRenderer,
  createDefaultEnv,
  WorkbenchShell,
  installBindings,
  toRendererBindings,
} from '@nop-chaos/flux-react';
import { notifyWithToast } from './notify-toast.js';
import { createDesignerRegistry, REPORT_DESIGNER_DEMO_RECIPE } from '../designer-hosts/registry-factory.js';
import { createFormulaCompiler } from '@nop-chaos/flux-formula';
import {
  reportCellStylePanelDefinition,
  reportCellStylePanelRefs,
} from './report-designer-cell-style-panel';
import {
  createSpreadsheetCore,
  createEmptyDocument,
  cellAddress,
} from '@nop-chaos/spreadsheet-core';
import {
  resolveGridDimensions,
  createSpreadsheetBridge,
  SheetTabBar,
  SpreadsheetToolbar,
  SpreadsheetGrid,
  useSpreadsheetInteractions,
} from '@nop-chaos/spreadsheet-renderers';
import {
  createDefaultSemantic,
  setCellMeta,
  createReportDesignerCore,
  createReportTemplateDocument,
  type ReportDesignerConfig,
  type FieldDropAdapter,
} from '@nop-chaos/report-designer-core';
import {
  createReportDesignerBridge,
  ReportFieldPanel,
  buildReportDesignerScopeData,
  readReportFieldDragPayload,
} from '@nop-chaos/report-designer-renderers';
import { t } from '@nop-chaos/flux-i18n';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, cn } from '@nop-chaos/ui';
import { fieldSources } from './report-designer-demo-shared.js';

const dropAdapter: FieldDropAdapter = {
  id: 'basic-field-drop',
  canHandle: () => true,
  mapDropToMetaPatch: ({ field }) => ({
    field: {
      type: field.type,
      sourceId: field.sourceId,
      fieldId: field.fieldId,
      label: field.data.label,
    },
  }),
};

const SchemaRenderer = createSchemaRenderer();
const inspectorRegistry = createDesignerRegistry(REPORT_DESIGNER_DEMO_RECIPE);
installBindings(inspectorRegistry, toRendererBindings([reportCellStylePanelDefinition as never]));
const inspectorEnv = createDefaultEnv({ notify: notifyWithToast });
const inspectorFormulaCompiler = createFormulaCompiler();



export function ReportDesignerDemo() {
  const [draggingField, setDraggingField] = useState<{
    sourceId: string;
    fieldId: string;
    label: string;
  } | null>(null);
  const [paletteCollapsed, setPaletteCollapsed] = useState(false);
  // plan 528 Phase 1：demo 路径面板可调宽（会话内有效）
  const [leftWidth, setLeftWidth] = useState<number | undefined>(undefined);
  const [rightWidth, setRightWidth] = useState<number | undefined>(undefined);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [fieldInsertError, setFieldInsertError] = useState<string | null>(null);

  const fieldCount = useMemo(
    () => fieldSources.reduce((sum, fs) => sum + fs.groups.reduce((gs, g) => gs + g.fields.length, 0), 0),
    [],
  );

  // ux-r9 RD-1：预置示例报表（标题/表头/数据行 + 一个绑定字段示例），打开即有内容
  const spreadsheetDoc = useMemo(() => {
    const doc = createEmptyDocument('demo-spreadsheet');
    const sheet = doc.workbook.sheets[0];
    const seed: Array<[string, number, number, unknown]> = [
      ['A1', 0, 0, 'Demo Sales Report'],
      ['A2', 1, 0, 'Region'],
      ['B2', 1, 1, 'Customer'],
      ['C2', 1, 2, 'Amount'],
      ['A3', 2, 0, 'North'],
      ['B3', 2, 1, 'Acme Corp'],
      ['C3', 2, 2, 1280],
      ['A4', 3, 0, 'South'],
      ['B4', 3, 1, 'Globex'],
      ['C4', 3, 2, 960],
    ];
    sheet.cells = Object.fromEntries(
      seed.map(([address, row, col, value]) => [address, { address, row, col, value }]),
    );
    return doc;
  }, []);
  const spreadsheetCore = useMemo(
    () => createSpreadsheetCore({ document: spreadsheetDoc }),
    [spreadsheetDoc],
  );
  reportCellStylePanelRefs.spreadsheetCore = spreadsheetCore;
  const spreadsheetBridge = useMemo(
    () => createSpreadsheetBridge(spreadsheetCore),
    [spreadsheetCore],
  );
  const reportDoc = useMemo(() => {
    const doc = createReportTemplateDocument(spreadsheetDoc, 'Demo Report');
    // ux-r9 RD-3：B2 预置字段绑定（产生 bound-indicator，供可读性验收）
    const sheetId = doc.spreadsheet.workbook.sheets[0].id;
    doc.semantic = setCellMeta(doc.semantic ?? createDefaultSemantic(), sheetId, 'B2', {
      field: { fieldId: 'customer', data: { label: 'Customer' } },
    });
    return doc;
  }, [spreadsheetDoc]);
  const designerConfig: ReportDesignerConfig = useMemo(
    () => ({
      kind: 'report-template',
      fieldSources: fieldSources.map((fs) => ({ ...fs, provider: undefined })),
      inspector: {
        byTarget: {
          workbook: {
            type: 'container',
            className: 'stack-sm text-sm',
            body: [
              { type: 'text', text: t('flux.reportDesigner.workbookSelected') },
              {
                type: 'text',
                className: 'text-muted-foreground',
                text: t('flux.reportDesigner.workbookHint'),
              },
            ],
          },
          sheet: {
            type: 'container',
            className: 'stack-sm text-sm',
            body: [
              { type: 'text', text: t('flux.reportDesigner.sheetSelected') },
              {
                type: 'text',
                className: 'text-muted-foreground',
                text: t('flux.reportDesigner.sheetHint'),
              },
            ],
          },
          row: {
            type: 'container',
            className: 'stack-sm text-sm',
            body: [
              { type: 'text', text: t('flux.reportDesigner.rowSelected') },
              {
                type: 'text',
                className: 'text-muted-foreground',
                text: t('flux.reportDesigner.rowHint'),
              },
            ],
          },
          column: {
            type: 'container',
            className: 'stack-sm text-sm',
            body: [
              { type: 'text', text: t('flux.reportDesigner.columnSelected') },
              {
                type: 'text',
                className: 'text-muted-foreground',
                text: t('flux.reportDesigner.columnHint'),
              },
            ],
          },
          range: {
            type: 'container',
            className: 'stack-sm text-sm',
            body: [
              { type: 'text', text: t('flux.reportDesigner.rangeSelected') },
              {
                type: 'text',
                className: 'text-muted-foreground',
                text: t('flux.reportDesigner.rangeHint'),
              },
            ],
          },
          cell: {
            type: 'container',
            className: 'stack-sm text-sm',
            body: [
              { type: 'report-cell-style-panel' },
              {
                type: 'text',
                className: 'text-muted-foreground',
                text: t('flux.reportDesigner.cellHint'),
              },
            ],
          },
        },
      },
    }),
    [],
  );
  const designerCore = useMemo(
    () => createReportDesignerCore({ document: reportDoc, config: designerConfig }),
    [reportDoc, designerConfig],
  );
  const designerBridge = useMemo(
    () => createReportDesignerBridge(spreadsheetBridge, designerCore),
    [spreadsheetBridge, designerCore],
  );
  const designerSnapshot = useSyncExternalStore(
    designerCore.subscribe,
    designerCore.getSnapshot,
    designerCore.getSnapshot,
  );
  const spreadsheetRuntimeSnapshot = useSyncExternalStore(
    spreadsheetCore.subscribe,
    spreadsheetCore.getSnapshot,
    spreadsheetCore.getSnapshot,
  );
  // plan 477：维度随模板派生（解 30×10 硬编码），空模板回落 DEFAULT 基线
  const { rows: demoRows, cols: demoCols } = resolveGridDimensions(
    spreadsheetRuntimeSnapshot as never,
    undefined,
  );

  useEffect(() => {
    designerCore.registerFieldDrop(dropAdapter);
    void designerCore.setSelectionTarget(designerCore.getSnapshot().selectionTarget);
  }, [designerCore]);

  const sheetId = spreadsheetRuntimeSnapshot.activeSheetId || spreadsheetDoc.workbook.sheets[0].id;

  const {
    snapshot,
    selectedCell,
    cellValue,
    getSelectedRange,
    editingCell,
    editValue,
    handleEditSave,
    handleEditCancel,
    handleEditValueChange,
    fillHandleState,
    isFillPreview,
    handleFillHandleMouseDown,
    handleCellClick,
    handleCellDoubleClick,
    handleCellMouseDown,
    handleCellMouseEnter,
    handleSelectRow,
    handleSelectColumn,
    handleSelectAll,
    handleColumnResizeStart,
    handleRowResizeStart,
    columnWidths,
    rowHeights,
    gridRef,
    isInRange,
    getMergeInfo,
    handleCellValueChange,
    handleCopy,
    handleCut,
    handlePaste,
    handleClear,
    handleStyleTool,
    handleInsertRow,
    handleDeleteRow,
    handleInsertColumn,
    handleDeleteColumn,
    handleFillDown,
    handleFillSeries,
    handleAddSheet,
    handleRemoveSheet,
    handleRenameSheet,
    handleMerge,
    handleUnmerge,
    handleMergeCenter,
    handleFreeze,
    handleUnfreeze,
    handleUndo,
    handleRedo,
    showFindReplace,
    setShowFindReplace,
    findQuery,
    setFindQuery,
    replaceText,
    setReplaceText,
    findResults,
    showCommentInput,
    setShowCommentInput,
    commentText,
    handleAddComment,
    handleDeleteComment,
    hasComment,
    currentCell,
    dropTargetCell,
    handleFieldDragOver,
    handleFieldDragLeave,
    handleFillHandleDoubleClick,
  } = useSpreadsheetInteractions({ bridge: spreadsheetBridge, sheetId, rows: demoRows, cols: demoCols });

  useEffect(() => {
    const selection = snapshot.selection;

    if (selection.kind === 'column' && selection.columns?.length) {
      void designerCore.setSelectionTarget({ kind: 'column', sheetId, col: selection.columns[0]! });
      return;
    }

    if (selection.kind === 'row' && selection.rows?.length) {
      void designerCore.setSelectionTarget({ kind: 'row', sheetId, row: selection.rows[0]! });
      return;
    }

    if (selection.kind === 'sheet') {
      void designerCore.setSelectionTarget({ kind: 'sheet', sheetId });
      return;
    }

    if (selection.kind === 'range' && selection.range) {
      void designerCore.setSelectionTarget({ kind: 'range', range: selection.range });
      return;
    }

    if (selectedCell) {
      void designerCore.setSelectionTarget({
        kind: 'cell',
        cell: {
          sheetId,
          address: cellAddress(selectedCell.row, selectedCell.col),
          row: selectedCell.row,
          col: selectedCell.col,
        },
      });
    }
  }, [designerCore, selectedCell, sheetId, snapshot.selection]);

  const insertFieldAtCell = useCallback(
    async (field: { sourceId: string; fieldId: string; label: string }, targetCell: { row: number; col: number }) => {
      const addr = cellAddress(targetCell.row, targetCell.col);
      const previousCellValue = snapshot.activeSheet?.cells?.[addr]?.value;
      const spreadsheetResult = await spreadsheetBridge.dispatch({
        type: 'spreadsheet:setCellValue',
        cell: { sheetId, address: addr, row: targetCell.row, col: targetCell.col },
        value: `\${${field.fieldId}}`,
      });

      if (spreadsheetResult.cancelled) {
        return;
      }

      if (!spreadsheetResult.ok) {
        throw spreadsheetResult.error instanceof Error
          ? spreadsheetResult.error
          : new Error('Field insert failed before designer update');
      }

      const designerResult = await designerBridge.dispatchDesigner({
        type: 'report-designer:dropFieldToTarget',
        field: {
          type: 'report-field',
          sourceId: field.sourceId,
          fieldId: field.fieldId,
          data: { label: field.label },
        },
        target: {
          kind: 'cell',
          cell: { sheetId, address: addr, row: targetCell.row, col: targetCell.col },
        },
      });

      if (!designerResult.ok || designerResult.cancelled) {
        const designerError = designerResult.error instanceof Error
          ? designerResult.error
          : new Error(designerResult.cancelled ? 'Field insert cancelled' : 'Field insert failed');
        const rollbackResult =
          previousCellValue == null
            ? await spreadsheetBridge.dispatch({
                type: 'spreadsheet:clearCells',
                target: { sheetId, address: addr, row: targetCell.row, col: targetCell.col },
                clearValues: true,
              })
            : await spreadsheetBridge.dispatch({
                type: 'spreadsheet:setCellValue',
                cell: { sheetId, address: addr, row: targetCell.row, col: targetCell.col },
                value: previousCellValue,
              });

        if (!rollbackResult.ok) {
          const rollbackError = rollbackResult.error instanceof Error
            ? rollbackResult.error
            : new Error('Field insert rollback failed');
          throw new Error(`${designerError.message}; rollback failed: ${rollbackError.message}`);
        }

        throw designerError;
      }
    },
    [designerBridge, sheetId, snapshot.activeSheet?.cells, spreadsheetBridge],
  );

  const reportFieldInsertError = useCallback((error: unknown) => {
    setFieldInsertError(error instanceof Error && error.message ? error.message : 'Field insert failed');
  }, []);

  const handleFieldDrop = useCallback(async (event?: React.DragEvent<HTMLDivElement>) => {
    const dragPayload = event ? readReportFieldDragPayload(event) : undefined;
    const field =
      dragPayload
        ? {
            sourceId: dragPayload.sourceId,
            fieldId: dragPayload.fieldId,
            label: dragPayload.label,
          }
        : draggingField;
    const targetCell = dropTargetCell || selectedCell;
    if (!field || !targetCell) return;
    try {
      setFieldInsertError(null);
      await insertFieldAtCell(field, targetCell);
    } catch (error) {
      reportFieldInsertError(error);
    } finally {
      setDraggingField(null);
    }
  }, [draggingField, dropTargetCell, insertFieldAtCell, reportFieldInsertError, selectedCell]);

  const canInsertField = useCallback(() => Boolean(selectedCell), [selectedCell]);

  const handleFieldInsert = useCallback(
    async (sourceId: string, fieldId: string, label: string) => {
      if (!selectedCell) {
        return;
      }
      setFieldInsertError(null);
      try {
        await insertFieldAtCell({ sourceId, fieldId, label }, selectedCell);
      } catch (error) {
        reportFieldInsertError(error);
      }
    },
    [insertFieldAtCell, reportFieldInsertError, selectedCell],
  );

  const frozen = snapshot.activeSheet?.frozen;

  const currentCellAddr = selectedCell ? cellAddress(selectedCell.row, selectedCell.col) : '';
  const inspectorScopeData = useMemo(
    () => buildReportDesignerScopeData(designerCore, designerSnapshot, spreadsheetRuntimeSnapshot),
    [designerCore, designerSnapshot, spreadsheetRuntimeSnapshot],
  );

  const getCellMetadata = useCallback(
    (row: number, col: number) => {
      return designerCore.getMetadata({
        kind: 'cell',
        cell: { sheetId, address: cellAddress(row, col), row, col },
      });
    },
    [designerCore, sheetId],
  );

  return (
    <div className={cn('report-designer-demo h-full')}>
      <WorkbenchShell
        density="flush"
        header={
          <div data-slot="report-demo-header">
            {fieldInsertError ? (
              <div data-slot="report-demo-field-insert-error" role="alert" className="px-4 py-2 text-sm text-destructive">
                {fieldInsertError}
              </div>
            ) : null}
            <SpreadsheetToolbar
              selectedCell={selectedCell}
              cellAddress={currentCellAddr}
              cellValue={cellValue}
              frozen={!!frozen}
              hasSelection={!!selectedCell}
              currentCellStyle={currentCell?.style}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onCopy={handleCopy}
              onCut={handleCut}
              onPaste={handlePaste}
              onClear={handleClear}
              onStyleTool={handleStyleTool}
              onMerge={handleMerge}
              onUnmerge={handleUnmerge}
              onMergeCenter={handleMergeCenter}
              onFillDown={handleFillDown}
              onFillSeries={handleFillSeries}
              onInsertRow={handleInsertRow}
              onDeleteRow={handleDeleteRow}
              onInsertColumn={handleInsertColumn}
              onDeleteColumn={handleDeleteColumn}
              onFreeze={handleFreeze}
              onUnfreeze={handleUnfreeze}
              onCellValueChange={handleCellValueChange}
              showFindReplace={showFindReplace}
              onToggleFindReplace={() => setShowFindReplace((v) => !v)}
              findQuery={findQuery}
              onFindQueryChange={setFindQuery}
              replaceText={replaceText}
              onReplaceTextChange={setReplaceText}
              findResults={findResults}
              onFind={() => {}}
              onReplace={() => {}}
              onReplaceAll={() => {}}
               showCommentInput={showCommentInput}
               onToggleCommentInput={() => setShowCommentInput((v) => !v)}
               commentText={commentText}
               onCommentTextChange={() => undefined}
               onAddComment={handleAddComment}
               onDeleteComment={handleDeleteComment}
               hasComment={hasComment}
             />
          </div>
        }
        leftPanel={
          <div className="flex h-full min-h-0 flex-col text-foreground">
            <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-foreground">{t('flux.reportDesigner.fieldSources')}</div>
                <div className="text-sm text-muted-foreground">{fieldCount} {t('flux.reportDesigner.fields')}</div>
              </div>
              <div className="shrink-0 self-start">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setPaletteCollapsed(true)}
                  aria-label={t('flux.reportDesigner.collapseFieldPanel')}
                  data-testid="collapse-report-field-panel"
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-3">
              <ReportFieldPanel
                fieldSources={fieldSources}
                onFieldDragStart={(sourceId, fieldId, label) =>
                  setDraggingField({ sourceId, fieldId, label })
                }
                onFieldInsert={(sourceId, fieldId, label) => {
                  void handleFieldInsert(sourceId, fieldId, label);
                }}
                canInsertField={canInsertField}
              />
            </div>
          </div>
        }
        leftCollapsed={paletteCollapsed}
        onLeftToggle={() => setPaletteCollapsed((v) => !v)}
        leftLabel={t('flux.reportDesigner.expandFieldPanel')}
        leftResizable
        leftWidth={leftWidth}
        onLeftWidthChange={setLeftWidth}
        canvas={
          <div
            ref={gridRef}
            data-slot="report-designer-spreadsheet-canvas"
            className="flex flex-col h-full min-h-0"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              void handleFieldDrop(event);
            }}
            onMouseDown={(e) => {
              if (editingCell && (e.target as HTMLElement).tagName !== 'INPUT') {
                handleEditSave();
              }
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleFieldDrop();
              }
            }}
          >
            <SpreadsheetGrid
                snapshot={snapshot}
                bridge={spreadsheetBridge}
                rows={demoRows}
                cols={demoCols}
                columnWidths={columnWidths}
                rowHeights={rowHeights}
                selectedCell={selectedCell}
                selection={snapshot.selection}
                editingCell={editingCell}
                editValue={editValue}
                fillHandleState={fillHandleState}
                isInRange={isInRange}
                isFillPreview={isFillPreview}
                getSelectedRange={getSelectedRange}
                getMergeInfo={getMergeInfo}
                onCellClick={handleCellClick}
                onCellDoubleClick={handleCellDoubleClick}
                onCellMouseDown={handleCellMouseDown}
                onCellMouseEnter={handleCellMouseEnter}
                onSelectRow={handleSelectRow}
                onSelectColumn={handleSelectColumn}
                onSelectAll={handleSelectAll}
                onColumnResizeStart={handleColumnResizeStart}
                onRowResizeStart={handleRowResizeStart}
                onFillHandleMouseDown={handleFillHandleMouseDown}
                onFillHandleDoubleClick={handleFillHandleDoubleClick}
                onEditValueChange={handleEditValueChange}
                onEditSave={handleEditSave}
                onEditCancel={handleEditCancel}
                dropTargetCell={dropTargetCell}
                draggingField={draggingField}
                getCellMetadata={getCellMetadata}
                onFieldDragOver={handleFieldDragOver}
                onFieldDragLeave={handleFieldDragLeave}
              />
            <SheetTabBar
              sheets={snapshot.workbook.sheets}
              activeSheetId={snapshot.activeSheet?.id ?? ''}
              onSwitchSheet={(id) =>
                spreadsheetBridge.dispatch({ type: 'spreadsheet:setActiveSheet', sheetId: id })
              }
              onAddSheet={handleAddSheet}
              onRemoveSheet={handleRemoveSheet}
              onRenameSheet={handleRenameSheet}
              canRemoveSheet={snapshot.workbook.sheets.length > 1}
            />
          </div>
        }
        rightPanel={
          <div className="flex h-full min-h-0 flex-col text-foreground">
            <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
              <div className="shrink-0 self-start">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setInspectorCollapsed(true)}
                  aria-label={t('flux.reportDesigner.collapseInspector')}
                  data-testid="collapse-report-inspector"
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-foreground">{t('flux.reportDesigner.inspectorTitle')}</div>
                <div className="text-sm text-muted-foreground">{t('flux.reportDesigner.inspectorSubtitle')}</div>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-4">
              <SchemaRenderer
                schemaUrl="playground://report-designer/demo-inspector"
                schema={
                  {
                    type: 'report-inspector-shell',
                    title: t('flux.reportDesigner.inspectorTitle'),
                  } as any
                }
                registry={inspectorRegistry}
                env={inspectorEnv}
                formulaCompiler={inspectorFormulaCompiler}
                data={inspectorScopeData}
              />
            </div>
          </div>
        }
        rightCollapsed={inspectorCollapsed}
        onRightToggle={() => setInspectorCollapsed((v) => !v)}
        rightLabel={t('flux.reportDesigner.expandInspector')}
        rightResizable
        rightWidth={rightWidth}
        onRightWidthChange={setRightWidth}
      />
    </div>
  );
}

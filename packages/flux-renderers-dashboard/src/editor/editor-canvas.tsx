import React, { useEffect, useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { EditorCore } from '@nop-chaos/editor-core';
import { Button, cn } from '@nop-chaos/ui';
import { GripVertical, X } from 'lucide-react';
import { useFluxTranslation } from '@nop-chaos/flux-i18n';
import type { ResolvedPaletteItem } from '@nop-chaos/flux-react';
import type { DashboardDocument } from './dashboard-domain-adapter.js';
import { buildPalettePanel, resolvePanelDisplayName } from './editor-palette.js';
import type { DashboardPanelSchema } from '../schemas.js';
import { useCanvasWidth } from '../use-canvas-width.js';
import {
  dragPanel,
  panelToPixels,
  resizePanel,
  snapToGrid,
  type ResizeHandle,
} from '../layout-math.js';

export interface EditorCanvasProps {
  core: EditorCore<DashboardDocument, unknown>;
  selection: readonly string[];
  /** 生效目录（P4.1：addPanel 尺寸/显示名与 palette/inspector 同源）。 */
  palette: ResolvedPaletteItem[];
  cols: number;
  rowHeight: number;
  gap: number;
  height?: number;
  renderPanelContent: (panel: DashboardPanelSchema) => React.ReactNode;
}

const RESIZE_HANDLES: ResizeHandle[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

const HANDLE_POSITION: Record<ResizeHandle, string> = {
  n: 'top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize',
  s: 'bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 cursor-ns-resize',
  e: 'right-0 top-1/2 translate-x-1/2 -translate-y-1/2 cursor-ew-resize',
  w: 'left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize',
  ne: 'right-0 top-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize',
  nw: 'left-0 top-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize',
  se: 'right-0 bottom-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize',
  sw: 'left-0 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize',
};

/**
 * dashboard 编辑态画布（DOM pointer 拖拽 + resize 八向句柄 + 网格吸附 + 选中高亮）。
 *
 * 交互坐标全部经纯函数（dragPanel/resizePanel/snapToGrid/clamp）计算后写入 editor-core 会话：
 * pointerdown 开事务 → pointermove 逐帧 update（不入栈）→ pointerup endTransaction 单 undo 步。
 */
export function EditorCanvas({
  core,
  selection,
  palette,
  cols,
  rowHeight,
  gap,
  height,
  renderPanelContent,
}: EditorCanvasProps) {
  const { t } = useFluxTranslation();
  const { canvasRef, canvasElementRef, canvasWidth } = useCanvasWidth();
  const working = core.getState().working;
  const dragRef = useRef<{
    panelId: string;
    startClientX: number;
    startClientY: number;
    canvasRect: DOMRect;
    handle?: ResizeHandle;
  } | null>(null);
  const draggedRef = useRef(false);

  useEffect(() => {
    return () => {
      if (dragRef.current) {
        dragRef.current = null;
        draggedRef.current = false;
        core.endTransaction();
      }
    };
  }, [core]);

  const gridOptions = { cols, rowHeight, gap, canvasWidth, maxY: 30 };

  const canvasHeight = height ?? 600;

  const handleCanvasPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    draggedRef.current = true;
    const x = event.clientX - drag.canvasRect.left;
    const y = event.clientY - drag.canvasRect.top;
    if (drag.handle) {
      const dx = event.clientX - drag.startClientX;
      const dy = event.clientY - drag.startClientY;
      core.update((doc) => ({
        panels: resizePanel(doc.panels, drag.panelId, drag.handle as ResizeHandle, dx, dy, {
          ...gridOptions,
          minW: 1,
          minH: 1,
        }),
      }));
    } else {
      core.update((doc) => ({ panels: dragPanel(doc.panels, drag.panelId, x, y, gridOptions) }));
    }
  };

  const handleCanvasPointerUp = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    draggedRef.current = false;
    core.endTransaction();
  };

  const startDrag = (
    event: ReactPointerEvent<HTMLDivElement>,
    panelId: string,
    handle?: ResizeHandle,
  ) => {
    if (event.button === 2) return;
    event.preventDefault();
    event.stopPropagation();
    const canvas = canvasElementRef.current;
    if (!canvas) return;
    if (dragRef.current) {
      dragRef.current = null;
      draggedRef.current = false;
      core.endTransaction();
    }
    core.setSelection([panelId]);
    core.beginTransaction();
    dragRef.current = {
      panelId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      canvasRect: canvas.getBoundingClientRect(),
      handle,
    };
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // pointer capture may be unsupported in some test hosts
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target.isContentEditable) {
      return;
    }
    const sel = selection;
    if ((event.key === 'Delete' || event.key === 'Backspace') && sel.length > 0) {
      event.preventDefault();
      const removed = new Set(sel);
      core.update((doc) => ({ panels: doc.panels.filter((p) => !removed.has(p.id)) }));
      core.setSelection([]);
    } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault();
      core.undo();
    } else if (
      (event.metaKey || event.ctrlKey) &&
      (event.key.toLowerCase() === 'y' || (event.key.toLowerCase() === 'z' && event.shiftKey))
    ) {
      event.preventDefault();
      core.redo();
    } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'd') {
      event.preventDefault();
      duplicateSelected(core, sel);
    } else if (
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown') &&
      sel.length === 1
    ) {
      // 选中单面板方向键移动 1 格：经 dragPanel（snap + clamp 内建），core.update 单 undo 步。
      // defaultPrevented 防面板/画布体两层 onKeyDown 对同一事件双处理。
      if (event.defaultPrevented) return;
      event.preventDefault();
      moveSelectedByCells(core, sel[0], event.key, gridOptions);
    } else if (event.key === 'Escape') {
      core.setSelection([]);
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const type = event.dataTransfer.getData('application/x-dashboard-panel-type');
    if (!type) return;
    const canvas = canvasElementRef.current;
    if (!canvas) return;
    const { x, y } = clientToGrid(event.clientX, event.clientY, canvas, { cols, rowHeight, gap });
    const panel = buildPalettePanel(working, type, { x, y }, { cols }, palette);
    core.update((doc) => ({ panels: [...doc.panels, panel] }));
    core.setSelection([panel.id]);
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };

  return (
    <div
      ref={canvasRef}
      data-slot="dashboard-editor-canvas"
      className="relative h-full min-h-0 w-full touch-none overflow-auto bg-muted/30"
      style={{ minWidth: 320 }}
      onPointerMove={handleCanvasPointerMove}
      onPointerUp={handleCanvasPointerUp}
      onPointerCancel={handleCanvasPointerUp}
    >
      <div
        data-slot="dashboard-editor-canvas-body"
        role="region"
        aria-label={t('flux.dashboard.editor.canvasLabel')}
        className="relative focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        style={{ width: '100%', height: Math.max(canvasHeight, 120) }}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onPointerDown={() => {
          if (!draggedRef.current) core.setSelection([]);
        }}
      >
        {working.panels.map((panel) => {
          const rect = panelToPixels(panel, gridOptions);
          const selected = selection.includes(panel.id);
          return (
            <div
              key={panel.id}
              data-slot="dashboard-editor-panel"
              data-panel-id={panel.id}
              data-selected={selected ? 'true' : undefined}
              role="group"
              tabIndex={0}
              aria-label={t('flux.dashboard.editor.panelLabel', {
                name: resolvePanelDisplayName(panel, (key) => t(key), palette),
              })}
              className={cn(
                // P1-MA5.5-001 (plan 744): overflow-visible — overflow-hidden
                // clipped the resize handles (which extend past the panel edge
                // via translate), causing 6/8 handle dead zones.
                'group absolute flex min-h-0 flex-col rounded-xl border bg-card shadow-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                selected
                  ? 'border-primary ring-2 ring-primary/60'
                  : 'border-border hover:border-primary/50',
              )}
              style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
              onPointerDown={(event) => startDrag(event, panel.id)}
              onKeyDown={handleKeyDown}
            >
              {selected && (
                <>
                  <div
                    data-slot="dashboard-editor-panel-remove"
                    className="absolute right-1 top-1 z-10 flex opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t('flux.dashboard.editor.removePanel', {
                        name: resolvePanelDisplayName(panel, (key) => t(key), palette),
                      })}
                      className="rounded-full border border-border bg-background text-muted-foreground hover:text-destructive focus-visible:opacity-100"
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={(event) => {
                        event.stopPropagation();
                        core.update((doc) => ({
                          panels: doc.panels.filter((p) => p.id !== panel.id),
                        }));
                        core.setSelection([]);
                      }}
                    >
                      <X className="size-3" />
                    </Button>
                  </div>
                  <div
                    data-slot="dashboard-editor-panel-drag-icon"
                    className="pointer-events-none absolute left-1 top-1 z-10 text-muted-foreground"
                  >
                    <GripVertical className="size-3" />
                  </div>
                </>
              )}
              <div data-slot="dashboard-editor-panel-body" className="pointer-events-none min-h-0 flex-1 p-2 opacity-80">
                {renderPanelContent(panel)}
              </div>
              {panel.title !== undefined && panel.title !== '' && (
                <div
                  data-slot="dashboard-editor-panel-title"
                  className="pointer-events-none border-t border-border px-2 py-0.5 text-[0.65rem] text-muted-foreground"
                >
                  {panel.title}
                </div>
              )}
              {selected &&
                RESIZE_HANDLES.map((handle) => (
                  <div
                    key={handle}
                    data-slot="dashboard-editor-resize-handle"
                    data-handle={handle}
                    className={cn('absolute z-20 size-3 rounded-sm border border-border bg-background', HANDLE_POSITION[handle])}
                    onPointerDown={(event) => startDrag(event, panel.id, handle)}
                  />
                ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function duplicateSelected(
  core: EditorCore<DashboardDocument, unknown>,
  selection: readonly string[],
): void {
  if (selection.length === 0) return;
  const working = core.getState().working;
  const byId = new Map(working.panels.map((p) => [p.id, p]));
  const taken = new Set(working.panels.map((p) => p.id));
  const newPanels: DashboardPanelSchema[] = [];
  for (const id of selection) {
    const original = byId.get(id);
    if (!original) continue;
    let suffix = 1;
    let candidate = `${original.id}-copy-${suffix}`;
    while (taken.has(candidate)) {
      suffix += 1;
      candidate = `${original.id}-copy-${suffix}`;
    }
    taken.add(candidate);
    newPanels.push({ ...original, id: candidate, x: original.x + 1, y: original.y + 1 });
  }
  core.update((doc) => ({ panels: [...doc.panels, ...newPanels] }));
  core.setSelection(newPanels.map((p) => p.id));
}

/** 方向键移动选中面板 1 格：目标格坐标换算回像素（snapToGrid 精确落格），clamp 由 dragPanel 内建。 */
function moveSelectedByCells(
  core: EditorCore<DashboardDocument, unknown>,
  panelId: string,
  key: string,
  options: { cols: number; rowHeight: number; gap: number; canvasWidth: number; maxY: number },
): void {
  const target = core.getState().working.panels.find((p) => p.id === panelId);
  if (!target) return;
  const cellStride = (options.canvasWidth - (options.cols - 1) * options.gap) / options.cols + options.gap;
  const rowStride = options.rowHeight + options.gap;
  const dx = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
  const dy = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0;
  core.update((doc) => ({
    panels: dragPanel(doc.panels, panelId, (target.x + dx) * cellStride, (target.y + dy) * rowStride, options),
  }));
}

/** 从画布外（palette）落点网格坐标（供 palette drop 复用）。 */
export function clientToGrid(
  clientX: number,
  clientY: number,
  canvasElement: HTMLElement,
  options: { cols: number; rowHeight: number; gap: number },
): { x: number; y: number } {
  const rect = canvasElement.getBoundingClientRect();
  return snapToGrid(clientX - rect.left, clientY - rect.top, {
    ...options,
    canvasWidth: rect.width > 0 ? rect.width : 1200,
  });
}

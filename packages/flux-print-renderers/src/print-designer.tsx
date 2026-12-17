import { useFluxTranslation } from '@nop-chaos/flux-i18n';
import { Button, Input, cn, resolveLucideIcon } from '@nop-chaos/ui';
import type { PrintDiagnostic, PrintTemplateSchema } from '@nop-chaos/flux-print-core';
import React, { useRef, useState } from 'react';
import { PrintDesignerCanvas } from './print-designer-canvas.js';
import { PrintInspector } from './print-inspector.js';
import { PrintPalette } from './print-palette.js';
import { PrintPreview } from './print-preview.js';
import { createPrintEditorController, usePrintEditorSnapshot, type PrintEditorController } from './editor/use-print-editor.js';

export interface PrintDesignerProps {
  template: PrintTemplateSchema;
  onTemplateChange?: (template: PrintTemplateSchema, serialized: string) => void;
  className?: string;
}

const ChevronLeftIcon = resolveLucideIcon('chevron-left');
const ChevronRightIcon = resolveLucideIcon('chevron-right');

/**
 * 打印设计器壳（P2.4）：工具栏 + 组件面板 + 画布 + 属性面板 + 预览组合。
 * 受控入口：template 初值 + onTemplateChange（commit 后回调 working 与序列化产物）。
 */
export function PrintDesigner({ template, onTemplateChange, className }: PrintDesignerProps) {
  const { t } = useFluxTranslation();
  // StrictMode 双挂载会触发 effect 清理——editor-core dispose 不可恢复，故不在卸载时 dispose
  //（controller 随组件引用释放由 GC 回收；dispose 仅供测试显式调用）
  const [controller] = useState<PrintEditorController>(() =>
    createPrintEditorController({ template, onTemplateChange }),
  );

  const { state, zoom } = usePrintEditorSnapshot(controller);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [diagnostics, setDiagnostics] = useState<PrintDiagnostic[]>([]);
  const [paletteCollapsed, setPaletteCollapsed] = useState(false);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const errorCount = diagnostics.filter((diagnostic) => diagnostic.level === 'error').length;
  const shellRef = useRef<HTMLDivElement | null>(null);

  const isTypingTarget = (target: EventTarget | null): boolean => {
    const element = target as HTMLElement | null;
    if (!element) return false;
    const tag = element.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || element.isContentEditable;
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (isTypingTarget(event.target)) return;
    const meta = event.ctrlKey || event.metaKey;
    const key = event.key;
    if (meta && key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault();
      controller.undo();
      return;
    }
    if (meta && (key.toLowerCase() === 'y' || (key.toLowerCase() === 'z' && event.shiftKey))) {
      event.preventDefault();
      controller.redo();
      return;
    }
    if (meta && key.toLowerCase() === 'c') {
      controller.copy();
      return;
    }
    if (meta && key.toLowerCase() === 'v') {
      controller.paste();
      return;
    }
    if (meta && key.toLowerCase() === 'd') {
      event.preventDefault();
      controller.copy();
      controller.paste();
      return;
    }
    if (key === 'Delete' || key === 'Backspace') {
      event.preventDefault();
      controller.deleteSelected();
      return;
    }
    const step = event.shiftKey ? 0.1 : 1;
    const nudges: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const nudge = nudges[key];
    if (nudge) {
      event.preventDefault();
      controller.nudge(nudge[0], nudge[1]);
    }
  };

  const handleValidate = () => {
    setDiagnostics(controller.validate());
  };

  const locateDiagnostic = (diagnostic: PrintDiagnostic) => {
    if (!diagnostic.elementId) return;
    controller.setSelection([diagnostic.elementId]);
    const element = shellRef.current?.querySelector(
      `[data-element-id="${CSS.escape(diagnostic.elementId)}"]`,
    );
    if (element instanceof HTMLElement) {
      element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      element.focus();
    }
  };

  return (
    <div
      ref={shellRef}
      className={className}
      data-testid="print-designer"
      role="application"
      aria-roledescription="print designer"
      aria-label={t('flux.print.designer')}
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      <div className="nop-print-toolbar flex items-center gap-1 border-b border-border px-2 py-1" data-testid="print-toolbar">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t('flux.print.toolbar.undo')}
          disabled={!state.canUndo}
          onClick={() => controller.undo()}
        >
          {t('flux.print.toolbar.undo')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t('flux.print.toolbar.redo')}
          disabled={!state.canRedo}
          onClick={() => controller.redo()}
        >
          {t('flux.print.toolbar.redo')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t('flux.print.toolbar.zoomOut')}
          onClick={() => controller.setZoom(zoom - 0.1)}
        >
          −
        </Button>
        <Input
          aria-label="zoom"
          readOnly
          className="h-6 w-16 px-1 text-center text-xs"
          value={`${Math.round(zoom * 100)}%`}
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t('flux.print.toolbar.zoomIn')}
          onClick={() => controller.setZoom(zoom + 0.1)}
        >
          +
        </Button>
        <div className="flex-1" />
        <Button
          type="button"
          variant={errorCount > 0 ? 'destructive' : 'outline'}
          size="sm"
          aria-label={t('flux.print.toolbar.validate')}
          onClick={handleValidate}
          data-testid="print-validate"
        >
          {errorCount > 0
            ? t('flux.print.toolbar.invalidCount').replace('{{count}}', String(errorCount))
            : t('flux.print.toolbar.validate')}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={t('flux.print.toolbar.preview')}
          onClick={() => setPreviewOpen(true)}
        >
          {t('flux.print.toolbar.preview')}
        </Button>
      </div>
      {diagnostics.length > 0 ? (
        <div
          className="border-b border-border px-2 py-1"
          data-testid="print-diagnostics"
          role="region"
          aria-label={t('flux.print.diagnostics.title')}
        >
          <div className="text-xs font-medium text-muted-foreground">
            {t('flux.print.diagnostics.title')}
          </div>
          <ul className="m-0 list-none p-0">
            {diagnostics.map((diagnostic, index) => (
              <li key={`${diagnostic.code}-${diagnostic.elementId ?? index}`}>
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-xs hover:bg-muted disabled:cursor-default disabled:hover:bg-transparent"
                  data-testid="print-diagnostic-item"
                  data-diagnostic-level={diagnostic.level}
                  aria-label={
                    diagnostic.elementId ? t('flux.print.diagnostics.locate') : undefined
                  }
                  disabled={!diagnostic.elementId}
                  onClick={() => locateDiagnostic(diagnostic)}
                >
                  <span
                    className={
                      diagnostic.level === 'error'
                        ? 'font-medium text-destructive'
                        : 'font-medium text-warning'
                    }
                  >
                    {diagnostic.level === 'error'
                      ? t('flux.print.diagnostics.error')
                      : t('flux.print.diagnostics.warning')}
                  </span>
                  <span className="truncate">
                    {(() => {
                      const key = `flux.print.diagnostic.${diagnostic.code}`;
                      const translated = t(key, diagnostic.params as Record<string, unknown> | undefined);
                      return translated === key ? diagnostic.message : translated;
                    })()}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="flex" style={{ minHeight: 320 }}>
        <PrintPalette
          controller={controller}
          className={cn('w-32 shrink-0 border-r border-border', paletteCollapsed && 'hidden')}
        />
        <div className="flex flex-col items-center px-0.5 py-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t(paletteCollapsed ? 'flux.print.palette.expand' : 'flux.print.palette.collapse')}
            aria-expanded={!paletteCollapsed}
            data-testid="toggle-print-palette"
            onClick={() => setPaletteCollapsed((v) => !v)}
          >
            <ChevronRightIcon className={cn('w-4 h-4', !paletteCollapsed && 'rotate-180')} />
          </Button>
        </div>
        <div
          className="flex-1 overflow-auto bg-muted/40 p-6"
          role="region"
          aria-label={t('flux.print.canvasRegion')}
        >
          <PrintDesignerCanvas controller={controller} />
        </div>
        <div className="flex flex-col items-center px-0.5 py-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t(inspectorCollapsed ? 'flux.print.inspector.expand' : 'flux.print.inspector.collapse')}
            aria-expanded={!inspectorCollapsed}
            data-testid="toggle-print-inspector"
            onClick={() => setInspectorCollapsed((v) => !v)}
          >
            <ChevronLeftIcon className={cn('w-4 h-4', !inspectorCollapsed && 'rotate-180')} />
          </Button>
        </div>
        <PrintInspector
          controller={controller}
          className={cn('w-64 shrink-0 border-l border-border', inspectorCollapsed && 'hidden')}
        />
      </div>
      <PrintPreview controller={controller} open={previewOpen} onOpenChange={setPreviewOpen} />
    </div>
  );
}

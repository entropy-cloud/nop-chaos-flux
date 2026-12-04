import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createEmptyPrintTemplate,
  type PrintElementSchema,
  type PrintTemplateSchema,
} from '@nop-chaos/flux-print-core';
import React from 'react';
import { createPrintEditorController } from './editor/use-print-editor.js';
import { PRINT_ELEMENT_MIME, PrintPalette } from './print-palette.js';
import { PrintInspector } from './print-inspector.js';

function text(id: string, overrides: Partial<PrintElementSchema> = {}): PrintElementSchema {
  return {
    type: 'text',
    id,
    region: 'body',
    left: 0,
    top: 0,
    width: 40,
    height: 8,
    style: {},
    text: 'hello',
    ...overrides,
  } as PrintElementSchema;
}

function makeController(elements: PrintElementSchema[] = [], selection?: string[]) {
  const template: PrintTemplateSchema = { ...createEmptyPrintTemplate(), elements };
  return createPrintEditorController({ template, selection });
}

afterEach(() => cleanup());

describe('PrintPalette', () => {
  it('renders all nine element types', () => {
    const controller = makeController();
    render(<PrintPalette controller={controller} />);
    for (const type of ['text', 'image', 'table', 'barcode', 'qrcode', 'line', 'rect', 'pageNumber', 'printDate']) {
      expect(screen.getByText(TEXT_LABELS[type]!)).toBeTruthy();
    }
  });

  it('adds an element on click', () => {
    const controller = makeController();
    render(<PrintPalette controller={controller} />);
    fireEvent.click(screen.getByText(TEXT_LABELS.barcode!));
    expect(controller.getTemplate().elements).toHaveLength(1);
    expect(controller.getTemplate().elements[0]).toMatchObject({ type: 'barcode' });
  });

  it('writes the palette mime payload on dragstart', () => {
    const controller = makeController();
    const { container } = render(<PrintPalette controller={controller} />);
    const item = container.querySelector('[data-palette-type="qrcode"]')!;
    const dataTransfer = {
      data: new Map<string, string>(),
      setData(type: string, value: string) {
        this.data.set(type, value);
      },
      effectAllowed: '',
    };
    fireEvent.dragStart(item, { dataTransfer });
    expect(dataTransfer.data.get(PRINT_ELEMENT_MIME)).toBe('qrcode');
  });
});

describe('PrintInspector - template section', () => {
  it('edits page paper width and margins via the template section', () => {
    const controller = makeController();
    render(<PrintInspector controller={controller} />);
    const widthInput = screen.getByLabelText('纸宽 (mm)') as HTMLInputElement;
    fireEvent.change(widthInput, { target: { value: '180' } });
    expect(controller.getTemplate().page.paper.width).toBe(180);
  });

  it('renames the template', () => {
    const controller = makeController();
    render(<PrintInspector controller={controller} />);
    const nameInput = screen.getByLabelText('模板名称') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: '出库单' } });
    expect(controller.getTemplate().name).toBe('出库单');
  });
});

describe('PrintInspector - element sections', () => {
  it('shows none-selected hint when nothing selected', () => {
    const controller = makeController([text('a')]);
    render(<PrintInspector controller={controller} />);
    expect(screen.getByText('未选中元素，点击画布中的元素进行编辑')).toBeTruthy();
  });

  it('edits text content and bound field of the selected element', async () => {
    const controller = makeController([text('a')], ['a']);
    render(<PrintInspector controller={controller} />);
    fireEvent.change(screen.getByLabelText('文本内容'), { target: { value: '客户名称' } });
    await vi.waitFor(() => {
      expect(controller.getTemplate().elements[0]).toMatchObject({ text: '客户名称' });
    });
    fireEvent.change(screen.getByLabelText('绑定字段'), { target: { value: 'customerName' } });
    await vi.waitFor(() => {
      expect(controller.getTemplate().elements[0]).toMatchObject({ field: 'customerName' });
    });
  });

  it('changes region via select', async () => {
    const controller = makeController([text('a')], ['a']);
    render(<PrintInspector controller={controller} />);
    fireEvent.change(screen.getByLabelText('区域'), { target: { value: 'footer' } });
    await vi.waitFor(() => {
      expect(controller.getTemplate().elements[0]).toMatchObject({ region: 'footer' });
    });
  });

  it('edits style font size and text align', async () => {
    const controller = makeController([text('a')], ['a']);
    render(<PrintInspector controller={controller} />);
    fireEvent.change(screen.getByLabelText('字号'), { target: { value: '14' } });
    await vi.waitFor(() => {
      expect(controller.getTemplate().elements[0].style.fontSize).toBe(14);
    });
    fireEvent.change(screen.getByLabelText('对齐'), { target: { value: 'center' } });
    await vi.waitFor(() => {
      expect(controller.getTemplate().elements[0].style.textAlign).toBe('center');
    });
  });

  it('adds and removes table columns', async () => {
    const controller = makeController([{
      type: 'table', id: 'tb', region: 'body', left: 0, top: 0, width: 100, height: 50, style: {},
      source: '${orders}', columns: [{ label: '品名', field: 'name' }],
    } as PrintElementSchema], ['tb']);
    render(<PrintInspector controller={controller} />);
    fireEvent.click(screen.getByText('添加列'));
    await vi.waitFor(() => {
      expect((controller.getTemplate().elements[0] as { columns: unknown[] }).columns).toHaveLength(2);
    });
    fireEvent.click(screen.getAllByLabelText('移除列')[0]!);
    await vi.waitFor(() => {
      expect((controller.getTemplate().elements[0] as { columns: unknown[] }).columns).toHaveLength(1);
    });
  });

  it('undoes inspector edits through the session stack', async () => {
    const controller = makeController([text('a', { left: 0 })], ['a']);
    render(<PrintInspector controller={controller} />);
    fireEvent.change(screen.getByLabelText('X (mm)'), { target: { value: '9' } });
    await vi.waitFor(() => {
      expect(controller.getTemplate().elements[0].left).toBe(9);
    });
    controller.undo();
    expect(controller.getTemplate().elements[0].left).toBe(0);
  });

  it('coalesces a keystroke burst into one undo step (300ms window)', async () => {
    const controller = makeController([text('a', { left: 0 })], ['a']);
    render(<PrintInspector controller={controller} />);
    const undoDepthBefore = controller.getState().undoDepth;

    fireEvent.change(screen.getByLabelText('X (mm)'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('X (mm)'), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText('X (mm)'), { target: { value: '123' } });

    await vi.waitFor(() => {
      expect(controller.getTemplate().elements[0].left).toBe(123);
    });
    expect(controller.getState().undoDepth).toBe(undoDepthBefore + 1);

    controller.undo();
    expect(controller.getTemplate().elements[0].left).toBe(0);
  });
});

const TEXT_LABELS: Record<string, string> = {
  text: '文本',
  image: '图片',
  table: '表格',
  barcode: '条形码',
  qrcode: '二维码',
  line: '线条',
  rect: '矩形',
  pageNumber: '页码',
  printDate: '打印时间',
};

describe('paper preset and direction controls', () => {
  it('exposes a paperName preset select and applies the preset dimensions', () => {
    const controller = makeController();
    render(<PrintInspector controller={controller} />);
    expect(screen.getByLabelText('纸张')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('纸张'), { target: { value: 'a5' } });
    expect(controller.getTemplate().page.paperName).toBe('a5');
    expect(controller.getTemplate().page.paper.width).toBe(148);
    expect(controller.getTemplate().page.paper.height).toBe(210);
  });

  it('swaps width and height when direction changes', () => {
    const controller = makeController();
    render(<PrintInspector controller={controller} />);
    fireEvent.change(screen.getByLabelText('方向'), { target: { value: 'horizontal' } });
    const paper = controller.getTemplate().page.paper;
    expect(paper.direction).toBe('horizontal');
    expect(paper.width).toBe(297);
    expect(paper.height).toBe(210);
  });

  it('applies portrait-basis presets swapped when the paper is landscape', () => {
    const controller = makeController();
    render(<PrintInspector controller={controller} />);
    fireEvent.change(screen.getByLabelText('方向'), { target: { value: 'horizontal' } });
    fireEvent.change(screen.getByLabelText('纸张'), { target: { value: 'a4' } });
    const paper = controller.getTemplate().page.paper;
    expect(paper.width).toBe(297);
    expect(paper.height).toBe(210);
  });
});

describe('PrintInspector - draft flush on selection switch (arm6 P1-MA2.2-011)', () => {
  it('flushes a pending draft for element A when editing switches to element B', async () => {
    vi.useFakeTimers();
    try {
      const controller = makeController([text('a'), text('b')], ['a']);
      render(<PrintInspector controller={controller} />);
      // Edit element a — draft held for the 300ms window.
      fireEvent.change(screen.getByLabelText('文本内容'), { target: { value: '草稿A' } });
      // Switch selection to element b before the timer fires, then edit b —
      // the switch must flush a's pending draft instead of dropping it.
      controller.setSelection(['b']);
      // Let React flush the re-render for the new selection (fake timers
      // freeze React's scheduler, so tick manually).
      await vi.advanceTimersByTimeAsync(0);
      fireEvent.change(screen.getByLabelText('文本内容'), { target: { value: '草稿B' } });
      // The pending edit for 'a' must have landed synchronously on the switch.
      expect(controller.getTemplate().elements.find((el) => el.id === 'a')).toMatchObject({
        text: '草稿A',
      });
      await vi.advanceTimersByTimeAsync(400);
      expect(controller.getTemplate().elements.find((el) => el.id === 'b')).toMatchObject({
        text: '草稿B',
      });
      expect(controller.getTemplate().elements.find((el) => el.id === 'a')).toMatchObject({
        text: '草稿A',
      });
    } finally {
      vi.useRealTimers();
    }
  });
});

import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type {
  ActionSheetSchema,
  FloatingBubbleSchema,
  FloatingPanelSchema,
} from './schemas.js';
import { FloatingPanelRenderer } from './floating-panel.js';
import { FloatingBubbleRenderer } from './floating-bubble.js';
import { ActionSheetRenderer } from './action-sheet.js';
import { createMockRendererProps } from './test-support.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function touch(x: number, y: number) {
  return {
    touches: [{ clientX: x, clientY: y } as Touch],
    changedTouches: [{ clientX: x, clientY: y } as Touch],
  } as unknown as React.TouchEvent;
}

describe('FloatingPanelRenderer (plan 666 Phase 1)', () => {
  function renderPanel(options: { anchors?: number[]; defaultHeight?: number } = {}) {
    const onChange = vi.fn();
    const props = createMockRendererProps<FloatingPanelSchema>({
      schema: { type: 'floating-panel' },
      props: {
        anchors: options.anchors ?? [100, 300],
        defaultHeight: options.defaultHeight,
        testid: 'fp',
      },
      regions: { body: <div data-testid="fp-body">Content</div> },
      events: { onChange: onChange as never },
    });
    const view = render(<FloatingPanelRenderer {...props} />);
    return { view, onChange };
  }

  function panelOf(view: ReturnType<typeof render>) {
    return view.container.querySelector('[data-slot="floating-panel"]') as HTMLElement;
  }

  it('mounts at the snapped default height with anchor markers', () => {
    const { view } = renderPanel({ anchors: [100, 300], defaultHeight: 120 });
    const panel = panelOf(view);
    expect(panel.getAttribute('data-height')).toBe('100');
    expect(panel.getAttribute('data-anchor')).toBe('0');
    expect(panel.style.height).toBe('100px');
  });

  it('inline background 使用语义 --card 令牌与不透明兜底（P1-MA3.4-003 & ux-u6 族 A-3）', () => {
    const source = readFileSync(join(import.meta.dirname, 'floating-panel.tsx'), 'utf8');
    expect(source).toContain("background: 'var(--nop-floating-panel-bg, hsl(var(--card, 0 0% 100%)))'");
    expect(source).toContain("color: 'var(--nop-floating-panel-fg, hsl(var(--card-foreground, 222 84% 5%)))'");
  });

  it('stable chrome (bottom placement / top radius) is tokenized, not literal inline (audit C1)', () => {
    const source = readFileSync(join(import.meta.dirname, 'floating-panel.tsx'), 'utf8');
    // Hosts/page skins override placement and corner radius through the
    // variables; the inline write consumes them so stylesheet rules can win
    // without !important.
    expect(source).toContain("bottom: 'var(--nop-floating-panel-bottom, 0px)'");
    expect(source).toContain("borderTopLeftRadius: 'var(--nop-floating-panel-radius, 16px)'");
    expect(source).toContain("borderTopRightRadius: 'var(--nop-floating-panel-radius, 16px)'");
    // The retired literal writes must stay retired (they were the root cause
    // of the replication.css inline-winner !important flags).
    expect(source).not.toContain('borderTopLeftRadius: 16');
    expect(source).not.toContain('bottom: 0,');
  });

  it('handle button cycles anchors on click for single-pointer/keyboard accessibility (P1-MA3.4-003)', async () => {
    const { view, onChange } = renderPanel({ anchors: [100, 300], defaultHeight: 100 });
    const panel = panelOf(view);
    const handle = view.container.querySelector('button[data-slot="floating-panel-handle"]') as HTMLButtonElement;
    expect(handle).not.toBeNull();
    expect(handle.getAttribute('aria-label')).toBeTruthy();

    fireEvent.click(handle);
    await waitFor(() => expect(panel.getAttribute('data-height')).toBe('300'));
    expect(panel.getAttribute('data-anchor')).toBe('1');
    expect(onChange).toHaveBeenCalledTimes(1);

    fireEvent.click(handle);
    await waitFor(() => expect(panel.getAttribute('data-height')).toBe('100'));
    expect(panel.getAttribute('data-anchor')).toBe('0');
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('cancels active momentum rAF on unmount without dispatching onChange (P1-MA1.2-009)', () => {
    let nextHandle = 0;
    const queue = new Map<number, FrameRequestCallback>();
    const cancelSpy = vi.fn((handle: number) => {
      queue.delete(handle);
    });
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      const handle = ++nextHandle;
      queue.set(handle, cb);
      return handle;
    });
    vi.stubGlobal('cancelAnimationFrame', cancelSpy);
    try {
      const { view, onChange } = renderPanel({ anchors: [100, 300], defaultHeight: 100 });
      const panel = panelOf(view);
      fireEvent.touchStart(panel, touch(100, 400));
      fireEvent.touchMove(panel, touch(100, 250));
      fireEvent.touchEnd(panel, touch(100, 250));
      expect(queue.size).toBeGreaterThan(0);

      view.unmount();
      expect(cancelSpy).toHaveBeenCalled();
      expect(queue.size).toBe(0);
      expect(onChange).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('drag up grows the panel and release snaps to the nearest anchor', async () => {
    const { view, onChange } = renderPanel({ anchors: [100, 300], defaultHeight: 100 });
    const panel = panelOf(view);
    fireEvent.touchStart(panel, touch(100, 400));
    fireEvent.touchMove(panel, touch(100, 250)); // finger up 150 → height 250
    // mid-drag only the inline style moves; data-height follows at settle
    expect(panel.style.height).toBe('250px');
    fireEvent.touchEnd(panel, touch(100, 250));
    // data-anchor commits at settle; data-height/onChange dispatch after the
    // 240ms snap animation completes
    await waitFor(() => expect(panel.getAttribute('data-height')).toBe('300'));
    expect(panel.getAttribute('data-anchor')).toBe('1');
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    const payload = onChange.mock.calls[0][0] as { type: string; index: number; height: number };
    expect(payload.type).toBe('anchor');
    expect(payload.index).toBe(1);
    expect(payload.height).toBe(300);
  });

  it('arbitration: below the top anchor the panel owns vertical drags (no content scroll)', () => {
    const { view } = renderPanel({ anchors: [100, 300], defaultHeight: 100 });
    const panel = panelOf(view);
    const preventDefault = vi.spyOn(Event.prototype, 'preventDefault');
    fireEvent.touchStart(panel, touch(100, 400));
    fireEvent.touchMove(panel, touch(100, 380));
    expect(preventDefault).toHaveBeenCalled();
    preventDefault.mockRestore();
  });
});

describe('FloatingBubbleRenderer (plan 666 Phase 2)', () => {
  function renderBubble(options: { initialX?: number; initialY?: number } = {}) {
    const onClick = vi.fn();
    const props = createMockRendererProps<FloatingBubbleSchema>({
      schema: { type: 'floating-bubble' },
      props: { initialX: options.initialX ?? 900, initialY: options.initialY ?? 700, testid: 'fb' },
      events: { onClick: onClick as never },
    });
    const view = render(<FloatingBubbleRenderer {...props} />);
    return { view, onClick };
  }

  function bubbleOf(view: ReturnType<typeof render>) {
    return view.container.querySelector('[data-slot="floating-bubble"]') as HTMLElement;
  }

  // 2026-12-16 audit andon-B5-01: the inline style previously read
  // `var(--nop-floating-bubble-bg)` with no fallback and the token is defined
  // by no theme block, so the declaration was invalid at computed-value time
  // and the bubble rendered transparent in both themes. jsdom drops var()
  // declarations from its CSSOM (they never reach the style attribute), so
  // the guard is source-level; the runtime computed value is asserted by the
  // real-browser recheck probes (analysis 2026-12-16-uiux-audit).
  it('carries resolved color fallbacks in the inline style (P-1 guard)', () => {
    const source = readFileSync(join(import.meta.dirname, 'floating-bubble.tsx'), 'utf8');
    expect(source).toContain("'var(--nop-floating-bubble-bg, #3b82f6)'");
    expect(source).toContain("'var(--nop-floating-bubble-fg, #ffffff)'");
  });

  it('exposes button semantics with an accessible label when onClick is bound', () => {
    const { view, onClick } = renderBubble();
    const bubble = bubbleOf(view);
    expect(bubble.getAttribute('role')).toBe('button');
    expect(bubble.getAttribute('tabindex')).toBe('0');
    expect(bubble.getAttribute('aria-label')).toBe('快捷动作');
    fireEvent.keyDown(bubble, { key: 'Enter' });
    expect(onClick).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(bubble, { key: 'Escape' });
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('honors a schema ariaLabel over the i18n default and stays inert without onClick', () => {
    const props = createMockRendererProps<FloatingBubbleSchema>({
      schema: { type: 'floating-bubble' },
      props: { initialX: 900, initialY: 700, testid: 'fb', ariaLabel: '发起快捷动作' },
      events: { onClick: vi.fn() as never },
    });
    const view = render(<FloatingBubbleRenderer {...props} />);
    const bubble = bubbleOf(view);
    expect(bubble.getAttribute('aria-label')).toBe('发起快捷动作');
  });

  it('renders no button semantics without a bound onClick', () => {
    const props = createMockRendererProps<FloatingBubbleSchema>({
      schema: { type: 'floating-bubble' },
      props: { initialX: 900, initialY: 700, testid: 'fb' },
    });
    const view = render(<FloatingBubbleRenderer {...props} />);
    const bubble = bubbleOf(view);
    expect(bubble.getAttribute('role')).toBeNull();
    expect(bubble.getAttribute('tabindex')).toBeNull();
  });

  it('sub-threshold tap dispatches click without a magnet animation', () => {
    const { view, onClick } = renderBubble({ initialX: 900, initialY: 700 });
    const bubble = bubbleOf(view);
    fireEvent.touchStart(bubble, touch(920, 720));
    fireEvent.touchEnd(bubble, touch(921, 721));
    expect(onClick).toHaveBeenCalledTimes(1);
    const payload = onClick.mock.calls[0][0] as { type: string };
    expect(payload.type).toBe('click');
  });

  it('drag over 6px does not dispatch click (negative assertion)', () => {
    const { view, onClick } = renderBubble({ initialX: 900, initialY: 700 });
    const bubble = bubbleOf(view);
    fireEvent.touchStart(bubble, touch(920, 720));
    fireEvent.touchMove(bubble, touch(990, 720));
    fireEvent.touchEnd(bubble, touch(990, 720));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('drag release magnetizes to the nearest edge', async () => {
    const { view } = renderBubble({ initialX: 900, initialY: 700 });
    const bubble = bubbleOf(view);
    fireEvent.touchStart(bubble, touch(870, 720));
    fireEvent.touchMove(bubble, touch(900, 720));
    fireEvent.touchEnd(bubble, touch(900, 720));
    // near the right edge → snaps to maxX (window.innerWidth - 48)
    await waitFor(() => {
      const x = parseFloat(bubble.style.transform.match(/translate\((-?\d+(\.\d+)?)px/)?.[1] ?? '0');
      expect(x).toBeGreaterThan(800);
    });
  });

  it('over-drag beyond the left bound is rubberband-resisted (visual damping)', () => {
    const { view } = renderBubble({ initialX: 10, initialY: 700 });
    const bubble = bubbleOf(view);
    // 100px drag past the left edge: raw x would be -100+10-... clamped visual
    // x = -rubberband(90, 48, 0.15) ≈ -21.5, well short of the raw -90
    fireEvent.touchStart(bubble, touch(100, 700));
    fireEvent.touchMove(bubble, touch(10, 700));
    const x = parseFloat(bubble.style.transform.match(/translate\((-?\d+(\.\d+)?)px/)?.[1] ?? '0');
    expect(x).toBeLessThan(0);
    expect(x).toBeGreaterThan(-60);
  });

  it('drag release magnetizes to the nearest edge (legacy duplicate slot)', async () => {
    const { view } = renderBubble({ initialX: 850, initialY: 700 });
    const bubble = bubbleOf(view);
    fireEvent.touchStart(bubble, touch(870, 720));
    fireEvent.touchMove(bubble, touch(900, 720));
    fireEvent.touchEnd(bubble, touch(900, 720));
    // near the right edge → snaps to maxX (window.innerWidth - 48)
    await waitFor(() => {
      const x = parseFloat(bubble.style.transform.match(/translate\((-?\d+(\.\d+)?)px/)?.[1] ?? '0');
      expect(x).toBeGreaterThan(800);
    });
  });

  it('touchcancel on a sub-threshold touch does not fire onClick (P1-MA1.2-009)', () => {
    const { view, onClick } = renderBubble({ initialX: 900, initialY: 700 });
    const bubble = bubbleOf(view);
    fireEvent.touchStart(bubble, touch(920, 720));
    fireEvent.touchCancel(bubble, touch(921, 721));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('keeps x === 0 on re-render after snapping to the left edge when initialX/initialY are omitted (P1-MA1.2-009)', async () => {
    const makeProps = () =>
      createMockRendererProps<FloatingBubbleSchema>({
        schema: { type: 'floating-bubble' },
        props: { testid: 'fb-left' },
      });
    const view = render(<FloatingBubbleRenderer {...makeProps()} />);
    const bubble = bubbleOf(view);

    // Drag to near the left edge so magnetic snap commits x = 0.
    fireEvent.touchStart(bubble, touch(300, 300));
    fireEvent.touchMove(bubble, touch(-500, 300));
    fireEvent.touchEnd(bubble, touch(-500, 300));
    await waitFor(() => {
      const x = parseFloat(bubble.style.transform.match(/translate\((-?\d+(\.\d+)?)px/)?.[1] ?? '999');
      expect(x).toBe(0);
    });

    // Re-render with a fresh slotProps object reference: x must stay 0 (not jump to maxX).
    view.rerender(<FloatingBubbleRenderer {...makeProps()} />);
    const xAfterRerender = parseFloat(
      bubble.style.transform.match(/translate\((-?\d+(\.\d+)?)px/)?.[1] ?? '999',
    );
    expect(xAfterRerender).toBe(0);
  });

  it('cancels active momentum rAF on unmount (P1-MA1.2-009)', () => {
    let nextHandle = 0;
    const queue = new Map<number, FrameRequestCallback>();
    const cancelSpy = vi.fn((handle: number) => {
      queue.delete(handle);
    });
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      const handle = ++nextHandle;
      queue.set(handle, cb);
      return handle;
    });
    vi.stubGlobal('cancelAnimationFrame', cancelSpy);
    try {
      const { view } = renderBubble({ initialX: 850, initialY: 700 });
      const bubble = bubbleOf(view);
      fireEvent.touchStart(bubble, touch(870, 720));
      fireEvent.touchMove(bubble, touch(900, 720));
      fireEvent.touchEnd(bubble, touch(900, 720));
      expect(queue.size).toBeGreaterThan(0);

      view.unmount();
      expect(cancelSpy).toHaveBeenCalled();
      expect(queue.size).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('ActionSheetRenderer (plan 666 Phase 4)', () => {
  function renderSheet(options: { display?: 'list' | 'grid' } = {}) {
    const onSelect = vi.fn();
    const onCancel = vi.fn();
    const props = createMockRendererProps<ActionSheetSchema>({
      schema: { type: 'action-sheet' },
      props: {
        triggerText: '打开操作',
        title: '操作',
        display: options.display,
        items: [
          { label: '分享', value: 'share' },
          { label: '删除', value: 'delete', disabled: true },
        ],
        testid: 'as',
      },
      meta: { testid: 'as' },
      events: { onSelect: onSelect as never, onCancel: onCancel as never },
    });
    const view = render(<ActionSheetRenderer {...props} />);
    return { view, onSelect, onCancel };
  }

  it('opens on trigger and renders list items with disabled marking', async () => {
    const { view } = renderSheet();
    fireEvent.click(view.getByTestId('as-trigger'));
    await waitFor(() =>
      expect(view.container.querySelector('[data-slot="action-sheet-popup"]')).not.toBeNull(),
    );
    const items = view.container.querySelectorAll('[data-slot="action-sheet-item"]');
    expect(items).toHaveLength(2);
    expect(items[1].getAttribute('data-disabled')).toBe('true');
  });

  it('enabled item tap dispatches select payload and closes; disabled does not', async () => {
    const { view, onSelect, onCancel } = renderSheet();
    fireEvent.click(view.getByTestId('as-trigger'));
    await waitFor(() =>
      expect(view.container.querySelector('[data-slot="action-sheet-popup"]')).not.toBeNull(),
    );
    const items = view.container.querySelectorAll('[data-slot="action-sheet-item"]');
    fireEvent.click(items[1]); // disabled
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(items[0]);
    await waitFor(() => expect(onSelect).toHaveBeenCalledTimes(1));
    const payload = onSelect.mock.calls[0][0] as { type: string; index: number; value: string; label: string };
    expect(payload).toEqual({ type: 'select', index: 0, value: 'share', label: '分享' });
    expect(view.container.querySelector('[data-slot="action-sheet-popup"]')).toBeNull();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('mask click dispatches cancel and closes', async () => {
    const { view, onCancel } = renderSheet();
    fireEvent.click(view.getByTestId('as-trigger'));
    await waitFor(() =>
      expect(view.container.querySelector('[data-slot="action-sheet-popup"]')).not.toBeNull(),
    );
    fireEvent.click(view.container.querySelector('[data-slot="action-sheet-mask"]') as HTMLElement);
    await waitFor(() => expect(onCancel).toHaveBeenCalledTimes(1));
    expect(view.container.querySelector('[data-slot="action-sheet-popup"]')).toBeNull();
  });

  it('grid display renders the grid container', async () => {
    const { view } = renderSheet({ display: 'grid' });
    fireEvent.click(view.getByTestId('as-trigger'));
    await waitFor(() =>
      expect(view.container.querySelector('[data-slot="action-sheet-items-grid"]')).not.toBeNull(),
    );
  });
});

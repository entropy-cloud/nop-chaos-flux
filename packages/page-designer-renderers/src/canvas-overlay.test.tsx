/**
 * 覆盖层测试（S1 §5.2）：选择/hover/DropHint 视觉投影、预览态隐藏。
 * 矩形通过 patch `getBoundingClientRect` 注入（happy-dom 无真实几何）。
 */

import { Profiler } from 'react';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanvasOverlay } from './canvas-overlay.js';
import type { DesignerDropHint } from './types.js';

afterEach(cleanup);

const RECTS = new Map<string, { left: number; top: number; width: number; height: number }>([
  ['psid-page', { left: 0, top: 0, width: 800, height: 600 }],
  ['psid-text', { left: 20, top: 20, width: 120, height: 32 }],
  ['psid-container', { left: 20, top: 80, width: 0, height: 0 }],
]);

function mountOverlay(
  props: Partial<Parameters<typeof CanvasOverlay>[0]> & {
    nodeAttrs?: Record<string, Record<string, string>>;
  } = {},
) {
  const { nodeAttrs, ...overlayProps } = props;
  const root = document.createElement('div');
  for (const [sid] of RECTS) {
    const child = document.createElement('div');
    child.setAttribute('data-psid', sid);
    for (const [key, value] of Object.entries(nodeAttrs?.[sid] ?? {})) {
      child.setAttribute(key, value);
    }
    root.appendChild(child);
  }
  document.body.appendChild(root);
  const rectSpy = vi
    .spyOn(Element.prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: Element) {
      const sid = (this as HTMLElement).getAttribute?.('data-psid');
      const rect = sid ? RECTS.get(sid) : undefined;
      return {
        x: rect?.left ?? 0,
        y: rect?.top ?? 0,
        width: rect?.width ?? 0,
        height: rect?.height ?? 0,
        top: rect?.top ?? 0,
        left: rect?.left ?? 0,
        right: (rect?.left ?? 0) + (rect?.width ?? 0),
        bottom: (rect?.top ?? 0) + (rect?.height ?? 0),
        toJSON: () => ({}),
      } as DOMRect;
    });
  const ref = { current: root };
  const view = render(
    <CanvasOverlay
      rootRef={ref}
      selection={['psid-text']}
      hoverNodeId={null}
      dropHint={null}
      visible
      {...overlayProps}
    />,
  );
  return { view, rectSpy };
}

describe('CanvasOverlay', () => {
  it('renders selection box anchored to the node rect', async () => {
    mountOverlay();
    await waitFor(() => expect(document.querySelector('[data-page-designer-box="selection"]')).toBeTruthy());
    const box = document.querySelector('[data-page-designer-box="selection"]');
    expect(box).toBeTruthy();
    expect(box!.getAttribute('style')).toContain('width: 120px');
  });

  it('derives the selection frame identity from the target anchor (sid fallback)', async () => {
    mountOverlay();
    await waitFor(() => expect(document.getElementById('nop-frame-psid-text')).toBeTruthy());
    const frame = document.getElementById('nop-frame-psid-text')!;
    expect(frame.getAttribute('data-frame-for')).toBe('psid-text');
    expect(frame.getAttribute('data-page-designer-box')).toBe('selection');
  });

  it('prefers data-cid over the sid for the frame identity when present', async () => {
    mountOverlay({ nodeAttrs: { 'psid-text': { 'data-cid': 'cid-42' } } });
    await waitFor(() => expect(document.getElementById('nop-frame-cid-42')).toBeTruthy());
    expect(document.getElementById('nop-frame-psid-text')).toBeNull();
    expect(document.getElementById('nop-frame-cid-42')!.getAttribute('data-frame-for')).toBe('cid-42');
  });

  it('never renders frame identity on hover chrome', async () => {
    mountOverlay({ hoverNodeId: 'psid-page' });
    await waitFor(() => expect(document.querySelector('[data-page-designer-box="hover"]')).toBeTruthy());
    expect(document.querySelector('[data-page-designer-box="hover"]')!.getAttribute('data-frame-for')).toBeNull();
  });

  it('renders hover box for non-selected hover node', async () => {
    mountOverlay({ hoverNodeId: 'psid-page' });
    await waitFor(() => expect(document.querySelector('[data-page-designer-box="hover"]')).toBeTruthy());
    expect(document.querySelector('[data-page-designer-box="hover"]')).toBeTruthy();
    expect(document.querySelector('[data-page-designer-box="selection"]')).toBeTruthy();
  });

  it('skips hover box when the hovered node is also selected', () => {
    mountOverlay({ hoverNodeId: 'psid-text' });
    expect(document.querySelector('[data-page-designer-box="hover"]')).toBeNull();
  });

  it('renders inside drop hint on the parent box', async () => {
    mountOverlay({ dropHint: { kind: 'inside', parentId: 'psid-page', regionKey: 'body', index: 0 } as DesignerDropHint });
    const hint = await waitFor(() => {
      const element = document.querySelector('[data-drop-hint="inside"]');
      expect(element).toBeTruthy();
      return element!;
    });
    expect(hint!.getAttribute('style')).toContain('dashed');
  });

  it('renders before/after insertion bars', async () => {
    mountOverlay({
      dropHint: { kind: 'after', parentId: 'psid-page', regionKey: 'body', index: 1 } as DesignerDropHint,
    });
    const bar = await waitFor(() => {
      const element = document.querySelector('[data-drop-hint="after"]');
      expect(element).toBeTruthy();
      return element!;
    });
    expect(bar!.getAttribute('style')).toContain('height: 4px');
  });

  // arm6 P1-MA1.5-009: sibling before/after bars anchor to the hovered
  // sibling's rect (anchorSid), not the parent container's outer edges.
  it('anchors sibling insertion bars to the anchorSid sibling rect', async () => {
    mountOverlay({
      dropHint: {
        kind: 'after',
        parentId: 'psid-page',
        anchorSid: 'psid-text',
        regionKey: 'body',
        index: 1,
      } as DesignerDropHint,
    });
    const bar = await waitFor(() => {
      const element = document.querySelector('[data-drop-hint="after"]');
      expect(element).toBeTruthy();
      return element!;
    });
    const style = bar!.getAttribute('style') ?? '';
    // psid-text rect: top 20, height 32 → after-bar at 20 + 32 - 2 = 50.
    expect(style).toContain('top: 50px');
    // Anchored to the sibling width (120), not the page container (800).
    expect(style).toContain('width: 120px');
  });

  it('renders placeholder box with type label for empty containers (ux-r5)', async () => {
    const root = document.createElement('div');
    for (const [sid] of RECTS) {
      const child = document.createElement('div');
      child.setAttribute('data-psid', sid);
      if (sid === 'psid-container') child.setAttribute('data-pd-empty-label', 'container');
      root.appendChild(child);
    }
    document.body.appendChild(root);
    const rectSpy = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        const sid = (this as HTMLElement).getAttribute?.('data-psid');
        const rect = sid ? RECTS.get(sid) : undefined;
        return {
          x: rect?.left ?? 0,
          y: rect?.top ?? 0,
          width: rect?.width ?? 0,
          height: rect?.height ?? 0,
          top: rect?.top ?? 0,
          left: rect?.left ?? 0,
          right: (rect?.left ?? 0) + (rect?.width ?? 0),
          bottom: (rect?.top ?? 0) + (rect?.height ?? 0),
          toJSON: () => ({}),
        } as DOMRect;
      });
    const view = render(
      <CanvasOverlay
        rootRef={{ current: root }}
        selection={[]}
        hoverNodeId={null}
        dropHint={null}
        emptyContainers={[{ sid: 'psid-container', type: 'container' }]}
        visible
      />,
    );
    await waitFor(() => expect(document.querySelector('[data-page-designer-box="placeholder"]')).toBeTruthy());
    const box = document.querySelector('[data-page-designer-box="placeholder"]')!;
    // 0 尺寸锚点合成最小可视盒
    expect(box.getAttribute('style')).toContain('width: 160px');
    expect(box.getAttribute('style')).toContain('height: 44px');
    expect(box.textContent).toContain('container');
    view.unmount();
    rectSpy.mockRestore();
  });

  it('renders root-fallback cue instead of whole-page inside outline (ux-r5)', async () => {
    mountOverlay({
      dropHint: {
        kind: 'inside',
        parentId: 'psid-page',
        regionKey: 'body',
        index: 0,
        viaRootFallback: true,
      } as DesignerDropHint,
    });
    await waitFor(() => expect(document.querySelector('[data-drop-hint="root-fallback"]')).toBeTruthy());
    expect(document.querySelector('[data-drop-hint="inside"]')).toBeNull();
  });

  it('renders full-canvas rejection state for invalid hints', () => {
    mountOverlay({ dropHint: { kind: 'invalid' } });
    expect(document.querySelector('[data-drop-hint="invalid"]')).toBeTruthy();
  });

  it('renders hidden shell when not visible (preview mode)', () => {
    const { view } = mountOverlay({ visible: false });
    const overlay = view.container.querySelector('[data-page-designer-overlay]')!;
    expect(overlay.getAttribute('style')).toContain('none');
    expect(document.querySelector('[data-page-designer-box="selection"]')).toBeNull();
  });

  it('includes root.scrollLeft and root.scrollTop in selection and placeholder coordinates (P1-MA1.5-007)', async () => {
    const root = document.createElement('div');
    Object.defineProperty(root, 'scrollLeft', { value: 40, configurable: true });
    Object.defineProperty(root, 'scrollTop', { value: 120, configurable: true });
    for (const [sid] of RECTS) {
      const child = document.createElement('div');
      child.setAttribute('data-psid', sid);
      root.appendChild(child);
    }
    document.body.appendChild(root);
    const rectSpy = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        const sid = (this as HTMLElement).getAttribute?.('data-psid');
        const rect = sid ? RECTS.get(sid) : { left: 10, top: 15, width: 800, height: 600 };
        return {
          x: rect?.left ?? 0,
          y: rect?.top ?? 0,
          width: rect?.width ?? 0,
          height: rect?.height ?? 0,
          top: rect?.top ?? 0,
          left: rect?.left ?? 0,
          right: (rect?.left ?? 0) + (rect?.width ?? 0),
          bottom: (rect?.top ?? 0) + (rect?.height ?? 0),
          toJSON: () => ({}),
        } as DOMRect;
      });
    try {
      const view = render(
        <CanvasOverlay
          rootRef={{ current: root }}
          selection={['psid-text']}
          hoverNodeId={null}
          dropHint={null}
          emptyContainers={[{ sid: 'psid-container', type: 'container' }]}
          visible
        />,
      );
      await waitFor(() => expect(document.querySelector('[data-page-designer-box="selection"]')).toBeTruthy());
      const selectionBox = document.querySelector('[data-page-designer-box="selection"]')!;
      // left = 20 - 10 + 40 = 50, top = 20 - 15 + 120 = 125
      expect(selectionBox.getAttribute('style')).toContain('left: 50px');
      expect(selectionBox.getAttribute('style')).toContain('top: 125px');

      const placeholderBox = document.querySelector('[data-page-designer-box="placeholder"]')!;
      // left = 20 - 10 + 40 = 50, top = 80 - 15 + 120 = 185
      expect(placeholderBox.getAttribute('style')).toContain('left: 50px');
      expect(placeholderBox.getAttribute('style')).toContain('top: 185px');
      view.unmount();
    } finally {
      rectSpy.mockRestore();
      root.remove();
    }
  });

  it('does not re-render continuously across idle rAF ticks when rects are unchanged (P1-MA1.5-007)', async () => {
    const callbacks: FrameRequestCallback[] = [];
    let rafId = 0;
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      callbacks.push(cb);
      rafId += 1;
      return rafId;
    });
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    const root = document.createElement('div');
    const child = document.createElement('div');
    child.setAttribute('data-psid', 'psid-text');
    root.appendChild(child);
    document.body.appendChild(root);

    const rectSpy = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        const sid = (this as HTMLElement).getAttribute?.('data-psid');
        const rect = sid ? RECTS.get(sid) : { left: 0, top: 0, width: 800, height: 600 };
        return {
          x: rect?.left ?? 0,
          y: rect?.top ?? 0,
          width: rect?.width ?? 0,
          height: rect?.height ?? 0,
          top: rect?.top ?? 0,
          left: rect?.left ?? 0,
          right: (rect?.left ?? 0) + (rect?.width ?? 0),
          bottom: (rect?.top ?? 0) + (rect?.height ?? 0),
          toJSON: () => ({}),
        } as DOMRect;
      });

    const onRender = vi.fn();

    try {
      const view = render(
        <Profiler id="canvas-overlay" onRender={onRender}>
          <CanvasOverlay
            rootRef={{ current: root }}
            selection={['psid-text']}
            hoverNodeId={null}
            dropHint={null}
            visible
          />
        </Profiler>,
      );

      // Flush first tick: initial measurement updates state inside CanvasOverlay
      act(() => {
        callbacks.shift()?.(16);
      });
      await waitFor(() => expect(document.querySelector('[data-page-designer-box="selection"]')).toBeTruthy());
      const renderCountAfterMeasure = onRender.mock.calls.length;

      // Subsequent identical frames must NOT trigger re-renders of CanvasOverlay
      for (let i = 0; i < 10; i += 1) {
        act(() => {
          callbacks.shift()?.(32 + i * 16);
        });
      }
      expect(onRender.mock.calls.length).toBe(renderCountAfterMeasure);
      view.unmount();
    } finally {
      rafSpy.mockRestore();
      cancelSpy.mockRestore();
      rectSpy.mockRestore();
      root.remove();
    }
  });
});

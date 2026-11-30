import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ScrollArea as ScrollAreaPrimitive } from '@base-ui/react/scroll-area';

import { ScrollArea, ScrollBar } from './scroll-area.js';

// happy-dom lacks Element.getAnimations (Base UI ScrollArea animation probe).
Element.prototype.getAnimations ??= () => [];

describe('ScrollArea / ScrollBar design contract', () => {
  it('preserves flex height chain and overscroll containment on root and viewport', () => {
    const { container } = render(
      <ScrollArea className="max-h-60">
        <div>content</div>
      </ScrollArea>,
    );

    const root = container.querySelector('[data-slot="scroll-area"]');
    const viewport = container.querySelector('[data-slot="scroll-area-viewport"]');
    expect(root?.className).toContain('flex');
    expect(root?.className).toContain('flex-col');
    expect(root?.className).toContain('overflow-hidden');
    expect(viewport?.className).toContain('min-h-0');
    expect(viewport?.className).toContain('flex-1');
    expect(viewport?.className).toContain('overscroll-contain');
  });

  it('configures 8px subtle pill thumb with hover/scroll reveal, hover/active deepen, 32px floor, and z-20 layering', () => {
    const { container } = render(
      <ScrollAreaPrimitive.Root>
        <ScrollAreaPrimitive.Viewport>
          <div>content</div>
        </ScrollAreaPrimitive.Viewport>
        <ScrollBar keepMounted orientation="vertical" />
        <ScrollBar keepMounted orientation="horizontal" />
      </ScrollAreaPrimitive.Root>,
    );

    const verticalBar = container.querySelector(
      '[data-slot="scroll-area-scrollbar"][data-orientation="vertical"]',
    );
    const horizontalBar = container.querySelector(
      '[data-slot="scroll-area-scrollbar"][data-orientation="horizontal"]',
    );
    expect(verticalBar).not.toBeNull();
    expect(horizontalBar).not.toBeNull();

    for (const bar of [verticalBar!, horizontalBar!]) {
      expect(bar.className).toContain('z-20');
      expect(bar.className).toContain('bg-transparent');
      expect(bar.className).toContain('p-px');
      expect(bar.className).toContain('opacity-0');
      expect(bar.className).toContain('data-[hovering]:opacity-100');
      expect(bar.className).toContain('data-[scrolling]:opacity-100');
      expect(bar.className).toContain('data-[orientation=vertical]:w-2.5');
      expect(bar.className).toContain('data-[orientation=horizontal]:h-2.5');

      const thumb = bar.querySelector('[data-slot="scroll-area-thumb"]');
      expect(thumb).not.toBeNull();
      expect(thumb!.className).toContain('rounded-full');
      expect(thumb!.className).toContain('bg-muted-foreground/25');
      expect(thumb!.className).toContain('hover:bg-muted-foreground/45');
      expect(thumb!.className).toContain('active:bg-muted-foreground/60');
      expect(thumb!.className).toContain('data-[orientation=vertical]:min-h-8');
      expect(thumb!.className).toContain('data-[orientation=horizontal]:min-w-8');
    }
  });

  it('rescales thumb transform offset when min-height (32px) exceeds Base UI raw thumb size', async () => {
    const { container } = render(
      <ScrollAreaPrimitive.Root>
        <ScrollAreaPrimitive.Viewport>
          <div>content</div>
        </ScrollAreaPrimitive.Viewport>
        <ScrollBar keepMounted orientation="vertical" />
      </ScrollAreaPrimitive.Root>,
    );

    const bar = container.querySelector<HTMLDivElement>(
      '[data-slot="scroll-area-scrollbar"][data-orientation="vertical"]',
    )!;
    const thumb = bar.querySelector<HTMLDivElement>('[data-slot="scroll-area-thumb"]')!;

    Object.defineProperty(bar, 'offsetHeight', { configurable: true, value: 300 });
    Object.defineProperty(thumb, 'offsetHeight', { configurable: true, value: 32 });
    bar.style.setProperty('--scroll-area-thumb-height', '16px');
    bar.style.paddingTop = '0px';
    bar.style.paddingBottom = '0px';

    // Base UI computes 100% bottom offset as (300 - 16) = 284px; with a 32px
    // CSS floor, the observer rescales to (300 - 32) = 268px so the bottom of
    // the thumb stays inside the track.
    const flushObserver = () => new Promise((resolve) => setTimeout(resolve, 0));
    thumb.style.transform = 'translate3d(0,284px,0)';
    await flushObserver();
    expect(thumb.style.transform).toBe('translate3d(0,268px,0)');

    // 50% scroll: 142 / 284 * 268 = 134px.
    thumb.style.transform = 'translate3d(0,142px,0)';
    await flushObserver();
    expect(thumb.style.transform).toBe('translate3d(0,134px,0)');

    // When raw thumb height already exceeds the 32px floor, transform stays untouched.
    Object.defineProperty(thumb, 'offsetHeight', { configurable: true, value: 80 });
    bar.style.setProperty('--scroll-area-thumb-height', '80px');
    thumb.style.transform = 'translate3d(0,110px,0)';
    await flushObserver();
    expect(thumb.style.transform).toBe('translate3d(0,110px,0)');
  });

  it('rescales horizontal thumb transform offset when min-width (32px) exceeds raw thumb width', async () => {
    const { container } = render(
      <ScrollAreaPrimitive.Root>
        <ScrollAreaPrimitive.Viewport>
          <div>content</div>
        </ScrollAreaPrimitive.Viewport>
        <ScrollBar keepMounted orientation="horizontal" />
      </ScrollAreaPrimitive.Root>,
    );

    const bar = container.querySelector<HTMLDivElement>(
      '[data-slot="scroll-area-scrollbar"][data-orientation="horizontal"]',
    )!;
    const thumb = bar.querySelector<HTMLDivElement>('[data-slot="scroll-area-thumb"]')!;

    Object.defineProperty(bar, 'offsetWidth', { configurable: true, value: 300 });
    Object.defineProperty(thumb, 'offsetWidth', { configurable: true, value: 32 });
    bar.style.setProperty('--scroll-area-thumb-width', '16px');
    bar.style.paddingLeft = '0px';
    bar.style.paddingRight = '0px';

    const flushObserver = () => new Promise((resolve) => setTimeout(resolve, 0));
    thumb.style.transform = 'translate3d(284px,0,0)';
    await flushObserver();
    expect(thumb.style.transform).toBe('translate3d(268px,0,0)');
  });

  it('computes idempotent bottom offset from live viewport scroll ratio without drift', async () => {
    const { container } = render(
      <ScrollAreaPrimitive.Root>
        <ScrollAreaPrimitive.Viewport data-slot="scroll-area-viewport">
          <div>content</div>
        </ScrollAreaPrimitive.Viewport>
        <ScrollBar keepMounted orientation="vertical" />
      </ScrollAreaPrimitive.Root>,
    );

    const vp = container.querySelector<HTMLDivElement>('[data-slot="scroll-area-viewport"]')!;
    const bar = container.querySelector<HTMLDivElement>(
      '[data-slot="scroll-area-scrollbar"][data-orientation="vertical"]',
    )!;
    const thumb = bar.querySelector<HTMLDivElement>('[data-slot="scroll-area-thumb"]')!;

    // Extreme ratio: 588px viewport vs 12439px content (proportional ~27.7px < 32px floor).
    Object.defineProperty(vp, 'clientHeight', { configurable: true, value: 588 });
    Object.defineProperty(vp, 'scrollHeight', { configurable: true, value: 12439 });
    Object.defineProperty(bar, 'offsetHeight', { configurable: true, value: 588 });
    Object.defineProperty(thumb, 'offsetHeight', { configurable: true, value: 32 });
    bar.style.paddingTop = '1px';
    bar.style.paddingBottom = '1px';
    vp.scrollTop = 12439 - 588;

    const flushObserver = () => new Promise((resolve) => setTimeout(resolve, 0));
    // Simulate Base UI writing un-clamped bottom offset while CSS var still lags behind.
    thumb.style.transform = 'translate3d(0,558.3px,0)';
    await flushObserver();
    await flushObserver();
    // trackInner = 586, actualSize = 32 => exact bottom offset = 554px with zero drift.
    expect(thumb.style.transform).toBe('translate3d(0,554px,0)');

    // Repeated observer ticks must stay pinned at 554px (no recursive decay).
    bar.style.setProperty('--scroll-area-thumb-height', '27.7px');
    await flushObserver();
    await flushObserver();
    expect(thumb.style.transform).toBe('translate3d(0,554px,0)');
  });
});

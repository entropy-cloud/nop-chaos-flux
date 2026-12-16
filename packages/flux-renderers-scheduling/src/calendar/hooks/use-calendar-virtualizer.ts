import { useEffect, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';

export interface UseCalendarVirtualizerOptions {
  count: number;
  overscan?: number;
  estimateSize?: (index: number) => number;
}

export interface UseCalendarVirtualizerResult {
  scrollRef: React.RefObject<HTMLDivElement | null>;
  virtualItems: readonly { index: number; start: number; size: number; key: unknown }[];
  totalSize: number;
}

const ROW_HEIGHT = 48;
const DEFAULT_OVERSCAN = 3;

/**
 * 虚拟化必须降级为全量渲染的条件：滚动容器尚未有确定高度。
 *
 * 月视图 row height = 48，但虚拟条目只有在 scrollRect（scrollRef 元素
 * offsetHeight）≥ 一行时才产生。容器被压成 content-height（例如 tabs body
 * 无高度约束）时 offsetHeight=0 → 只出 1 行，用户看到的月视图被截成一条
 * （CRM 360 实况 146px 容器 / 73px scroller / 1 行）。此时直接放弃虚拟化，
 * 让宿主仍能显示完整网格，等容器获得高度后再启用。
 */
function hasViewportScrollHeight(scrollElement: HTMLElement | null): boolean {
  return !!scrollElement && scrollElement.offsetHeight > 0;
}

export function useCalendarVirtualizer(options: UseCalendarVirtualizerOptions): UseCalendarVirtualizerResult {
  const { count, overscan = DEFAULT_OVERSCAN, estimateSize } = options;
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // TanStack Virtual 依赖 scrollRect（ResizeObserver 上报），而 scrollRef
  // 尚未挂载/高度为 0 时 getMeasurements 不产生行（count 保护失效）。
  // 用 ResizeObserver 观测容器高度：>0 才告知虚拟器 scrollElement。
  // 顶部条目数 = count 时返回全量虚拟条目（虚拟化关闭，全量渲染）。
  const [viewportReady, setViewportReady] = useState(false);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (hasViewportScrollHeight(el)) {
      setViewportReady(true);
      return;
    }
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (hasViewportScrollHeight(scrollRef.current)) {
        setViewportReady(true);
        ro.disconnect();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual not yet React-Compiler-compatible; known gap.
  const rowVirtualizer = useVirtualizer({
    count,
    getScrollElement: () => scrollRef.current,
    estimateSize: estimateSize ?? (() => ROW_HEIGHT),
    overscan,
  });

  // 视口就绪前：直接给全量条目，避免 tanstack 在 scrollRect 未建立时只吐 0 条。
  const sizeOf = (index: number) => (estimateSize ? estimateSize(index) : ROW_HEIGHT);
  const virtualItems = viewportReady
    ? rowVirtualizer.getVirtualItems()
    : (() => {
        let cursor = 0;
        return Array.from({ length: count }, (_, index) => {
          const size = sizeOf(index);
          const item = { index, start: cursor, size, key: index };
          cursor += size;
          return item;
        });
      })();
  const totalSize = viewportReady
    ? rowVirtualizer.getTotalSize()
    : (() => {
        let total = 0;
        for (let i = 0; i < count; i += 1) total += sizeOf(i);
        return total;
      })();

  return {
    scrollRef,
    virtualItems,
    totalSize,
  };
}

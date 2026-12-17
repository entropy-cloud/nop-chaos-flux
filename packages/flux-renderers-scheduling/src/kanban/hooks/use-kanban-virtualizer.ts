import { useVirtualizer } from '@tanstack/react-virtual';

// 槽位 = 实测卡高 + gap（与 estimateSize 同构）。实测缺失时所有卡片共用
// 估算值，真实卡高一旦超过估算（如卡片模板多一行徽章），相邻槽位互相
// 重叠，拖拽命中测试与落点指示线随之错位——CRM 看板实况 97px 卡 vs 88px
// 估算槽，相邻卡片重叠 9px。
export function measureCardSlot(element: HTMLElement, gap: number): number {
  return element.getBoundingClientRect().height + gap;
}

export interface UseKanbanVirtualizerOptions {
  cardCount: number;
  overscan: number;
  estimatedCardHeight: number;
  gap: number;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  virtualizationEnabled?: boolean;
}

export function useKanbanVirtualizer({
  cardCount,
  overscan = 5,
  estimatedCardHeight = 80,
  gap = 8,
  scrollContainerRef,
  virtualizationEnabled = false,
}: UseKanbanVirtualizerOptions) {
  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual not yet React-Compiler-compatible; known gap.
  const virtualizer = useVirtualizer({
    count: virtualizationEnabled ? cardCount : 0,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => estimatedCardHeight + gap,
    overscan,
    measureElement: (element) => measureCardSlot(element as HTMLElement, gap),
  });

  const scrollToIndex = (index: number) => {
    virtualizer.scrollToIndex(index, { align: 'center' });
  };

  return {
    virtualizer,
    measureElement: virtualizer.measureElement,
    totalSize: virtualizer.getTotalSize(),
    virtualItems: virtualizer.getVirtualItems(),
    scrollToIndex,
  };
}

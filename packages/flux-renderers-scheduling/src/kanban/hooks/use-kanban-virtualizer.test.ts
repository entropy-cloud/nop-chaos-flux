import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import React from 'react';
import { useKanbanVirtualizer, measureCardSlot } from './use-kanban-virtualizer.js';

describe('useKanbanVirtualizer', () => {
  it('returns virtualizer instance', () => {
    const ref = React.createRef<HTMLDivElement>();
    const { result } = renderHook(() =>
      useKanbanVirtualizer({ cardCount: 10, overscan: 5, estimatedCardHeight: 80, gap: 8, scrollContainerRef: ref, virtualizationEnabled: true }),
    );
    expect(result.current.virtualizer).toBeDefined();
    expect(typeof result.current.scrollToIndex).toBe('function');
  });

  it('totalSize is 0 when cardCount is 0', () => {
    const ref = React.createRef<HTMLDivElement>();
    const { result } = renderHook(() =>
      useKanbanVirtualizer({ cardCount: 0, overscan: 5, estimatedCardHeight: 80, gap: 8, scrollContainerRef: ref, virtualizationEnabled: true }),
    );
    expect(result.current.totalSize).toBe(0);
  });

  it('totalSize accounts for gap', () => {
    const ref = React.createRef<HTMLDivElement>();
    const { result } = renderHook(() =>
      useKanbanVirtualizer({ cardCount: 5, overscan: 5, estimatedCardHeight: 100, gap: 16, scrollContainerRef: ref, virtualizationEnabled: true }),
    );
    expect(result.current.totalSize).toBe(5 * (100 + 16));
  });

  it('totalSize is 0 when virtualization is disabled', () => {
    const ref = React.createRef<HTMLDivElement>();
    const { result } = renderHook(() =>
      useKanbanVirtualizer({ cardCount: 5, overscan: 5, estimatedCardHeight: 100, gap: 16, scrollContainerRef: ref, virtualizationEnabled: false }),
    );
    expect(result.current.totalSize).toBe(0);
  });

  // CRM 看板回归钉：槽位必须使用实测卡高 + gap（estimateSize 同构），否则
  // 真实卡高超过估算值时相邻槽位互相重叠，拖拽命中测试与落点指示线错位
  // （实况 97px 卡 vs 88px 估算槽）。
  it('measureCardSlot adds gap to the measured card height', () => {
    const el = document.createElement('div');
    el.getBoundingClientRect = () => ({ height: 97, width: 100, top: 0, left: 0, right: 100, bottom: 97, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
    expect(measureCardSlot(el, 8)).toBe(97 + 8);
    expect(measureCardSlot(el, 16)).toBe(97 + 16);
  });

  it('exposes measureElement for wrapper ref wiring', () => {
    const ref = React.createRef<HTMLDivElement>();
    const { result } = renderHook(() =>
      useKanbanVirtualizer({ cardCount: 5, overscan: 5, estimatedCardHeight: 80, gap: 8, scrollContainerRef: ref, virtualizationEnabled: true }),
    );
    expect(typeof result.current.measureElement).toBe('function');
  });
});

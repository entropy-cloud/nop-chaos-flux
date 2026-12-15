import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { KanbanColumn } from './kanban-column.js';
import type { BoardData, BoardItem } from './kanban.types.js';

/**
 * CRM 看板拖拽错位回归（docs/bugs/100）：虚拟分支此前不接线
 * measureElement，全部槽位走 88px 估算；真实卡高 97px 时相邻卡片重叠
 * 9px，拖拽命中测试与落点指示线随之错位。
 *
 * jsdom 无布局，本测试 mock getBoundingClientRect（带 data-index 的 wrapper
 * 返回 97px 高）驱动真实 useKanbanVirtualizer 动态测量链路，断言槽位步进
 * 是实测值 105（97 + gap 8）而非估算值 88——估算锁死即红。
 */
const REAL_CARD_HEIGHT = 97;
const GAP = 8;
const ESTIMATE_STEP = 80 + GAP; // 88 — 修复前所有槽位的错误步进

const rectSpy = vi
  .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
  .mockImplementation(function (this: HTMLElement) {
    let height = 0;
    if (this.getAttribute('data-index') != null) height = REAL_CARD_HEIGHT;
    return {
      height,
      width: 280,
      top: 0,
      left: 0,
      right: 280,
      bottom: height,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect;
  });

// tanstack 的滚动视口读取 offsetHeight（jsdom 恒 0）——给出 800px 视口让
// range 非空，虚拟条目才会渲染。
const offsetSpy = vi
  .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
  .mockImplementation(function (this: HTMLElement) {
    return this.matches('[data-slot="kanban-column-body"]') ? 800 : 0;
  });

// jsdom 无 ResizeObserver；tanstack measureElement 挂观察器时需要它存在。
// no-op 存根足够：本测试只关心挂载时同步测量，不依赖 RO 后续回调。
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as Record<string, unknown>).ResizeObserver =
  (globalThis as Record<string, unknown>).ResizeObserver ?? ResizeObserverStub;

const column: BoardItem = {
  id: 'col1',
  type: 'column',
  parentId: 'root',
  children: ['a', 'b', 'c'],
  data: { title: 'To Do' },
  meta: {},
};
const board: BoardData = {
  root: { id: 'root', type: 'root', children: ['col1'], data: {}, meta: {} },
  col1: column,
  a: { id: 'a', type: 'card', parentId: 'col1', children: [], data: { title: 'Alpha' }, meta: {} },
  b: { id: 'b', type: 'card', parentId: 'col1', children: [], data: { title: 'Beta' }, meta: {} },
  c: { id: 'c', type: 'card', parentId: 'col1', children: [], data: { title: 'Gamma' }, meta: {} },
};

function renderColumn() {
  return render(
    <KanbanColumn column={column} board={board} collapsed={false} onToggleCollapse={() => {}} virtualize />,
  );
}

function wrapperTransforms(container: HTMLElement): number[] {
  const list = container.querySelector('[role="list"]');
  if (!list) return [];
  return [...list.children]
    .filter((el) => (el as HTMLElement).style.transform)
    .map((el) => parseFloat(/translateY\((-?[\d.]+)px\)/.exec((el as HTMLElement).style.transform)?.[1] ?? 'NaN'));
}

afterEach(() => {
  rectSpy.mockClear();
  offsetSpy.mockClear();
});

describe('KanbanColumn virtualizer measured slots (bug 100)', () => {
  it('slots step by measured card height + gap, not the estimate', () => {
    const { container } = renderColumn();
    const steps = wrapperTransforms(container);
    expect(steps.length).toBeGreaterThan(1);
    const deltas = steps.slice(1).map((start, i) => start - steps[i]);
    for (const delta of deltas) {
      expect(delta).toBe(REAL_CARD_HEIGHT + GAP);
      expect(delta).not.toBe(ESTIMATE_STEP);
    }
  });

  it('total list height reflects measured sizes, not estimates', () => {
    const { container } = renderColumn();
    const list = container.querySelector('[role="list"]') as HTMLElement | null;
    expect(list).toBeTruthy();
    const total = parseFloat(list!.style.height);
    expect(total).toBe(3 * (REAL_CARD_HEIGHT + GAP));
  });
});

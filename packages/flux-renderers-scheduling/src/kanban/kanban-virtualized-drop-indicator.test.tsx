import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { KanbanColumn } from './kanban-column.js';
import type { BoardData, BoardItem } from './kanban.types.js';

/**
 * K-D1 回归：虚拟化分支此前完全不渲染落点指示线。jsdom 无可测量视口，
 * @tanstack/react-virtual 产不出虚拟行，故直接给出两条虚拟条目。
 */
vi.mock('./hooks/use-kanban-virtualizer.js', () => ({
  useKanbanVirtualizer: () => ({
    scrollContainerRef: { current: null },
    virtualItems: [
      { index: 0, start: 0, size: 40, key: 0 },
      { index: 1, start: 40, size: 40, key: 1 },
    ],
    totalSize: 80,
    measureElement: (node: Element | null) => {
      // tanstack dynamic measurement contract: data-index 必须在挂到元素上之前
      // 就绪，否则 measureElement 无法解析槽位（静默回退估算值，槽位与真实
      // 卡高错位——CRM 看板 97px 卡 vs 88px 估算槽回归）。null 为卸载清理调用。
      if (!node) return undefined;
      if (!node.getAttribute('data-index')) {
        throw new Error('virtual wrapper is missing data-index for measureElement');
      }
      return 40;
    },
  }),
}));

const column: BoardItem = {
  id: 'col1',
  type: 'column',
  parentId: 'root',
  children: ['a', 'b'],
  data: { title: 'To Do' },
  meta: {},
};
const board: BoardData = {
  root: { id: 'root', type: 'root', children: ['col1'], data: {}, meta: {} },
  col1: column,
  a: { id: 'a', type: 'card', parentId: 'col1', children: [], data: { title: 'Alpha' }, meta: {} },
  b: { id: 'b', type: 'card', parentId: 'col1', children: [], data: { title: 'Beta' }, meta: {} },
};

describe('KanbanColumn virtualized drop indicator (K-D1)', () => {
  it('renders the drop indicator in the virtualized branch', () => {
    const { container } = render(
      <KanbanColumn
        column={column}
        board={board}
        collapsed={false}
        onToggleCollapse={() => {}}
        virtualize
        dropTargetCardIndex={1}
        dropClosestEdge="before"
      />,
    );

    const indicators = container.querySelectorAll('.nop-kanban-drop-indicator');
    expect(indicators.length).toBeGreaterThan(0);
    expect(indicators[0].getAttribute('role')).toBe('none');
    // 指示线是列表层元素，定位到 gap 的 start（第 2 条 = 40px）。若误放进已
    // translateY(start) 的 wrapper 内并再叠加 start，会得到 80px。
    expect((indicators[0] as HTMLElement).style.top).toBe('40px');
  });

  it('positions the end-of-list indicator at the virtual total size', () => {
    const { container } = render(
      <KanbanColumn
        column={column}
        board={board}
        collapsed={false}
        onToggleCollapse={() => {}}
        virtualize
        dropTargetCardIndex={2}
        dropClosestEdge="after"
      />,
    );

    const indicator = container.querySelector('.nop-kanban-drop-indicator') as HTMLElement;
    expect(indicator).toBeTruthy();
    expect(indicator.style.top).toBe('80px');
  });
});

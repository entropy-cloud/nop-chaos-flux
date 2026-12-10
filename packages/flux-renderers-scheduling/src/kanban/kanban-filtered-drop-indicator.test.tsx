import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { KanbanColumn } from './kanban-column.js';
import type { BoardData, BoardItem } from './kanban.types.js';

/**
 * K-D2 回归：过滤态下 dropTargetCardIndex 是真实 board 序（registerCard 用
 * cardIndexMap），而渲染下标是过滤后的 display 序。指示线必须按真实落点映射
 * 到显示间隙，不能直接用显示 idx 比较。
 */
const column: BoardItem = {
  id: 'col1',
  type: 'column',
  parentId: 'root',
  children: ['a', 'b', 'c', 'd'],
  data: { title: 'To Do' },
  meta: {},
};

const makeCard = (id: string, title: string): BoardItem => ({
  id,
  type: 'card',
  parentId: 'col1',
  children: [],
  data: { title },
  meta: {},
});

const board: BoardData = {
  root: { id: 'root', type: 'root', children: ['col1'], data: {}, meta: {} },
  col1: column,
  a: makeCard('a', 'Alpha'),
  b: makeCard('b', 'Hidden'),
  c: makeCard('c', 'Charlie'),
  d: makeCard('d', 'Delta'),
};

function listSequence(container: HTMLElement): string[] {
  const list = container.querySelector('[role="list"]')!;
  return Array.from(list.children).map((child) => {
    if (child.classList.contains('nop-kanban-drop-indicator')) return 'indicator';
    return child.getAttribute('data-card-id') ?? '?';
  });
}

describe('KanbanColumn filtered drop indicator (K-D2)', () => {
  it('maps a real drop index to the filtered display gap', () => {
    // filter hides card b → display order [a, c, d]; real index of c = 2.
    const { container } = render(
      <KanbanColumn
        column={column}
        board={board}
        collapsed={false}
        onToggleCollapse={() => {}}
        filterText="a" // matches Alpha/Charlie/Delta? "a" is in Alpha, Charlie, Delta; Hidden has no 'a'
        dropTargetCardIndex={2}
        dropClosestEdge="before"
      />,
    );

    // Without the real→display mapping the indicator would land before d
    // (display idx 2) instead of before c.
    expect(listSequence(container)).toEqual(['a', 'indicator', 'c', 'd']);
  });

  it('renders the end-of-list indicator when the real drop index equals the column length', () => {
    const { container } = render(
      <KanbanColumn
        column={column}
        board={board}
        collapsed={false}
        onToggleCollapse={() => {}}
        filterText="a"
        dropTargetCardIndex={column.children.length}
        dropClosestEdge="after"
      />,
    );

    expect(listSequence(container)).toEqual(['a', 'c', 'd', 'indicator']);
  });
});

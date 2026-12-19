import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import type { BoardData } from './kanban.types.js';

vi.mock('@nop-chaos/flux-react', async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
  useRendererRuntime: () => ({ dispatch: vi.fn() }),
  useRenderScope: () => ({ id: 'mock-scope', path: '/mock', readVisible: () => ({}), readOwn: () => ({}), update: vi.fn(), merge: vi.fn(), replace: vi.fn(), dispose: vi.fn() }),
  useScopeSelector: () => undefined,
  useOwnershipScopeValue: () => undefined,
  useCurrentComponentRegistry: () => undefined,
}));

vi.mock('@nop-chaos/flux-i18n', () => ({ t: (key: string) => key }));

afterEach(cleanup);

vi.mock('./hooks/use-kanban-virtualizer.js', () => ({
  useKanbanVirtualizer: (options: any) => ({
    virtualizer: { scrollToIndex: vi.fn() },
    totalSize: options.cardCount * 88,
    virtualItems: Array.from({ length: options.cardCount }, (_, i) => ({
      index: i,
      start: i * 88,
      size: 88,
      key: String(i),
    })),
    scrollContainerRef: { current: null },
  }),
}));

import { KanbanBoard } from './kanban-board.js';

const threeColBoard: BoardData = {
  root: { id: 'root', type: 'root', children: ['c1', 'c2', 'c3'], data: {}, meta: {} },
  c1: { id: 'c1', type: 'column', parentId: 'root', children: [], data: { title: 'A' }, meta: {} },
  c2: { id: 'c2', type: 'column', parentId: 'root', children: [], data: { title: 'B' }, meta: {} },
  c3: { id: 'c3', type: 'column', parentId: 'root', children: [], data: { title: 'C' }, meta: {} },
};

const baseProps = {
  id: 'test-kanban',
  path: 'test' as any,
  schema: { type: 'kanban' as const },
  templateNode: {} as any,
  node: {} as any,
  props: { data: threeColBoard } as any,
  meta: { visible: true, disabled: false } as any,
  regions: {} as any,
  events: {} as any,
  reactions: {} as any,
  helpers: {} as any,
};

const getColumns = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('[data-slot="kanban-column"]')) as HTMLElement[];

describe('kanban columnWidth: equal — 可用宽度均分到各列', () => {
  it("columnWidth 'equal' 等分各列：flex 1 1 0 且覆盖 kanban.css 280/360 钳制", () => {
    const { container } = render(
      <KanbanBoard {...baseProps} props={{ ...baseProps.props, columnWidth: 'equal' } as any} />,
    );
    const columns = getColumns(container);
    expect(columns).toHaveLength(3);
    for (const col of columns) {
      expect(col.style.flex).toBe('1 1 0%');
      expect(col.style.minWidth).toBe('0');
      expect(col.style.maxWidth).toBe('none');
    }
  });

  it('columnWidth 数值时仍按原语义钉宽（不受 equal 改动影响）', () => {
    const { container } = render(
      <KanbanBoard {...baseProps} props={{ ...baseProps.props, columnWidth: 400 } as any} />,
    );
    for (const col of getColumns(container)) {
      expect(col.style.width).toBe('400px');
      expect(col.style.minWidth).toBe('400px');
      expect(col.style.maxWidth).toBe('400px');
    }
  });

  it("columnWidth 'auto' 行为不变：无内联等分/钉宽声明", () => {
    const { container } = render(
      <KanbanBoard {...baseProps} props={{ ...baseProps.props, columnWidth: 'auto' } as any} />,
    );
    for (const col of getColumns(container)) {
      expect(col.style.flex).toBe('');
      expect(col.style.width).toBe('');
      expect(col.style.maxWidth).toBe('');
    }
  });
});

import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, renderHook, fireEvent, act, cleanup } from '@testing-library/react';
import { Calendar } from '../calendar/calendar.js';
import type { CalendarEvent, CalendarResource } from '../schemas.js';
import { useGanttKeyboard } from '../gantt/hooks/use-gantt-keyboard.js';
import { useKanbanBoardEffects } from '../kanban/hooks/use-kanban-board-effects.js';
import { KanbanColumnHeader } from '../kanban/kanban-column-header.js';
import { KanbanCard } from '../kanban/kanban-card.js';
import { KanbanColumn } from '../kanban/kanban-column.js';
import type { BoardData, BoardItem } from '../kanban/kanban.types.js';

vi.mock('@nop-chaos/flux-react', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useRendererRuntime: () => ({ dispatch: vi.fn() }),
  useRenderScope: () => ({
    id: 'mock-scope',
    path: '/mock',
    readVisible: () => ({}),
    readOwn: () => ({}),
    update: vi.fn(),
    merge: vi.fn(),
    replace: vi.fn(),
    dispose: vi.fn(),
  }),
  useScopeSelector: () => undefined,
  useOwnershipScopeValue: () => undefined,
  useCurrentComponentRegistry: () => undefined,
}));

vi.mock('../calendar/hooks/use-calendar-virtualizer.js', () => ({
  useCalendarVirtualizer: () => ({
    scrollRef: { current: null },
    virtualItems: [
      { index: 0, start: 0, size: 48, key: 0 },
      { index: 1, start: 48, size: 48, key: 1 },
    ],
    totalSize: 96,
  }),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('P1-MA2.2-013 scheduling querySelector escaping & calendar colon resourceId safety', () => {
  it('useGanttKeyboard updateRowAria does not throw SyntaxError on taskId containing quotes/brackets', () => {
    const container = document.createElement('div');
    const row = document.createElement('div');
    row.setAttribute('data-task-id', 'task:a]b');
    container.appendChild(row);
    document.body.appendChild(container);

    const mockStore = {
      tasks: new Map(),
      getVisibleTasks: () => [],
      getVisibleDescendantCount: () => 0,
      isOpen: () => false,
      toggleOpen: vi.fn(),
      deleteTask: vi.fn(),
    };

    const { result } = renderHook(() =>
      useGanttKeyboard({
        store: mockStore as never,
        containerRef: { current: container },
        selectedTaskId: null,
        onSelectTask: vi.fn(),
      }),
    );

    const qsSpy = vi.spyOn(container, 'querySelector');
    expect(() => result.current.updateRowAria('task"][bad', true)).not.toThrow();
    expect(qsSpy).toHaveBeenCalledWith(expect.stringContaining('task\\"\\]\\[bad'));
    expect(() => result.current.updateRowAria('task:a]b', true)).not.toThrow();
    expect(row.getAttribute('aria-selected')).toBe('true');
  });

  it('useKanbanBoardEffects does not throw SyntaxError on draggingCardId with quotes/brackets', () => {
    const root = document.createElement('div');
    const cardEl = document.createElement('div');
    cardEl.setAttribute('data-dnd-card', 'true');
    cardEl.setAttribute('data-card-id', 'card:1]x');
    root.appendChild(cardEl);
    document.body.appendChild(root);

    const qsSpy = vi.spyOn(root, 'querySelector');
    const badId = 'card"][bad';
    const boardData: BoardData = {
      root: { id: 'root', type: 'root', children: ['col1'], data: {}, meta: {} },
      col1: { id: 'col1', type: 'column', parentId: 'root', children: [badId, 'card:1]x'], data: { title: 'Col' }, meta: {} },
      [badId]: { id: badId, type: 'card', parentId: 'col1', children: [], data: { title: 'Bad' }, meta: {} },
      'card:1]x': { id: 'card:1]x', type: 'card', parentId: 'col1', children: [], data: { title: 'Good' }, meta: {} },
    };

    expect(() => {
      renderHook(() =>
        useKanbanBoardEffects({
          boardRef: { current: root },
          draggable: true,
          boardDataRef: { current: boardData },
          columns: [{ id: 'col1', title: 'Col', children: [badId, 'card:1]x'] }],
          moveCardKeyboard: vi.fn(),
          keyboardMoveCard: null,
          setKeyboardMoveCard: vi.fn(),
          setDndAnnouncement: vi.fn(),
          dragState: { isDragging: true, draggingCardId: badId },
          dropState: { targetColumnId: null, targetCardIndex: null, closestEdge: null },
          boardData,
          handleUndo: vi.fn(),
          handleRedo: vi.fn(),
        }),
      );
    }).not.toThrow();
    expect(qsSpy).toHaveBeenCalledWith(expect.stringContaining('card\\"\\]\\[bad'));

    renderHook(() =>
      useKanbanBoardEffects({
        boardRef: { current: root },
        draggable: true,
        boardDataRef: { current: boardData },
        columns: [{ id: 'col1', title: 'Col', children: [badId, 'card:1]x'] }],
        moveCardKeyboard: vi.fn(),
        keyboardMoveCard: null,
        setKeyboardMoveCard: vi.fn(),
        setDndAnnouncement: vi.fn(),
        dragState: { isDragging: true, draggingCardId: 'card:1]x' },
        dropState: { targetColumnId: null, targetCardIndex: null, closestEdge: null },
        boardData,
        handleUndo: vi.fn(),
        handleRedo: vi.fn(),
      }),
    );

    expect(cardEl.getAttribute('data-dragging')).toBe('true');
  });

  it('KanbanColumn roving focus does not throw SyntaxError when card id contains quotes/brackets', () => {
    const badCardId = 'c"][bad';
    const col: BoardItem = { id: 'col:1', type: 'column', parentId: 'root', children: ['c1', badCardId], data: { title: 'Col' }, meta: {} };
    const board: BoardData = {
      root: { id: 'root', type: 'root', children: ['col:1'], data: {}, meta: {} },
      'col:1': col,
      c1: { id: 'c1', type: 'card', parentId: 'col:1', children: [], data: { title: 'Card 1' }, meta: {} },
      [badCardId]: { id: badCardId, type: 'card', parentId: 'col:1', children: [], data: { title: 'Card 2' }, meta: {} },
    };
    const { container } = render(
      <KanbanColumn
        column={col}
        board={board}
        collapsed={false}
        onToggleCollapse={vi.fn()}
      />,
    );
    const firstCard = container.querySelector('[data-card-id="c1"]') as HTMLElement;
    expect(firstCard).toBeTruthy();
    const qsSpy = vi.spyOn(HTMLElement.prototype, 'querySelector');
    expect(() => {
      fireEvent.keyDown(firstCard, { key: 'ArrowDown' });
    }).not.toThrow();
    expect(qsSpy).toHaveBeenCalledWith(expect.stringContaining('c\\"\\]\\[bad'));
  });

  it('Calendar cleans up drag highlight classes when resourceId contains colons', () => {
    const colonResources: CalendarResource[] = [
      { id: 'dept:a:room:1', title: 'Room 1' },
      { id: 'dept:b:room:2', title: 'Room 2' },
    ];
    const colonEvents: CalendarEvent[] = [
      {
        id: 'ev1',
        title: 'Shift',
        start: '2026-07-21T08:00:00',
        end: '2026-07-21T16:00:00',
        type: 'shift',
        resourceId: 'dept:a:room:1',
      },
    ];

    const { container } = render(
      React.createElement(Calendar, {
        id: 'cal-colon',
        path: 'test',
        templateNode: { schema: { type: 'calendar' } } as never,
        node: {} as never,
        props: {
          events: colonEvents,
          resources: colonResources,
          date: '2026-07-20',
        } as never,
        meta: { visible: true, disabled: false } as never,
        regions: {} as never,
        events: {} as never,
        reactions: {} as never,
        helpers: {} as never,
      }),
    );

    const sourceEvent = container.querySelector('[data-slot="calendar-event"][data-event-id="ev1"]') as HTMLElement;
    const cells = Array.from(container.querySelectorAll('[data-slot="calendar-cell"]'));
    const targetCell = cells.find(
      (el) => el.getAttribute('data-date') === '2026-07-22' && el.getAttribute('data-resource') === 'dept:b:room:2',
    ) as HTMLElement;
    expect(sourceEvent).toBeTruthy();
    expect(targetCell).toBeTruthy();

    vi.spyOn(document, 'elementFromPoint').mockReturnValue(targetCell);
    fireEvent.pointerDown(sourceEvent, { button: 0, pointerId: 1 });
    act(() => {
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: 10, clientY: 10, pointerId: 1 }));
    });
    expect(targetCell.getAttribute('data-drop-target')).toBe('true');
    expect(targetCell.classList.contains('drag-ok')).toBe(true);

    act(() => {
      window.dispatchEvent(new PointerEvent('pointerup', { clientX: 10, clientY: 10, pointerId: 1 }));
    });
    // Previously split(':') truncated 'dept:b:room:2' to 'dept', leaking drag-ok / data-drop-target!
    expect(targetCell.getAttribute('data-drop-target')).toBeNull();
    expect(targetCell.getAttribute('data-drop-valid')).toBeNull();
    expect(targetCell.classList.contains('drag-ok')).toBe(false);
    expect(targetCell.classList.contains('drag-conflict')).toBe(false);
  });
});

describe('P1-MA3.3-002 Kanban column header & card icon button WCAG 2.5.8 target size (>=24x24px)', () => {
  it('renders column drag handle, collapse toggle, and card remove button with h-6 w-6 (24x24px)', () => {
    const col: BoardItem = { id: 'c1', type: 'column', parentId: 'root', children: ['k1'], data: { title: 'Todo' }, meta: {} };
    const card: BoardItem = { id: 'k1', type: 'card', parentId: 'c1', children: [], data: { title: 'Item' }, meta: {} };

    const { container } = render(
      <div>
        <KanbanColumnHeader
          column={col}
          cardCount={1}
          collapsed={false}
          onToggleCollapse={vi.fn()}
          dndEnabled
        />
        <KanbanCard card={card} column={col} index={0} />
      </div>,
    );

    const dragHandle = container.querySelector('[data-slot="kanban-column-drag-handle"]') as HTMLElement;
    expect(dragHandle.className).toContain('h-6');
    expect(dragHandle.className).toContain('w-6');

    const headerButtons = Array.from(container.querySelectorAll('[data-slot="kanban-column-header"] button'));
    expect(headerButtons.length).toBe(2);
    for (const btn of headerButtons) {
      expect(btn.className).toContain('h-6');
      expect(btn.className).toContain('w-6');
    }

    const cardRemoveBtn = container.querySelector('[data-slot="kanban-card"] button') as HTMLElement;
    expect(cardRemoveBtn.className).toContain('h-6');
    expect(cardRemoveBtn.className).toContain('w-6');
  });
});

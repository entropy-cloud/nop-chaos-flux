import { cleanup, fireEvent, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GanttHeader } from './gantt-header.js';

/**
 * E11 (flux-contract-alignment): the default gantt toolbar exposes the
 * already-live undo/redo chain (drag/link commits push the UndoStack,
 * Ctrl+Z/Y consumes it) — the buttons must route to the parent handlers and
 * follow stack emptiness via canUndo/canRedo.
 */
describe('GanttHeader — undo/redo toolbar entry', () => {
  afterEach(() => {
    cleanup();
  });

  function makeStore() {
    return {
      getAvailableZooms: () => [],
      currentZoom: 'week',
      setZoom: vi.fn(),
    } as unknown as import('./gantt.types.js').GanttStoreApi;
  }

  function getUndoButton(container: HTMLElement): HTMLButtonElement {
    const button = container.querySelector('[data-slot="gantt-toolbar-undo"]') as HTMLButtonElement;
    expect(button).toBeTruthy();
    return button;
  }

  function getRedoButton(container: HTMLElement): HTMLButtonElement {
    const button = container.querySelector('[data-slot="gantt-toolbar-redo"]') as HTMLButtonElement;
    expect(button).toBeTruthy();
    return button;
  }

  it('renders undo/redo buttons with localized aria-labels', () => {
    const { container } = render(
      <GanttHeader store={makeStore()} canUndo canRedo onUndo={vi.fn()} onRedo={vi.fn()} />,
    );
    expect(getUndoButton(container).getAttribute('aria-label')).toBe('撤销');
    expect(getRedoButton(container).getAttribute('aria-label')).toBe('重做');
  });

  it('enabled buttons route clicks to onUndo/onRedo', () => {
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    const { container } = render(
      <GanttHeader store={makeStore()} canUndo canRedo onUndo={onUndo} onRedo={onRedo} />,
    );
    fireEvent.click(getUndoButton(container));
    fireEvent.click(getRedoButton(container));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onRedo).toHaveBeenCalledTimes(1);
  });

  it('buttons are disabled while the stacks are empty', () => {
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    const { container } = render(
      <GanttHeader store={makeStore()} onUndo={onUndo} onRedo={onRedo} />,
    );
    expect(getUndoButton(container).disabled).toBe(true);
    expect(getRedoButton(container).disabled).toBe(true);
    fireEvent.click(getUndoButton(container));
    fireEvent.click(getRedoButton(container));
    expect(onUndo).not.toHaveBeenCalled();
    expect(onRedo).not.toHaveBeenCalled();
  });
});

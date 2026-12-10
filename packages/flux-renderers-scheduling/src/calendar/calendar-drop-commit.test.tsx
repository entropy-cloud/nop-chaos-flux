import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { Calendar } from './calendar.js';
import type { CalendarEvent, CalendarResource } from '../schemas.js';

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

vi.mock('./hooks/use-calendar-virtualizer.js', () => ({
  useCalendarVirtualizer: () => ({
    scrollRef: { current: null },
    virtualItems: [
      { index: 0, start: 0, size: 48, key: 0 },
      { index: 1, start: 48, size: 48, key: 1 },
    ],
    totalSize: 96,
  }),
}));

const mockEvents: CalendarEvent[] = [
  {
    id: 'e1',
    title: 'Morning Shift',
    start: '2026-07-21T08:00:00',
    end: '2026-07-21T16:00:00',
    type: 'shift',
    resourceId: 'r1',
  },
];
const mockResources: CalendarResource[] = [
  { id: 'r1', title: 'Team A' },
  { id: 'r2', title: 'Team B' },
];

function renderCalendar(extraProps: Record<string, unknown>, onEventChange = vi.fn()) {
  const utils = render(
    React.createElement(Calendar, {
      id: 'cal-drop',
      path: 'test',
      templateNode: { schema: {} } as any,
      node: {} as any,
      props: {
        events: mockEvents,
        resources: mockResources,
        date: '2026-07-20',
        ...extraProps,
      } as any,
      meta: { visible: true, disabled: false } as any,
      regions: {} as any,
      events: { onEventChange } as any,
      reactions: {} as any,
      helpers: {} as any,
    }),
  );
  return { ...utils, onEventChange };
}

function dispatchPointer(type: 'pointermove' | 'pointerup', x = 10, y = 10): void {
  act(() => {
    window.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1 }));
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('calendar pointer drop commit (C-D1/C-D3)', () => {
  it('commits directly on drop by default (no confirm dialog)', () => {
    const { container, onEventChange } = renderCalendar({});
    const sourceEvent = container.querySelector(
      '[data-slot="calendar-event"][data-event-id="e1"]',
    ) as HTMLElement;
    const targetCell = container.querySelector(
      '[data-slot="calendar-cell"][data-date="2026-07-22"][data-resource="r2"]',
    ) as HTMLElement;
    vi.spyOn(document, 'elementFromPoint').mockReturnValue(targetCell);

    fireEvent.pointerDown(sourceEvent, { button: 0, pointerId: 1 });
    dispatchPointer('pointermove');
    dispatchPointer('pointerup');

    expect(onEventChange).toHaveBeenCalledTimes(1);
    expect(onEventChange).toHaveBeenCalledWith(
      expect.objectContaining({ eventId: 'e1', toDate: '2026-07-22', toResource: 'r2' }),
      expect.anything(),
    );
    expect(container.querySelector('.nop-calendar-confirm-dialog')).toBeNull();
  });

  it('keeps the confirm dialog when confirmOnDrop=true and commits after Confirm', () => {
    const { container, onEventChange } = renderCalendar({ confirmOnDrop: true });
    const sourceEvent = container.querySelector(
      '[data-slot="calendar-event"][data-event-id="e1"]',
    ) as HTMLElement;
    const targetCell = container.querySelector(
      '[data-slot="calendar-cell"][data-date="2026-07-22"][data-resource="r2"]',
    ) as HTMLElement;
    vi.spyOn(document, 'elementFromPoint').mockReturnValue(targetCell);

    fireEvent.pointerDown(sourceEvent, { button: 0, pointerId: 1 });
    dispatchPointer('pointermove');
    dispatchPointer('pointerup');

    expect(onEventChange).not.toHaveBeenCalled();
    const dialog = container.querySelector('.nop-calendar-confirm-dialog');
    expect(dialog).toBeTruthy();

    const buttons = Array.from(dialog!.querySelectorAll('button'));
    const confirmButton = buttons[buttons.length - 1] as HTMLButtonElement;
    act(() => {
      fireEvent.click(confirmButton);
    });

    expect(onEventChange).toHaveBeenCalledTimes(1);
    expect(onEventChange).toHaveBeenCalledWith(
      expect.objectContaining({ eventId: 'e1', toDate: '2026-07-22', toResource: 'r2' }),
      expect.anything(),
    );
  });

  it('does not crash or fake a move when no onEventChange handler is configured', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { container } = render(
      React.createElement(Calendar, {
        id: 'cal-drop-nohandler',
        path: 'test',
        templateNode: { schema: {} } as any,
        node: {} as any,
        props: {
          events: mockEvents,
          resources: mockResources,
          date: '2026-07-20',
        } as any,
        meta: { visible: true, disabled: false } as any,
        regions: {} as any,
        events: {} as any,
        reactions: {} as any,
        helpers: {} as any,
      }),
    );
    const sourceEvent = container.querySelector(
      '[data-slot="calendar-event"][data-event-id="e1"]',
    ) as HTMLElement;
    const targetCell = container.querySelector(
      '[data-slot="calendar-cell"][data-date="2026-07-22"][data-resource="r2"]',
    ) as HTMLElement;
    vi.spyOn(document, 'elementFromPoint').mockReturnValue(targetCell);

    fireEvent.pointerDown(sourceEvent, { button: 0, pointerId: 1 });
    dispatchPointer('pointermove');
    dispatchPointer('pointerup');

    // The rendered event is controlled by the host `events` prop, so it must
    // stay on its original date; the missing handler is reported once.
    expect(container.querySelector('[data-event-id="e1"]')).toBeTruthy();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('onEventChange');
  });

  it('does not commit a same-cell drop', () => {
    const { container, onEventChange } = renderCalendar({});
    const sourceEvent = container.querySelector(
      '[data-slot="calendar-event"][data-event-id="e1"]',
    ) as HTMLElement;
    const sourceCell = container.querySelector(
      '[data-slot="calendar-cell"][data-date="2026-07-21"][data-resource="r1"]',
    ) as HTMLElement;
    vi.spyOn(document, 'elementFromPoint').mockReturnValue(sourceCell);

    fireEvent.pointerDown(sourceEvent, { button: 0, pointerId: 1 });
    dispatchPointer('pointermove');
    dispatchPointer('pointerup');

    expect(onEventChange).not.toHaveBeenCalled();
    expect(container.querySelector('.nop-calendar-confirm-dialog')).toBeNull();
  });
});

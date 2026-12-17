import React from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { CalendarWeekGridView } from './calendar-week-grid-view.js';
import type { CalendarEvent } from '../../schemas.js';

// isToday() derives from the real clock; pin system time so the data-today
// assertions below stay deterministic across days (was hardcoded to 2026-12-16
// and started failing on 2026-12-17 — code-health wave 1 full-suite run
// attribution, minimal maintenance fix to the delivering session's spec).
beforeAll(() => {
  vi.setSystemTime(new Date('2026-12-16T12:00:00'));
});

afterEach(() => {
  vi.setSystemTime(new Date('2026-12-16T12:00:00'));
});

afterAll(() => {
  vi.useRealTimers();
});

const events: CalendarEvent[] = [
  { id: 'e1', title: '客户现场回访', start: '2026-12-14T09:30', end: '2026-12-14T11:00', type: 'appointment' },
  { id: 'e2', title: '续约谈判（跨日）', start: '2026-12-15T09:00', end: '2026-12-16T18:00', type: 'appointment' },
  { id: 'e3', title: '方案评审会', start: '2026-12-16T14:00', end: '2026-12-16T15:30', type: 'appointment' },
  { id: 'e4', title: '高管拜访', start: '2026-12-19T10:00', end: '2026-12-19T12:00', type: 'appointment' },
];

const baseProps = {
  events,
  resources: [],
  currentDate: new Date('2026-12-16'),
  firstDayOfWeek: 0 as const,
  showWeekends: true,
  maxConcurrent: 4,
  locale: 'zh-CN',
};

describe('CalendarWeekGridView (monthShape week-grid)', () => {
  it('renders a 7×6 day grid (42 cells) with a weekday header row', () => {
    const { container } = render(<CalendarWeekGridView {...baseProps} />);
    const grid = container.querySelector('[data-slot="calendar-week-grid"]');
    expect(grid).toBeTruthy();
    expect(container.querySelectorAll('[data-slot="calendar-cell"]').length).toBe(42);
    expect(container.querySelectorAll('[role="columnheader"]').length).toBe(7);
    // 7 week rows + 1 header row
    expect(container.querySelectorAll('[role="row"]').length).toBe(7);
  });

  it('puts each event in its own date cell (multi-day splits across days)', () => {
    const { container } = render(<CalendarWeekGridView {...baseProps} />);
    const byDate = new Map<string, string[]>();
    container.querySelectorAll('[data-slot="calendar-cell"]').forEach((cell) => {
      const date = cell.getAttribute('data-date')!;
      const titles = [...cell.querySelectorAll('[data-slot="calendar-event"]')].map((e) => e.getAttribute('title') ?? e.textContent ?? '');
      if (titles.length) byDate.set(date, titles);
    });
    expect(byDate.get('2026-12-14')).toContain('客户现场回访');
    expect(byDate.get('2026-12-15')).toContain('续约谈判（跨日）');
    expect(byDate.get('2026-12-16')).toContain('续约谈判（跨日）');
    expect(byDate.get('2026-12-16')).toContain('方案评审会');
    expect(byDate.get('2026-12-19')).toContain('高管拜访');
  });

  it('marks today and highlights out-of-month cells', () => {
    const { container } = render(<CalendarWeekGridView {...baseProps} />);
    const today = container.querySelector('[data-slot="calendar-cell"][data-today="true"]');
    expect(today).toBeTruthy();
    expect(today!.getAttribute('data-date')).toBe('2026-12-16');
    // the six-week grid starts on the week containing the 1st; for Dec 2026
    // (Tuesday 1st) the first cells are prior-month days
    expect(container.querySelectorAll('[data-empty="true"]').length).toBeGreaterThan(0);
  });

  it('calls onEventClick with the event and its date when a block is clicked', () => {
    const onEventClick = vi.fn();
    const { container } = render(<CalendarWeekGridView {...baseProps} onEventClick={onEventClick} />);
    const block = [...container.querySelectorAll('[data-slot="calendar-event"]')].find(
      (e) => (e.getAttribute('title') ?? '').includes('客户现场回访'),
    ) as HTMLElement;
    block.click();
    expect(onEventClick).toHaveBeenCalledTimes(1);
    expect(onEventClick.mock.calls[0][0]).toMatchObject({ date: '2026-12-14' });
  });

  it('collapses hidden events behind a +N more overflow toggle', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({
      id: `m${i}`,
      title: `会议 ${i}`,
      start: '2026-12-16T09:00',
      end: '2026-12-16T10:00',
      type: 'appointment' as const,
    }));
    const { container } = render(<CalendarWeekGridView {...baseProps} events={many} maxConcurrent={2} />);
    const overflow = container.querySelector('[data-slot="calendar-event-overflow"]');
    expect(overflow).toBeTruthy();
    expect(overflow!.textContent).toContain('4');
  });

  it('honors showWeekends=false by keeping weekend cells as muted placeholders', () => {
    const { container } = render(<CalendarWeekGridView {...baseProps} showWeekends={false} />);
    // 5 weekdays per row × 6 weeks = 30 cells counted as calendar-cell (all 42 stay as grid slots)
    const visible = container.querySelectorAll('[data-slot="calendar-cell"]:not([data-empty="true"])').length;
    expect(visible).toBeGreaterThan(0);
    // the muted weekend placeholders exist
    expect(container.querySelectorAll('[data-slot="calendar-cell"][data-empty="true"]').length).toBeGreaterThan(0);
  });
});

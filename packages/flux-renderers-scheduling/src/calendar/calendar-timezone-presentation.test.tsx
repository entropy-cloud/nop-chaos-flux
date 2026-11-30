import { afterAll, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { render } from '@testing-library/react';
import { formatDate } from './utils/calendar-date-utils.js';
import { CalendarHeader } from './components/calendar-header.js';
import { CalendarDayView } from './components/calendar-day-view.js';
import { CalendarWeekView } from './components/calendar-week-view.js';
import { CalendarGridView } from './components/calendar-grid-view.js';

declare const process: {
  env: Record<string, string | undefined>;
};

const origTz = process.env.TZ;
process.env.TZ = 'America/New_York';

afterAll(() => {
  process.env.TZ = origTz;
});

describe('Calendar UTC-midnight presentation formatting under negative UTC offset (P1-MA2.2-002)', () => {
  const dec1Utc = new Date(Date.UTC(2026, 11, 1)); // 2026-12-01T00:00:00.000Z (Tuesday)

  it('verifies worker timezone precondition is America/New_York', () => {
    expect(new Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('America/New_York');
  });

  it('formatDate formats UTC-midnight date without shifting to previous local day', () => {
    expect(formatDate(dec1Utc, 'en-US')).toBe('12/01/2026');
  });

  it('CalendarHeader renders December 2026 in month view and December 1, 2026 in day view', () => {
    const nav = {
      currentDate: dec1Utc,
      dateRange: { start: dec1Utc, end: dec1Utc },
      goPrev: vi.fn(),
      goNext: vi.fn(),
      goToday: vi.fn(),
      goToDate: vi.fn(),
    };

    const { rerender, getByRole } = render(
      React.createElement(CalendarHeader, {
        currentDate: dec1Utc,
        activeView: 'month',
        navigation: nav,
        onViewChange: vi.fn(),
        locale: 'en-US',
      }),
    );
    expect(getByRole('heading', { level: 2 }).textContent).toBe('December 2026');

    rerender(
      React.createElement(CalendarHeader, {
        currentDate: dec1Utc,
        activeView: 'day',
        navigation: nav,
        onViewChange: vi.fn(),
        locale: 'en-US',
      }),
    );
    expect(getByRole('heading', { level: 2 }).textContent).toBe('December 1, 2026');
  });

  it('CalendarDayView formats rowheader using UTC date parts', () => {
    const { container } = render(
      React.createElement(CalendarDayView, {
        events: [],
        resources: [],
        currentDate: dec1Utc,
        maxConcurrent: 4,
        dayStartHour: 8,
        dayEndHour: 12,
        locale: 'en-US',
      }),
    );
    const headerCell = container.querySelector('[role="rowheader"][data-date="2026-12-01"]');
    expect(headerCell?.textContent).toContain('December 1');
    expect(headerCell?.textContent).toContain('Tuesday');
  });

  it('CalendarWeekView formats columnheader aria-label using UTC date parts', () => {
    const { container } = render(
      React.createElement(CalendarWeekView, {
        events: [],
        resources: [],
        currentDate: dec1Utc,
        firstDayOfWeek: 0,
        showWeekends: true,
        maxConcurrent: 4,
        dayStartHour: 8,
        dayEndHour: 12,
        locale: 'en-US',
      }),
    );
    const dec1Header = container.querySelector('[role="columnheader"][data-date="2026-12-01"]');
    expect(dec1Header?.getAttribute('aria-label')).toContain('December 1');
    expect(dec1Header?.getAttribute('aria-label')).toContain('Tuesday');
  });

  it('CalendarGridView formats weekday headers and cell aria-label using UTC date parts', () => {
    const { container } = render(
      React.createElement(CalendarGridView, {
        currentDate: dec1Utc,
        firstDayOfWeek: 0,
        locale: 'en-US',
      }),
    );
    const weekdayHeaders = Array.from(container.querySelectorAll('[role="columnheader"]')).map((el) => el.textContent);
    expect(weekdayHeaders[0]).toBe('Sun');

    const dec1Cell = container.querySelector('[data-slot="calendar-grid-cell"][data-date="2026-12-01"]');
    expect(dec1Cell?.getAttribute('aria-label')).toBe('12/01/2026');
  });
});

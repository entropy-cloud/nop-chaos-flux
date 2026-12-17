import React, { useMemo, useRef, useState } from 'react';
import type { RenderRegionHandle } from '@nop-chaos/flux-core';
import { cn } from '@nop-chaos/ui';
import { t } from '@nop-chaos/flux-i18n';
import type { CalendarEvent, CalendarResource } from '../../schemas.js';
import {
  formatDate,
  formatUTCDate,
  getSixWeekGrid,
  isToday,
  toISODateString,
} from '../utils/calendar-date-utils.js';
import { positionEventsInMonth } from '../utils/calendar-layout-utils.js';
import { moveGridFocus } from '../grid-roving-focus.js';
import { CalendarEventBlock } from './calendar-event-block.js';

interface CalendarWeekGridViewProps {
  events: CalendarEvent[];
  resources: CalendarResource[];
  currentDate: Date;
  firstDayOfWeek: 0 | 1;
  showWeekends: boolean;
  maxConcurrent: number;
  eventTemplate?: RenderRegionHandle;
  onEventClick?: (payload: { event: CalendarEvent; resource?: CalendarResource; date: string }) => void;
  onDragStart?: (event: CalendarEvent, pointerEvent: React.PointerEvent) => void;
  onCellDragStart?: (date: string, resourceId: string, pointerEvent: React.PointerEvent) => void;
  onCellKeyboardCreate?: (date: string, resourceId: string) => void;
  onEventKeyDown?: (e: React.KeyboardEvent, event: CalendarEvent) => void;
  dragCreatePreview?: { resource: string; from: string; to: string } | null;
  eventClassName?: string;
  locale?: string;
}

/**
 * Standard month calendar: 7 columns × 6 week rows (getSixWeekGrid, 42 days)
 * with events rendered inside day cells (+N more overflow). This is the
 * "month calendar with events" shape — distinct from:
 *  - monthShape:'resource' (resource rows × 31 day columns, the scheduling
 *    matrix; a single default resource collapses into one 31-column strip),
 *  - monthShape:'grid' (Booker-style date-selection grid, no events).
 * Reference shapes: react-big-calendar Month / schedule-x month-grid.
 */
export function CalendarWeekGridView({
  events,
  resources,
  currentDate,
  firstDayOfWeek = 0,
  showWeekends = true,
  maxConcurrent = 4,
  eventTemplate,
  onEventClick,
  onDragStart,
  onCellDragStart,
  onCellKeyboardCreate,
  onEventKeyDown,
  dragCreatePreview,
  eventClassName,
  locale = 'en-US',
}: CalendarWeekGridViewProps) {
  const days = useMemo(() => getSixWeekGrid(currentDate, firstDayOfWeek), [currentDate, firstDayOfWeek]);
  const weekdays = days.slice(0, 7);

  // Events bucket: resourceId → dateStr → EventBlock[]. The single-resource
  // normalization ('' / '_default' → '_default') matches the resource shape,
  // so one shared positionEventsInMonth call serves every shape.
  const positionedMap = useMemo(
    () =>
      positionEventsInMonth({
        events,
        resources: resources.length > 0 ? resources : [{ id: '_default' }],
        dateRange: { start: days[0], end: days[days.length - 1] },
        maxConcurrent,
      }),
    [events, resources, days, maxConcurrent],
  );

  const effectiveResourceId = resources.length === 1 ? resources[0].id : '_default';
  const eventsForDay = (dateStr: string) => {
    const dateMap = positionedMap.get(effectiveResourceId) ?? positionedMap.get('_default');
    return dateMap?.get(dateStr) ?? [];
  };

  const [focusedCell, setFocusedCell] = useState<string | null>(null);
  const [expandedCells, setExpandedCells] = useState<Set<string>>(() => new Set());
  const gridRef = useRef<HTMLDivElement>(null);

  const toggleCellExpansion = (cellKey: string) => {
    setExpandedCells((prev) => {
      const next = new Set(prev);
      if (next.has(cellKey)) next.delete(cellKey);
      else next.add(cellKey);
      return next;
    });
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLElement>,
    dateStr: string,
    resourceId: string,
  ) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onCellKeyboardCreate?.(dateStr, resourceId);
      return;
    }
    moveGridFocus(e, {
      selector: '[data-slot="calendar-cell"]:not([data-empty])',
      colStride: 1,
      rowStride: 7,
      onMove: (target) => {
        const nextDate = target.getAttribute('data-date');
        if (nextDate) setFocusedCell(nextDate);
      },
    });
  };

  const handleEventKeyDown = (e: React.KeyboardEvent, event: CalendarEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onEventClick?.({ event, date: event.start.split('T')[0] ?? event.start });
      return;
    }
    onEventKeyDown?.(e, event);
  };

  const weekRows: React.ReactNode[] = [];
  for (let w = 0; w < 6; w += 1) {
    const weekDays = days.slice(w * 7, w * 7 + 7);
    weekRows.push(
      <div key={w} role="row" className="flex flex-1 min-h-0">
        {weekDays.map((day) => {
          const dateStr = toISODateString(day);
          const isCurrentMonth = day.getUTCMonth() === currentDate.getUTCMonth();
          const weekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
          const today = isToday(day);
          const dayEvents = eventsForDay(dateStr);
          const isExpanded = expandedCells.has(dateStr);
          const cellKey = dateStr;
          const visibleEvents = dayEvents.filter((pe) => !pe.overflowCount);
          const overflowCount = dayEvents.find((pe) => pe.overflowCount)?.overflowCount ?? 0;
          const tabIndex = focusedCell === dateStr ? 0 : -1;

          if (!showWeekends && weekend) {
            return (
              <div
                key={dateStr}
                data-slot="calendar-cell"
                data-date={dateStr}
                data-empty="true"
                className="flex-1 min-w-0 min-h-0 bg-[var(--color-muted)]"
              />
            );
          }

          return (
            <div
              key={dateStr}
              role="gridcell"
              tabIndex={tabIndex}
              aria-label={`${formatDate(day, locale)}${today ? ', today' : ''}${weekend ? ', weekend' : ''}`}
              aria-current={today ? 'date' : undefined}
              data-slot="calendar-cell"
              data-date={dateStr}
              data-resource={effectiveResourceId}
              data-empty={!isCurrentMonth ? 'true' : undefined}
              data-weekend={weekend && !today ? 'true' : undefined}
              data-today={today ? 'true' : undefined}
              data-drag-preview={
                dragCreatePreview &&
                dragCreatePreview.resource === effectiveResourceId &&
                dateStr >= dragCreatePreview.from &&
                dateStr <= dragCreatePreview.to
                  ? 'true'
                  : undefined
              }
              className={cn(
                'flex min-w-0 flex-1 flex-col gap-0.5 overflow-hidden border-r border-b p-1 last:border-r-0 min-h-[96px]',
                today && 'font-semibold',
                !isCurrentMonth && 'text-muted-foreground/50',
              )}
              onPointerDown={(pe) => onCellDragStart?.(dateStr, effectiveResourceId, pe)}
              onKeyDown={(e) => handleCellKeyDown(e, dateStr, effectiveResourceId)}
            >
              <div className="flex items-center justify-between shrink-0">
                <span
                  className={cn(
                    'text-xs leading-5',
                    today && 'inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--color-primary)] text-[var(--color-primary-foreground)]',
                  )}
                >
                  {day.getUTCDate()}
                </span>
              </div>
              <div className="relative flex-1 min-h-0 flex flex-col gap-0.5">
                {isExpanded ? (
                  <div
                    data-slot="calendar-cell-expanded"
                    className="absolute inset-0 z-10 overflow-y-auto rounded-md border bg-background shadow-sm"
                  >
                    {visibleEvents.map((pe) => (
                      <button
                        key={pe.eventId}
                        type="button"
                        data-slot="calendar-cell-expanded-event"
                        data-event-id={pe.event.id}
                        className="block w-full truncate px-1 py-0.5 text-left text-[10px] hover:bg-muted"
                        onClick={() => onEventClick?.({ event: pe.event, date: dateStr })}
                      >
                        {pe.event.title}
                      </button>
                    ))}
                    <button
                      type="button"
                      data-slot="calendar-event-overflow"
                      aria-expanded="true"
                      className="w-full text-center text-[10px] text-muted-foreground hover:underline"
                      onClick={() => toggleCellExpansion(cellKey)}
                    >
                      {t('scheduling.calendar.less')}
                    </button>
                  </div>
                ) : (
                  <>
                    {visibleEvents.map((pe) => (
                      <div key={`${pe.eventId}-${dateStr}`} className="relative h-5 shrink-0">
                        <CalendarEventBlock
                          positionedEvent={{ ...pe, left: 0, width: 100 }}
                          dateStr={dateStr}
                          eventTemplate={eventTemplate}
                          onEventClick={({ event, date }) => onEventClick?.({ event, date })}
                          onPointerDown={(e) => {
                            if (e.button !== 0) return;
                            e.preventDefault();
                            onDragStart?.(pe.event, e);
                          }}
                          onKeyDown={handleEventKeyDown}
                          className={eventClassName}
                        />
                      </div>
                    ))}
                    {overflowCount > 0 && (
                      <button
                        type="button"
                        data-slot="calendar-event-overflow"
                        aria-expanded="false"
                        className="w-full shrink-0 text-left text-[10px] text-muted-foreground hover:underline"
                        onClick={() => toggleCellExpansion(cellKey)}
                      >
                        +{overflowCount} {t('scheduling.calendar.more')}
                      </button>
                    )}
                    {visibleEvents.length === 0 && overflowCount === 0 && (
                      <div className="flex-1 min-h-3" />
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>,
    );
  }

  return (
    <div
      ref={gridRef}
      data-slot="calendar-week-grid"
      role="grid"
      aria-label={t('scheduling.calendar.monthViewLabel')}
      className="flex flex-1 min-h-0 flex-col"
    >
      <div role="row" className="flex shrink-0 border-b">
        {weekdays.map((day) => (
          <div
            key={toISODateString(day)}
            role="columnheader"
            className="flex-1 text-center text-xs font-medium text-muted-foreground py-1 calendar-weekday-header"
          >
            {formatUTCDate(day, locale, { weekday: 'short' })}
          </div>
        ))}
      </div>
      <div role="rowgroup" className="flex min-h-0 flex-1 flex-col">
        {weekRows}
      </div>
    </div>
  );
}

import React from 'react';
import { Button, cn } from '@nop-chaos/ui';
import { t } from '@nop-chaos/flux-i18n';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import type { CalendarView } from '../../schemas.js';
import type { CalendarNavigationResult } from '../hooks/use-calendar-navigation.js';
import { formatUTCDate } from '../utils/calendar-date-utils.js';

export interface CalendarHeaderProps {
  currentDate: Date;
  activeView: CalendarView;
  navigation: CalendarNavigationResult;
  onViewChange: (view: CalendarView) => void;
  className?: string;
  locale?: string;
}

function formatPeriodLabel(date: Date, view: CalendarView, locale: string = 'en-US'): string {
  switch (view) {
    case 'month':
      return formatUTCDate(date, locale, { year: 'numeric', month: 'long' });
    case 'week':
      return formatUTCDate(date, locale, { month: 'short', day: 'numeric' });
    case 'day':
      return formatUTCDate(date, locale, { year: 'numeric', month: 'long', day: 'numeric' });
  }
}

const VIEW_OPTIONS: { value: CalendarView; labelKey: string }[] = [
  { value: 'month', labelKey: 'scheduling.calendar.viewMonth' },
  { value: 'week', labelKey: 'scheduling.calendar.viewWeek' },
  { value: 'day', labelKey: 'scheduling.calendar.viewDay' },
];

export function CalendarHeader({
  currentDate,
  activeView,
  navigation,
  onViewChange,
  className,
  locale = 'en-US',
}: CalendarHeaderProps) {
  return (
    <div
      data-slot="calendar-header"
      className={cn('flex items-center justify-between px-4 py-2 border-b', className)}
    >
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={navigation.goPrev}
          className="hover:bg-accent"
          aria-label={t('scheduling.previous')}
        >
          <ChevronLeftIcon className="size-4" aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={navigation.goToday}
          className="text-xs"
        >
          {t('scheduling.today')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={navigation.goNext}
          className="hover:bg-accent"
          aria-label={t('scheduling.next')}
        >
          <ChevronRightIcon className="size-4" aria-hidden="true" />
        </Button>
        <h2 className="text-base font-semibold ml-2">
          {formatPeriodLabel(currentDate, activeView, locale)}
        </h2>
      </div>

      <div className="flex items-center gap-1 bg-muted rounded-lg p-0.5">
        {VIEW_OPTIONS.map((opt) => (
          <Button
            key={opt.value}
            variant={activeView === opt.value ? 'default' : 'ghost'}
            size="sm"
            onClick={() => onViewChange(opt.value)}
            aria-pressed={activeView === opt.value}
            className={cn(
              'text-xs px-3',
              activeView === opt.value ? '' : 'hover:bg-accent',
            )}
          >
            {t(opt.labelKey)}
          </Button>
        ))}
      </div>
    </div>
  );
}

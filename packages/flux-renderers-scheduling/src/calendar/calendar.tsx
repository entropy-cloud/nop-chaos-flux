/**
 * State management rationale for Calendar (hooks-based):
 * Calendar state is highly localized — view selection (month/week/day), date
 * navigation, drag interaction, and virtual scrolling each belong to isolated
 * concerns. Custom hooks (useCalendarState, useCalendarDrag, etc.) keep each
 * concern self-contained without a global store or Context. This avoids
 * unnecessary re-renders when only one axis of state changes.
 * Gantt uses Zustand + Context (deeper tree, cross-component subscriptions).
 * Kanban uses useState + imperative callbacks (flatter tree, snapshot undo).
 */
import React, { useImperativeHandle, useRef, useState, useEffect, useMemo, useCallback } from 'react';
import type { RendererComponentProps, ComponentHandle } from '@nop-chaos/flux-core';
import { reportRuntimeHostIssue } from '@nop-chaos/flux-core';
import { useCurrentComponentRegistry, useRenderScope, useRendererRuntime } from '@nop-chaos/flux-react';
import { Button, Skeleton, cn } from '@nop-chaos/ui';
import { t } from '@nop-chaos/flux-i18n';
import { Calendar as CalendarIcon } from 'lucide-react';
import type { CalendarSchema, CalendarView, CalendarEvent, CalendarResource } from '../schemas.js';
import { useCalendarState } from './hooks/use-calendar-state.js';
import { useCalendarNavigation } from './hooks/use-calendar-navigation.js';
import { useCalendarVirtualizer } from './hooks/use-calendar-virtualizer.js';
import { useCalendarDrag } from './hooks/use-calendar-drag.js';
import { useCalendarDragCreate } from './hooks/use-calendar-drag-create.js';
import { CalendarHeader } from './components/calendar-header.js';
import { CalendarMonthView } from './components/calendar-month-view.js';
import { CalendarGridView } from './components/calendar-grid-view.js';
import { CalendarWeekGridView } from './components/calendar-week-grid-view.js';
import { CalendarWeekView } from './components/calendar-week-view.js';
import { CalendarDayView } from './components/calendar-day-view.js';
import { CalendarConfirmDialog } from './components/calendar-confirm-dialog.js';
import { CalendarDragTypeSelector } from './components/calendar-drag-type-selector.js';
import { useCalendarExport } from './hooks/use-calendar-export.js';
import { useCalendarOwnership } from './hooks/use-calendar-ownership.js';
import { useCalendarConfirmDialog } from './hooks/use-calendar-confirm-dialog.js';
import { parseISODate, flattenResources , localCalendarDayToday } from './utils/calendar-date-utils.js';
import './utils/calendar-print.css';
import { useSchedulingEventCtx } from '../shared/scheduling-event-ctx.js';
import { escapeCssAttrValue } from '../shared/css-escape.js';

export interface CalendarHandle {
  goNext: () => void;
  goPrev: () => void;
  goToday: () => void;
  setView: (view: CalendarView) => void;
  scrollToDate: (date: string) => void;
  exportToPNG?: (element?: HTMLElement | null, fileName?: string, signal?: AbortSignal) => Promise<void>;
  exportToPrint?: () => void;
}

// N2/R2（plan 481 review Major-1）：未定义 calendar 色变量第三消费点消除——
// 拖拽创建类型选择器与新建事件的 color 注入改走语义 token（与 calendar.css
// [data-event-type] 规则同映射，dark 自适应）。
const DEFAULT_SHIFT_TYPES = [
  { type: 'shift', label: t('scheduling.calendar.morningShift'), color: 'var(--color-success)' },
  { type: 'leave', label: t('scheduling.calendar.leave'), color: 'var(--color-destructive)' },
  { type: 'appointment', label: t('scheduling.calendar.appointment'), color: 'var(--color-primary)' },
  { type: 'maintenance', label: t('scheduling.calendar.maintenance'), color: 'var(--color-warning)' },
];

export function Calendar(props: RendererComponentProps<CalendarSchema> & { ref?: React.Ref<CalendarHandle> }) {
  const { ref, props: resolved, meta, regions, events, helpers: _helpers } = props;
  const runtime = useRendererRuntime();

  const eventsRef = useRef(events);
  useEffect(() => { eventsRef.current = events; }, [events]);
  const reactionsRef = useRef(props.reactions);
  useEffect(() => { reactionsRef.current = props.reactions; }, [props.reactions]);

  const initialDate = resolved.date
    ? (parseISODate(resolved.date as string) ?? localCalendarDayToday())
    : localCalendarDayToday();
  const initialView = (resolved.view as CalendarView) ?? 'month';
  const firstDayOfWeek = (resolved.firstDayOfWeek as 0 | 1) ?? 1;
  const showWeekends = resolved.showWeekends !== false;
  const maxConcurrent = (resolved.maxConcurrent as number) ?? 4;
  const showCrossDayLines = resolved.showCrossDayLines !== false;

  const locale = (resolved.locale as string) ?? (typeof navigator !== 'undefined' ? navigator.language : 'en-US');

  const legacyEventsField = (resolved as { data?: CalendarSchema['events'] }).data;
  const eventsData = (resolved.events as CalendarSchema['events']) ?? legacyEventsField ?? [];
  const resourcesData = useMemo(() => (resolved.resources as CalendarSchema['resources']) ?? [], [resolved.resources]);
  if (legacyEventsField != null && resolved.events == null && typeof console !== 'undefined') {
    console.warn('Calendar: `data` field is deprecated, use `events` instead');
  }

  const dayStartHour = 8;
  const dayEndHour = 20;

  const calendarRef = useRef<HTMLDivElement | null>(null);
  const calendarExport = useCalendarExport(calendarRef);

  const viewOwnership = (resolved.viewOwnership as string) ?? 'local';
  const dateOwnership = (resolved.dateOwnership as string) ?? 'local';
  const viewStatePath = resolved.viewStatePath as string | undefined;
  const dateStatePath = resolved.dateStatePath as string | undefined;

  const scope = useRenderScope();

  const eventCtx = useSchedulingEventCtx(scope);

  const { controlledView, controlledDate } = useCalendarOwnership(resolved as Record<string, unknown>);

  const { currentDate, dateRange, activeView, setCurrentDate, setActiveView } = useCalendarState({
    initialDate,
    initialView,
    firstDayOfWeek,
    controlledView,
    controlledDate,
    onDateChange: (date: Date) => {
      if (dateOwnership === 'scope' && dateStatePath && scope) {
        scope.merge({ [dateStatePath]: date.toISOString().split('T')[0] });
      }
      const payload = { date: date.toISOString(), view: activeView };
      void events.onDateChange?.(payload, eventCtx(payload));
    },
    onViewChange: (view: CalendarView) => {
      if (viewOwnership === 'scope' && viewStatePath && scope) {
        scope.merge({ [viewStatePath]: view });
      }
      const payload = { view, date: currentDate.toISOString() };
      void events.onViewChange?.(payload, eventCtx(payload));
    },
  });

  const navigation = useCalendarNavigation({
    currentDate,
    activeView,
    onDateChange: setCurrentDate,
  });

  useEffect(() => {
    const ev = eventsRef.current;
    void ev.onMount?.({}, eventCtx({}));
    const loadPromise = ev.loadAction?.({}, eventCtx({}));
    if (loadPromise) {
      // CR P2-4: loadAction is a fire-and-forget data-load hook; a rejection
      // must not go silent (unhandled rejection). Surface it through the host
      // runtime issue channel (env.notify → user-visible error toast), same
      // surface as the form renderer's init/load action error reporting.
      loadPromise.catch((error) => {
        reportRuntimeHostIssue({
          env: runtime.env,
          level: 'error',
          message:
            error instanceof Error
              ? t('flux.scheduling.calendar.loadActionFailedDetail', { message: error.message })
              : t('flux.scheduling.calendar.loadActionFailed'),
          error,
          phase: 'action',
          path: props.path,
        });
      });
    }
    return () => {
      void ev.onUnmount?.({}, eventCtx({}));
    };
  }, [eventCtx, props.path, runtime.env]);

  useImperativeHandle(
    ref,
    () => ({
      goNext: navigation.goNext,
      goPrev: navigation.goPrev,
      goToday: navigation.goToday,
      setView: (view: CalendarView) => setActiveView(view),
      scrollToDate: (date: string) => {
        const parsed = parseISODate(date);
        if (parsed) setCurrentDate(parsed);
      },
      exportToPNG: calendarExport.exportToPNG,
      exportToPrint: calendarExport.exportToPrint,
    }),
    [navigation, setActiveView, setCurrentDate, calendarExport],
  );

  // CX-9 / reaction contract: activate the declared reaction plans so
  // schema-declared print/exportPNG/importICal/exportToICal actions fire.
  // 22-05: print/exportPNG 经组件句柄 invoke 路径派发（对齐 gantt.tsx:417-419
  // 先例）；importICal/exportToICal 为 @reserved（future design §12.6，仅 ready）。
  useEffect(() => {
    for (const key of ['print', 'exportPNG', 'importICal', 'exportToICal']) {
      props.reactions[key]?.ready();
    }
  }, [props.reactions]);

  // Component handle registration: makes `component:goNext/goPrev/goToday/
  // setView/scrollToDate/exportToPNG/exportToPrint` actions resolvable
  // (design.md §8 / design-export.md). Fresh closures are read through refs
  // so the handle keeps a stable identity across renders.
  const componentRegistry = useCurrentComponentRegistry();
  const navRef = useRef(navigation);
  useEffect(() => { navRef.current = navigation; });
  const exportRef = useRef(calendarExport);
  useEffect(() => { exportRef.current = calendarExport; });
  const viewStateRef = useRef({ activeView, currentDate });
  useEffect(() => { viewStateRef.current = { activeView, currentDate }; });
  useEffect(() => {
    if (!componentRegistry) return;
    const handle: ComponentHandle = {
      id: props.id,
      type: 'calendar',
      capabilities: {
        invoke(method, payload) {
          switch (method) {
            case 'goNext':
              navRef.current.goNext();
              return { ok: true };
            case 'goPrev':
              navRef.current.goPrev();
              return { ok: true };
            case 'goToday':
              navRef.current.goToday();
              return { ok: true };
            case 'setView': {
              const view = (payload as { view?: CalendarView } | undefined)?.view;
              if (!view) return { ok: false, error: new Error('calendar setView requires a view') };
              setActiveView(view);
              return { ok: true };
            }
            case 'scrollToDate': {
              const date = (payload as { date?: string } | undefined)?.date;
              const parsed = date ? parseISODate(date) : undefined;
              if (!parsed) return { ok: false, error: new Error('calendar scrollToDate requires a valid date') };
              setCurrentDate(parsed);
              return { ok: true };
            }
            case 'exportToPNG': {
              const png = payload as
                | { element?: HTMLElement | null; fileName?: string; signal?: AbortSignal }
                | undefined;
              // 22-05: 句柄 invoke 即派发 schema 声明的 exportPNG reaction
              // （对齐 gantt.tsx:417-419 先例）。Consume the async export so
              // failures never surface as unhandled rejections and the handle
              // reports the true outcome; the same failure is presented in-UI
              // through the calendar export error banner (G4-R2-视角5-02,
              // plan 485 Phase 2 — previously the hook's exportError had zero
              // UI consumers).
              void reactionsRef.current.exportPNG?.dispatch();
              return exportRef.current.exportToPNG(png?.element, png?.fileName, png?.signal).then(
                () => ({ ok: true }),
                (error) => ({ ok: false, error }),
              );
            }
            case 'exportToPrint':
              // 22-05: 句柄 invoke 即派发 schema 声明的 print reaction。
              exportRef.current.exportToPrint();
              void reactionsRef.current.print?.dispatch();
              return { ok: true };
            default:
              return { ok: false, error: new Error(`Unsupported calendar method: ${method}`) };
          }
        },
        hasMethod(method) {
          return ['goNext', 'goPrev', 'goToday', 'setView', 'scrollToDate', 'exportToPNG', 'exportToPrint'].includes(method);
        },
        listMethods() {
          return ['goNext', 'goPrev', 'goToday', 'setView', 'scrollToDate', 'exportToPNG', 'exportToPrint'];
        },
        getDebugData() {
          const state = viewStateRef.current;
          return { view: state.activeView, date: state.currentDate.toISOString().slice(0, 10) };
        },
      },
    };
    return componentRegistry.register(handle, { cid: meta.cid });
  }, [componentRegistry, props.id, meta.cid, setActiveView, setCurrentDate]);

  const { confirmDialog, handleSwapConfirm, cancelSwap, setConfirmDialog } = useCalendarConfirmDialog();

  const getCellFromPoint = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y);
    if (!el || !calendarRef.current?.contains(el)) return null;
    const cell = el.closest('[data-slot="calendar-cell"]');
    if (!cell) return null;
    const date = cell.getAttribute('data-date');
    const resourceId = cell.getAttribute('data-resource');
    if (!date || !resourceId) return null;
    return { date, resourceId };
  };

  // C-D1/C-D2: default commits on drop (mainstream calendar + design §12.1);
  // confirmOnDrop=true keeps the legacy confirm dialog. Without a consumer
  // handler the event cannot move (controlled events) — say so once instead of
  // silently pretending the drop succeeded.
  const confirmOnDrop = resolved.confirmOnDrop === true;
  const swapWarnedRef = useRef(false);
  const commitSwap = (swapPayload: {
    eventId: string;
    fromResource: string;
    toResource: string;
    fromDate: string;
    toDate: string;
    event: CalendarEvent;
  }) => {
    if (!events.onEventChange) {
      if (!swapWarnedRef.current) {
        swapWarnedRef.current = true;
        console.warn(
          'Calendar: onEventChange is not configured; the dropped event stays in place (controlled events).',
        );
      }
      return;
    }
    // Guard above makes the missing handler observable; the optional call is
    // the repo-wide fire-and-forget dispatch idiom (async-failure scanner).
    void events.onEventChange?.(swapPayload, eventCtx(swapPayload));
  };
  const handleDropCommit = (swapPayload: {
    eventId: string;
    fromResource: string;
    toResource: string;
    fromDate: string;
    toDate: string;
    event: CalendarEvent;
  }) => {
    if (confirmOnDrop) {
      handleSwapConfirm(swapPayload);
      return;
    }
    commitSwap(swapPayload);
  };

  const executeSwap = () => {
    if (!confirmDialog) return;
    const swapPayload = {
      eventId: confirmDialog.event.id,
      fromResource: confirmDialog.event.resourceId ?? '',
      toResource: confirmDialog.targetResource,
      fromDate: confirmDialog.event.start.split('T')[0] ?? confirmDialog.event.start,
      toDate: confirmDialog.targetDate,
      event: confirmDialog.event,
    };
    commitSwap(swapPayload);
    setConfirmDialog(null);
  };

  const handleDragCreateEvent = (p: { title: string; type: string; start: string; end: string; resourceId: string }) => {
    const newEvent: CalendarEvent = { id: `new-${dragCreateCounterRef.current += 1}`, title: p.title, start: p.start, end: p.end, type: p.type, resourceId: p.resourceId, color: DEFAULT_SHIFT_TYPES.find(t => t.type === p.type)?.color };
    const createPayload = { event: newEvent };
    void events.onEventCreate?.(createPayload, eventCtx(createPayload));
  };

  const [keyboardDragEventId, setKeyboardDragEventId] = useState<string | null>(null);
  const dragCreateCounterRef = useRef(0);

  const moveCalendarEvent = (eventId: string, fromResource: string, toResource: string, fromDate: string, toDate: string) => {
    const event = eventsData.find((e) => e.id === eventId);
    if (event) {
      const payload = { eventId, fromResource, toResource, fromDate, toDate, event };
      commitSwap(payload);
    }
  };

  const handleKeyboardMoveEvent = (eventId: string, direction: 'up' | 'down' | 'left' | 'right') => {
    const event = eventsData.find((e) => e.id === eventId);
    if (!event) return;
    const dayDelta = 1;
    const oldStartStr = event.start.split('T')[0];
    const oldEndStr = (event.end || event.start).split('T')[0];
    const oldStart = new Date(oldStartStr);
    if (direction === 'left' || direction === 'right') {
      const sign = direction === 'left' ? -1 : 1;
      const newStart = new Date(oldStart);
      newStart.setUTCDate(newStart.getUTCDate() + sign * dayDelta);
      const newEnd = new Date(oldEndStr);
      newEnd.setUTCDate(newEnd.getUTCDate() + sign * dayDelta);
      moveCalendarEvent(event.id, event.resourceId ?? '', event.resourceId ?? '', oldStartStr, newStart.toISOString().slice(0, 10));
    } else {
      const resourceIdx = resourcesData.findIndex((r) => r.id === event.resourceId);
      // 2-15: unknown resourceId — fail closed (no move). Without this guard,
      // 'down' with resourceIdx === -1 computes targetIdx = 0 and silently
      // lands the event on the first resource.
      if (resourceIdx === -1) return;
      const targetIdx = direction === 'up' ? resourceIdx - 1 : resourceIdx + 1;
      if (targetIdx >= 0 && targetIdx < resourcesData.length) {
        const targetResource = resourcesData[targetIdx];
        moveCalendarEvent(event.id, event.resourceId ?? '', targetResource.id, oldStartStr, oldStartStr);
      }
    }
  };

  const ghostElementRef = useRef<HTMLDivElement | null>(null);
  const handleGhostFrame = useCallback((x: number, y: number) => {
    const ghost = ghostElementRef.current;
    if (!ghost) return;
    ghost.style.left = `${x}px`;
    ghost.style.top = `${y}px`;
  }, []);
  const dragSwap = useCalendarDrag({
    events: eventsData,
    resources: resourcesData,
    onEventChange: handleDropCommit,
    getCellFromPoint,
    onKeyboardMoveEvent: handleKeyboardMoveEvent,
    onGhostFrame: handleGhostFrame,
  });

  const handleEventKeyDown = (e: React.KeyboardEvent, event: CalendarEvent) => {
    if (keyboardDragEventId) {
      const dragActions: Record<string, () => void> = {
        ArrowUp: () => dragSwap.moveKeyboardDrag('up'),
        ArrowDown: () => dragSwap.moveKeyboardDrag('down'),
        ArrowLeft: () => dragSwap.moveKeyboardDrag('left'),
        ArrowRight: () => dragSwap.moveKeyboardDrag('right'),
        Escape: () => { dragSwap.cancelKeyboardDrag(); setKeyboardDragEventId(null); },
        Enter: () => { dragSwap.confirmKeyboardDrop(); setKeyboardDragEventId(null); },
      };
      const action = dragActions[e.key];
      if (action) { e.preventDefault(); action(); }
    } else if (e.key === ' ' || e.key === 'Space') {
      e.preventDefault();
      // [G4-R2-视角10-01] anchor the keyboard drag ghost at the source
      // event's on-screen position instead of the viewport corner.
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      dragSwap.startKeyboardDrag(event, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
      setKeyboardDragEventId(event.id);
    }
  };

  const prevTargetRef = useRef<{ date: string; resource: string } | null>(null);

  useEffect(() => {
    const container = calendarRef.current;
    if (!container) return;
    if (prevTargetRef.current) {
      const { date: pDate, resource: pRes } = prevTargetRef.current;
      const prevEl = container.querySelector(
        `[data-slot="calendar-cell"][data-date="${escapeCssAttrValue(pDate)}"][data-resource="${escapeCssAttrValue(pRes)}"]`,
      );
      if (prevEl) {
        prevEl.removeAttribute('data-drop-target');
        prevEl.removeAttribute('data-drop-valid');
        prevEl.classList.remove('drag-ok', 'drag-conflict');
      }
    }
    const { targetDate, targetResource, active, sourceEvent } = dragSwap.dragState;
    if (!active || !targetDate || !targetResource) { prevTargetRef.current = null; return; }
    prevTargetRef.current = { date: targetDate, resource: targetResource };
    const el = container.querySelector(
      `[data-slot="calendar-cell"][data-date="${escapeCssAttrValue(targetDate)}"][data-resource="${escapeCssAttrValue(targetResource)}"]`,
    );
    if (el) {
      el.setAttribute('data-drop-target', 'true');
      // 与 use-calendar-drag 的 isSameCellTarget 同口径：resourceId 缺省统一为 ''，
      // 避免 validity 标记与 no-op 判定在无资源事件上不一致。
      const isValid =
        targetDate !== sourceEvent?.start.split('T')[0] ||
        targetResource !== (sourceEvent?.resourceId ?? '');
      el.setAttribute('data-drop-valid', String(isValid));
      el.classList.add(isValid ? 'drag-ok' : 'drag-conflict');
      el.classList.remove(isValid ? 'drag-conflict' : 'drag-ok');
    }
  }, [dragSwap.dragState]);

  const dragCreate = useCalendarDragCreate({
    onEventCreate: handleDragCreateEvent,
    getCellFromPoint,
    longPressMs: 500,
  });

  // plan 546 seed-5 (E): expose the in-press drag-create range so the views can
  // mark covered cells with data-drag-preview — pre-fix the press had zero
  // visual feedback and the gesture was undiscoverable.
  const dragCreatePreview = dragCreate.dragCreateState.active &&
    dragCreate.dragCreateState.startDate &&
    dragCreate.dragCreateState.currentDate
    ? (() => {
        const state = dragCreate.dragCreateState;
        const from = state.startDate! <= state.currentDate! ? state.startDate! : state.currentDate!;
        const to = state.startDate! <= state.currentDate! ? state.currentDate! : state.startDate!;
        return { resource: state.startResource ?? '', from, to };
      })()
    : null;

  const displayResources = resourcesData.length === 0
    ? (() => {
        const uniqueIds = [...new Set(eventsData.map((e) => e.resourceId).filter(Boolean))];
        if (uniqueIds.length > 0) {
          return uniqueIds.map((id) => ({ id, text: id, title: id }) as CalendarResource);
        }
        return [{ id: '_default', text: '', title: '' } as CalendarResource];
      })()
    : flattenResources(resourcesData);

  const { scrollRef, virtualItems, totalSize } = useCalendarVirtualizer({
    count: displayResources.length,
  });

  if (!meta.visible) return null;

  if (resolved.loading) {
    const loadingRegion = regions.loading;
    if (loadingRegion) {
      return <div data-slot="calendar" data-testid={meta.testid || undefined} data-cid={meta.cid || undefined}>{loadingRegion.render() as React.ReactNode}</div>;
    }
    return (
      <div data-slot="calendar" data-testid={meta.testid || undefined} data-cid={meta.cid || undefined} className={cn('nop-calendar flex flex-col h-full', meta.className)}>
        <div className="flex gap-2 p-4"><Skeleton className="h-8 w-32" /><Skeleton className="h-8 w-24" /></div>
        <Skeleton className="flex-1 m-2" />
      </div>
    );
  }

  // L4.2: monthShape 'grid' is a pure date-selection surface — it renders with zero events/resources.
  // 2026-12-16: monthShape 'week-grid' is the standard month calendar (7 cols × 6 week
  // rows via getSixWeekGrid) WITH events rendered inside day cells — the shape users
  // expect from Google Calendar / react-big-calendar / schedule-x. 'resource' stays the
  // scheduling matrix (resource rows × 31 day columns).
  const monthShape = resolved.monthShape === 'grid'
    ? 'grid'
    : resolved.monthShape === 'week-grid'
      ? 'week-grid'
      : 'resource';
  if (!resolved.loading && monthShape === 'resource' && eventsData.length === 0 && !resourcesData.length) {
    const emptyRegion = regions.empty;
    if (emptyRegion) {
      return <div data-slot="calendar" data-testid={meta.testid || undefined} data-cid={meta.cid || undefined} className={cn(meta.className, resolved.emptyClassName as string | undefined)}>{emptyRegion.render() as React.ReactNode}</div>;
    }
    return (
      <div data-slot="calendar" data-testid={meta.testid || undefined} data-cid={meta.cid || undefined} className={cn('nop-calendar flex flex-col', meta.className, resolved.emptyClassName as string | undefined)}>
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <CalendarIcon className="text-4xl mb-4 opacity-30" />
          <p className="text-sm">{t('scheduling.noScheduleData')}</p>
        </div>
      </div>
    );
  }

  const onEventClick = (payload: { event: CalendarEvent; resource?: CalendarResource; date: string }) => {
    void events.onEventClick?.(payload, eventCtx(payload));
  };

  const onGridDateSelect = (payload: { date: string; inMonth: boolean }) => {
    void events.onDateSelect?.(payload, eventCtx(payload));
  };

  const bodyRegion = regions.body;
  if (bodyRegion) {
    return (
    <div
      data-slot="calendar"
      inert={meta.disabled === true || undefined}
      aria-disabled={meta.disabled === true || undefined}
      data-disabled={meta.disabled === true ? 'true' : undefined}
      data-testid={meta.testid || undefined}
      data-cid={meta.cid || undefined}
      className={cn('nop-calendar flex flex-col', meta.className)}
    >
      {bodyRegion.render() as React.ReactNode}
    </div>
  );
  }

  return (
    <div
      ref={calendarRef}
      data-slot="calendar"
      role="application"
      aria-label={t('scheduling.calendarCanvasLabel')}
      inert={meta.disabled === true || undefined}
      aria-disabled={meta.disabled === true || undefined}
      data-disabled={meta.disabled === true ? 'true' : undefined}
      className={cn('nop-calendar flex flex-col h-full min-h-0', meta.className, resolved.emptyClassName as string | undefined)}
      data-view={activeView}
      data-date={currentDate.toISOString().split('T')[0]}
      data-testid={meta.testid || undefined}
      data-cid={meta.cid || undefined}
    >
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {t('scheduling.calendar.viewSummary', {
          view: activeView,
          date: currentDate.toISOString().slice(0, 10),
          count: eventsData.length,
        })}
      </div>
      <CalendarHeader
        currentDate={currentDate}
        activeView={activeView}
        navigation={navigation}
        onViewChange={setActiveView}
        className={resolved.headerClassName as string | undefined}
        locale={locale}
      />

      {/* plan 546 seed-5 (E): persistent discoverability hint for the
          long-press drag-create gesture + its keyboard equivalent. Resource
          shape only — monthShape 'grid' hosts are pure date pickers. */}
      {monthShape === 'resource' && (
        <div data-slot="calendar-drag-create-hint" className="px-3 py-1 text-xs text-muted-foreground">
          {t('scheduling.calendar.dragCreateHint')}
        </div>
      )}

      {activeView === 'month' && monthShape === 'grid' && (
        <CalendarGridView
          currentDate={currentDate} firstDayOfWeek={firstDayOfWeek} locale={locale}
          onDateSelect={onGridDateSelect}
        />
      )}

      {activeView === 'month' && monthShape === 'week-grid' && (
        <div className="shrink-0">
          <CalendarWeekGridView
            events={eventsData} resources={displayResources} currentDate={currentDate}
            firstDayOfWeek={firstDayOfWeek} showWeekends={showWeekends}
            maxConcurrent={maxConcurrent} eventTemplate={regions.eventTemplate ?? undefined}
            onEventClick={onEventClick} onDragStart={dragSwap.startDrag}
            onCellDragStart={dragCreate.startCellDrag}
            onCellKeyboardCreate={dragCreate.startKeyboardCreate}
            dragCreatePreview={dragCreatePreview}
            onEventKeyDown={handleEventKeyDown}
            eventClassName={resolved.eventClassName as string | undefined} locale={locale}
          />
        </div>
      )}

      {activeView === 'month' && monthShape === 'resource' && (
        <div ref={scrollRef} className="overflow-auto flex-1 min-h-0">
          <CalendarMonthView
            events={eventsData} resources={displayResources} currentDate={currentDate}
            dateRange={dateRange} firstDayOfWeek={firstDayOfWeek} showWeekends={showWeekends}
            maxConcurrent={maxConcurrent} eventTemplate={regions.eventTemplate ?? undefined}
            onEventClick={onEventClick} virtualItems={virtualItems} totalSize={totalSize}
            onDragStart={dragSwap.startDrag} onCellDragStart={dragCreate.startCellDrag}
            onCellKeyboardCreate={dragCreate.startKeyboardCreate}
            dragCreatePreview={dragCreatePreview}
            showCrossDayLines={showCrossDayLines} onEventKeyDown={handleEventKeyDown}
            eventClassName={resolved.eventClassName as string | undefined} locale={locale}
          />
        </div>
      )}

      {activeView === 'week' && (
        <CalendarWeekView
          events={eventsData} resources={displayResources} currentDate={currentDate}
          firstDayOfWeek={firstDayOfWeek} showWeekends={showWeekends} maxConcurrent={maxConcurrent}
          dayStartHour={dayStartHour} dayEndHour={dayEndHour}
          eventTemplate={regions.eventTemplate ?? undefined} onEventClick={onEventClick}
          onDragStart={dragSwap.startDrag} onEventKeyDown={handleEventKeyDown} locale={locale}
          onCellDragStart={dragCreate.startCellDrag} onCellKeyboardCreate={dragCreate.startKeyboardCreate}
        dragCreatePreview={dragCreatePreview}
        />
      )}

      {activeView === 'day' && (
        <CalendarDayView
          events={eventsData} resources={displayResources} currentDate={currentDate}
          maxConcurrent={maxConcurrent} dayStartHour={dayStartHour} dayEndHour={dayEndHour}
          eventTemplate={regions.eventTemplate ?? undefined} onEventClick={onEventClick}
          onDragStart={dragSwap.startDrag} onEventKeyDown={handleEventKeyDown} locale={locale}
          onCellDragStart={dragCreate.startCellDrag} onCellKeyboardCreate={dragCreate.startKeyboardCreate}
        dragCreatePreview={dragCreatePreview}
        />
      )}

      {dragSwap.dragState.active && (
        <div
          ref={ghostElementRef}
          className="nop-calendar-drag-ghost"
          style={{
            position: 'fixed',
            left: dragSwap.dragState.currentX,
            top: dragSwap.dragState.currentY,
            transform: 'translate(-50%, -50%)',
          }}
        >
          {dragSwap.dragState.sourceEvent?.title ?? ''}
        </div>
      )}

      {dragCreate.showTypeSelector && (
        <CalendarDragTypeSelector
          shiftTypes={DEFAULT_SHIFT_TYPES}
          onSelectType={dragCreate.selectType}
          onDismiss={dragCreate.dismissTypeSelector}
        />
      )}

      {/* G4-R2-视角5-02 (plan 485 Phase 2): the export hook's exportError now
       * has a UI consumer — a dismissible destructive banner inside the
       * calendar root. */}
      {calendarExport.exportError ? (
        <div
          data-slot="calendar-export-error"
          role="alert"
          className="mx-2 mb-2 flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <span className="flex-1">{calendarExport.exportError}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-slot="calendar-export-error-dismiss"
            onClick={calendarExport.clearExportError}
          >
            {t('flux.common.dismiss')}
          </Button>
        </div>
      ) : null}

      {confirmDialog && (
        <CalendarConfirmDialog
          confirmDialog={confirmDialog}
          resourceLabel={(() => {
            // [G4-R4-视角11-01] resolve the display name instead of leaking
            // internal ids (res-*) or the empty-resource placeholder
            // (_default) into the dialog copy.
            const res = displayResources.find((r) => r.id === confirmDialog.targetResource);
            const label = res?.title || res?.text || '';
            if (label) return label;
            return confirmDialog.targetResource === '_default'
              ? t('scheduling.calendar.defaultResource')
              : confirmDialog.targetResource;
          })()}
          onCancel={cancelSwap}
          onConfirm={executeSwap}
        />
      )}
    </div>
  );
}

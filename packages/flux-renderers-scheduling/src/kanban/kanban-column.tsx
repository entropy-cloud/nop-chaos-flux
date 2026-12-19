import React, { useMemo, useRef, useState, useCallback, useEffect } from 'react';
import { cn, Button } from '@nop-chaos/ui';
import { t } from '@nop-chaos/flux-i18n';
import type { RenderRegionHandle, RendererHelpers } from '@nop-chaos/flux-core';
import type { BoardData, BoardItem, KanbanCardConfig } from './kanban.types.js';
import { computeColumnAggregate, type KanbanColumnAggregateConfig } from './kanban-aggregate.js';
import { KanbanColumnHeader } from './kanban-column-header.js';
import { KanbanCard } from './kanban-card.js';
import { useKanbanVirtualizer } from './hooks/use-kanban-virtualizer.js';
import { escapeCssAttrValue } from '../shared/css-escape.js';

export interface KanbanColumnProps {
  column: BoardItem;
  board: BoardData;
  collapsed: boolean;
  onToggleCollapse: (columnId: string) => void;
  configMap?: Record<string, KanbanCardConfig>;
  // WA-scheduling-003 (plan 568): the four region props use the shared
  // RenderRegionHandle instead of hand-rolled narrow shapes (which forced
  // untyped casts at every board → column boundary). The single React.ReactNode
  // boundary cast lives at each render() call site, mirroring the calendar
  // event-template convention.
  columnHeaderRegion?: RenderRegionHandle | null;
  columnHeaderToolbarRegion?: RenderRegionHandle | null;
  cardTemplateRegion?: RenderRegionHandle | null;
  columnFooterRegion?: RenderRegionHandle | null;
  onCardClick?: (cardId: string, columnId: string, index: number) => void;
  onColumnClick?: (columnId: string) => void;
  onAddCard?: (columnId: string) => void;
  onCardRemove?: (cardId: string) => void;
  filterText?: string;
  draggable?: boolean;
  className?: string;
  columnWidth?: number;
  equalWidth?: boolean;
  onResizeStart?: (e: React.PointerEvent, columnId: string) => void;
  onResizeKeyDown?: (e: React.KeyboardEvent, columnId: string) => void;
  minWidth?: number;
  maxWidth?: number;
  virtualize?: boolean;
  wipWarning?: boolean;
  wipText?: string;
  onDragHandleKeyDown?: (e: React.KeyboardEvent, columnId: string) => void;
  columnHeaderClassName?: string;
  cardClassName?: string;
  columnFooterClassName?: string;
  selectedTagIds?: string[];
  filterCardFn?: (card: BoardItem) => boolean;
  helpers?: Pick<RendererHelpers, 'render'>;
  dropTargetCardIndex?: number | null;
  dropClosestEdge?: 'before' | 'after' | null;
  registerColumn?: (el: HTMLElement, columnId: string, cardCount: number) => () => void;
  registerBoardDropZone?: (el: HTMLElement, columnIndex: number) => () => void;
  registerCard?: (el: HTMLElement, cardId: string, columnId: string, index: number) => () => void;
  registerColumnHeader?: (el: HTMLElement, columnId: string) => () => void;
  columnAggregate?: KanbanColumnAggregateConfig;
  onAggregateFallback?: () => void;
}

function KanbanColumnInner({
  column,
  board,
  collapsed,
  onToggleCollapse,
  configMap,
  columnHeaderRegion,
  columnHeaderToolbarRegion,
  cardTemplateRegion,
  columnFooterRegion,
  onCardClick,
  onColumnClick,
  onAddCard,
  onCardRemove,
  filterText,
  draggable,
  className,
  columnWidth,
  equalWidth,
  onResizeStart,
  onResizeKeyDown,
  minWidth,
  maxWidth,
  virtualize,
  wipWarning,
  wipText,
  onDragHandleKeyDown,
  columnHeaderClassName,
  cardClassName,
  columnFooterClassName,
  selectedTagIds,
  filterCardFn,
  helpers,
  dropTargetCardIndex,
  dropClosestEdge,
  registerColumn,
  registerBoardDropZone,
  registerCard,
  registerColumnHeader,
  columnAggregate,
  onAggregateFallback,
}: KanbanColumnProps) {
  const columnRef = useRef<HTMLDivElement>(null);

  const cardIndexMap = useMemo(
    () => new Map<string, number>(column.children.map((id, idx) => [id, idx])),
    [column],
  );
  const cards = useMemo(
    () => column.children
      .map((id) => board[id])
      .filter((item): item is BoardItem => item != null && item.type === 'card'),
    [column, board],
  );

  const filteredCards = useMemo(() => {
    let result = cards;
    if (filterText) {
      const text = filterText.toLowerCase();
      result = result.filter((card) => {
        const title = ((card.title || card.data?.title || '') as string).toLowerCase();
        const description = ((card.data?.description as string) || '').toLowerCase();
        return title.includes(text) || description.includes(text);
      });
    }
    if (selectedTagIds && selectedTagIds.length > 0) {
      result = result.filter((card) => {
        const tags = card.meta?.tags as Array<{ id: string }> | undefined;
        if (!tags || tags.length === 0) return false;
        return tags.some((t) => selectedTagIds.includes(t.id));
      });
    }
    if (filterCardFn) {
      result = result.filter(filterCardFn);
    }
    return result;
  }, [cards, filterText, selectedTagIds, filterCardFn]);

  useEffect(() => {
    if (!registerColumn || !columnRef.current) return;
    // K-D2: 列级落点必须用真实 children 长度（moveCard 插入真实 column.children），
    // 不能用过滤后的可见长度，否则过滤态下落点与显示位置错位。
    const r1 = registerColumn(columnRef.current, column.id, column.children.length);
    const root = board['root'];
    const colIndex = root ? root.children.indexOf(column.id) : -1;
    const r2 = registerBoardDropZone && colIndex >= 0 ? registerBoardDropZone(columnRef.current, colIndex) : undefined;
    return () => {
      r1();
      r2?.();
    };
  }, [registerColumn, column.id, column.children.length, registerBoardDropZone, board]);

  const displayCards = useMemo(
    () => (collapsed ? [] : filteredCards),
    [collapsed, filteredCards],
  );
  const showEmptyZone = !collapsed && filteredCards.length === 0;

  // K-D2: dropState 的 targetCardIndex 是真实 board 序（registerCard 用
  // cardIndexMap），而渲染下标是过滤后的 display 序。把真实落点映射到显示
  // 间隙（gap），指示线与真实落点同源；过滤隐藏卡片时不再错位。
  const dropGap = (() => {
    if (dropTargetCardIndex == null || !dropClosestEdge) return null;
    const realIndexByDisplay = displayCards.map((card) => cardIndexMap.get(card.id) ?? 0);
    let pos = realIndexByDisplay.findIndex((real) => real >= dropTargetCardIndex);
    if (pos === -1) pos = displayCards.length;
    const gap = dropClosestEdge === 'before' ? pos : pos + 1;
    return Math.min(gap, displayCards.length);
  })();

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const { virtualItems, measureElement, totalSize } = useKanbanVirtualizer({
    cardCount: displayCards.length,
    overscan: 5,
    estimatedCardHeight: 80,
    gap: 8,
    scrollContainerRef: virtualize ? scrollContainerRef : { current: null },
    virtualizationEnabled: virtualize,
  });

  // K-D1: 虚拟条目外层已 translateY(start)，指示线必须是列表层独立元素、
  // 直接定位到 gap 的 start（列尾用 totalSize），不能再叠加 wrapper 偏移。
  const virtualGapTop = (() => {
    if (dropGap == null) return null;
    if (dropGap >= displayCards.length) return totalSize;
    return virtualItems.find((item) => item.index === dropGap)?.start ?? null;
  })();

  const columnStyle: React.CSSProperties = {};
  if (equalWidth) {
    // columnWidth: 'equal' — 可用宽度均分到各列：flex-basis 0 + 均分 grow，
    // 并显式覆盖 kanban.css 的 min-width 280 / max-width 360 钳制与
    // className 里的 min-w-[200px]（列宽语义归 schema，与 ux-u6 族 D 同法）。
    columnStyle.flex = '1 1 0%';
    columnStyle.minWidth = 0;
    columnStyle.maxWidth = 'none';
  }
  if (columnWidth != null) {
    columnStyle.width = columnWidth;
    // ux-u6 族 D：kanban.css 对 .nop-kanban-column 钉了 min-width 280 / max-width 360；
    // 置 undefined 会被 React 省略、CSS 钳制仍然生效，schema 数值宽度被单边钳断。
    // 显式内联同值声明以完成覆盖（列宽语义归 schema，CSS 钳制只服务无 schema 宽度的默认态）。
    columnStyle.minWidth = columnWidth;
    columnStyle.maxWidth = columnWidth;
  }

  const columnTitle = (column.title || column.data?.title || '') as string;

  const aggregate = (() => {
    if (!columnAggregate) return undefined;
    const result = computeColumnAggregate(filteredCards, columnAggregate);
    if (result.value === '-' && columnAggregate.fn !== 'count') {
      onAggregateFallback?.();
    }
    return {
      label: columnAggregate.label ?? columnAggregate.fn,
      display: String(result.value),
      isCount: columnAggregate.fn === 'count',
    };
  })();

  // 1-11: roving 焦点以 card id 追踪（而非显示索引）——过滤态下 displayCards
  // 索引与 data-card-index（真实 board 索引）错位，索引查询会落空。
  const [rovingCardId, setRovingCardId] = useState<string | null>(null);

  const handleCardKeyDown = useCallback((e: React.KeyboardEvent, displayIdx: number) => {
    const cards = displayCards;
    switch (e.key) {
      case 'ArrowDown': {
        e.preventDefault();
        const next = Math.min(displayIdx + 1, cards.length - 1);
        setRovingCardId(cards[next]?.id ?? null);
        break;
      }
      case 'ArrowUp': {
        e.preventDefault();
        const prev = Math.max(displayIdx - 1, 0);
        setRovingCardId(cards[prev]?.id ?? null);
        break;
      }
      case 'Home': {
        e.preventDefault();
        setRovingCardId(cards[0]?.id ?? null);
        break;
      }
      case 'End': {
        e.preventDefault();
        setRovingCardId(cards[cards.length - 1]?.id ?? null);
        break;
      }
    }
  }, [displayCards]);

  const rovingIndex = rovingCardId == null ? null : displayCards.findIndex((c) => c.id === rovingCardId);

  const cardContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (rovingCardId == null || !cardContainerRef.current) return;
    const cardEl = cardContainerRef.current.querySelector(
      `[data-card-id="${escapeCssAttrValue(rovingCardId)}"]`,
    ) as HTMLElement | null;
    cardEl?.focus();
  }, [rovingCardId]);

  return (
    <div
      ref={columnRef}
      data-slot="kanban-column"
      data-dnd-column="true"
      data-column-id={column.id}
      data-card-count={filteredCards.length}
      role="region"
      aria-label={t('scheduling.kanban.columnLabel', { title: columnTitle })}
      className={cn(
        'nop-kanban-column flex flex-col rounded-lg border flex-1 min-w-[200px]',
        collapsed && 'nop-kanban-column-collapsed',
        wipWarning && 'border-destructive',
        className,
      )}
      style={columnStyle}
    >
      <KanbanColumnHeader
        column={column}
        cardCount={filteredCards.length}
        collapsed={collapsed}
        onToggleCollapse={() => onToggleCollapse(column.id)}
        columnHeaderRegion={columnHeaderRegion}
        columnHeaderToolbarRegion={columnHeaderToolbarRegion}
        dndEnabled={draggable}
        onResizeStart={onResizeStart ? (e) => onResizeStart(e, column.id) : undefined}
        onResizeKeyDown={onResizeKeyDown ? (e) => onResizeKeyDown(e, column.id) : undefined}
        columnWidth={columnWidth}
        minWidth={minWidth}
        maxWidth={maxWidth}
        wipWarning={wipWarning}
        wipText={wipText}
        onDragHandleKeyDown={onDragHandleKeyDown}
        onClick={() => onColumnClick?.(column.id)}
        className={columnHeaderClassName}
        aggregate={aggregate}
        registerColumnHeader={registerColumnHeader}
      />

      {!collapsed && (
        <div
          ref={virtualize ? scrollContainerRef : undefined}
          data-slot="kanban-column-body"
          className="nop-kanban-column-body flex-1 overflow-y-auto p-2 min-h-[60px]"
          style={virtualize ? { overflowY: 'auto', maxHeight: '100%' } : undefined}
        >
          {virtualize && displayCards.length > 0 ? (
            <div ref={cardContainerRef} role="list" style={{ height: totalSize, position: 'relative' }}>
              {virtualItems.map((virtualItem) => {
                const card = displayCards[virtualItem.index];
                if (!card) return null;
                return (
                  <div
                    key={card.id}
                    ref={measureElement}
                    role="none"
                    data-index={virtualItem.index}
                    data-virtual-item-index={virtualItem.index}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      transform: `translateY(${virtualItem.start}px)`,
                    }}
                  >
                    <KanbanCard
                      card={card}
                      column={column}
                      index={cardIndexMap.get(card.id) ?? 0}
                      configMap={configMap}
                      cardTemplateRegion={cardTemplateRegion}
                      onCardClick={onCardClick}
                      onCardRemove={onCardRemove}
                      className={cardClassName}
                      helpers={helpers}
                      registerCard={registerCard}
                      tabIndex={virtualItem.index === (rovingIndex ?? 0) ? 0 : -1}
                      // 1-11: roving 用显示索引（virtualItem.index），与 data-card-index（真实 board 索引）解耦
                      onRovingKeyDown={handleCardKeyDown}
                      displayIndex={virtualItem.index}
                    />
                  </div>
                );
              })}
              {virtualGapTop != null && (
                <div
                  role="none"
                  className="nop-kanban-drop-indicator"
                  data-gap-index={dropGap ?? undefined}
                  style={{ position: 'absolute', top: virtualGapTop, left: 0, right: 0, margin: 0 }}
                />
              )}
            </div>
          ) : (
            <div ref={cardContainerRef} role="list" className="space-y-2">
              {displayCards.map((card, idx) => (
                <React.Fragment key={card.id}>
                  {dropGap === idx && (
                    // [G4-视角9-02] list 的子项只能是 listitem——视觉占位条
                    // 以 role="none" 透明化，不破坏列表结构层。
                    <div role="none" className="nop-kanban-drop-indicator" />
                  )}
                  <KanbanCard
                    card={card}
                    column={column}
                    index={cardIndexMap.get(card.id) ?? 0}
                    configMap={configMap}
                    cardTemplateRegion={cardTemplateRegion}
                    onCardClick={onCardClick}
                    onCardRemove={onCardRemove}
                    className={cardClassName}
                    helpers={helpers}
                    registerCard={registerCard}
                    tabIndex={idx === (rovingIndex ?? 0) ? 0 : -1}
                    // 1-11: roving 用显示索引（idx），与 data-card-index（真实 board 索引）解耦
                    onRovingKeyDown={handleCardKeyDown}
                    displayIndex={idx}
                  />
                </React.Fragment>
              ))}
              {dropGap === displayCards.length && (
                <div role="none" className="nop-kanban-drop-indicator" />
              )}
            </div>
          )}
          {showEmptyZone && (
            <div
              data-slot="kanban-column-empty"
              className="nop-kanban-column-empty border-2 border-dashed border-border rounded-lg p-4 text-center text-sm text-muted-foreground min-h-[60px] flex items-center justify-center"
            >
              {t('scheduling.kanban.dragCardHere')}
            </div>
          )}
        </div>
      )}

      <div data-slot="kanban-column-footer" className={cn('nop-kanban-column-footer px-2 py-1.5 border-t border-border', columnFooterClassName)}>
        <Button
          variant="ghost"
          size="sm"
          type="button"
          onClick={() => onAddCard?.(column.id)}
          className="w-full text-xs text-muted-foreground hover:text-foreground hover:bg-muted rounded py-1 transition-colors"
        >
          {t('scheduling.kanban.addCard')}
        </Button>
        {columnFooterRegion?.render() as React.ReactNode}
      </div>
    </div>
  );
}

export const KanbanColumn = React.memo(KanbanColumnInner);

import { useEffect, useMemo, useRef } from 'react';
import { comboMatchesKey, parseKeyCombo } from '@nop-chaos/flux-react';
import { t } from '@nop-chaos/flux-i18n';
import type { BoardData, KanbanSchema } from '../kanban.types.js';
import { escapeCssAttrValue } from '../../shared/css-escape.js';

interface ColumnInfo {
  id: string;
  title?: string;
  children: string[];
}

interface UseKanbanBoardEffectsOptions {
  boardRef: React.RefObject<HTMLDivElement | null>;
  /** False while the board renders skeleton/empty branches (no boardRef div);
   * re-runs the board-scoped effects when the live board mounts. */
  boardLive?: boolean;
  draggable: boolean;
  keyboardReorder?: KanbanSchema['keyboardReorder'];
  boardDataRef: React.MutableRefObject<BoardData>;
  columns: ColumnInfo[];
  moveCardKeyboard: (board: BoardData, cardId: string, fromColId: string, toColId: string, fromIndex: number, toIndex: number) => void;
  keyboardMoveCard: { cardId: string; columnId: string } | null;
  setKeyboardMoveCard: React.Dispatch<React.SetStateAction<{ cardId: string; columnId: string } | null>>;
  setDndAnnouncement: React.Dispatch<React.SetStateAction<string>>;
  dragState: { isDragging: boolean; draggingCardId: string | null };
  dropState: { targetColumnId: string | null; targetCardIndex: number | null; closestEdge: string | null };
  boardData: BoardData;
  handleUndo: () => void;
  handleRedo: () => void;
}

export function useKanbanBoardEffects({
  boardRef,
  boardLive = true,
  draggable,
  keyboardReorder,
  boardDataRef,
  columns,
  moveCardKeyboard,
  keyboardMoveCard,
  setKeyboardMoveCard,
  setDndAnnouncement,
  dragState,
  dropState,
  boardData,
  handleUndo,
  handleRedo,
}: UseKanbanBoardEffectsOptions) {
  const handleUndoRef = useRef(handleUndo);
  const handleRedoRef = useRef(handleRedo);
  useEffect(() => { handleUndoRef.current = handleUndo; }, [handleUndo]);
  useEffect(() => { handleRedoRef.current = handleRedo; }, [handleRedo]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const undo = handleUndoRef.current;
      const redo = handleRedoRef.current;
      const el = boardRef.current;
      if (!el) return;
      if (!el.contains(document.activeElement)) return;
      const target = e.target as HTMLElement | null;
      const isEditable = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable;
      if (isEditable) return;
      if (e.ctrlKey && e.shiftKey && e.key === 'z') {
        e.preventDefault();
        redo();
      } else if (e.ctrlKey && e.key === 'z') {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [boardRef, boardLive]);

  const columnsRef = useRef(columns);
  useEffect(() => { columnsRef.current = columns; }, [columns]);
  const moveCardKeyboardRef = useRef(moveCardKeyboard);
  useEffect(() => { moveCardKeyboardRef.current = moveCardKeyboard; }, [moveCardKeyboard]);

  // L4.5: absent config keeps the shipped gate (keys active iff draggable).
  // `true` / object form decouples the keys from `draggable`; `false` /
  // `{ enabled: false }` turns them off even on a draggable board.
  const keyboardActive = useMemo(() => {
    if (keyboardReorder === undefined) return draggable;
    if (keyboardReorder === false) return false;
    if (keyboardReorder === true) return true;
    return keyboardReorder.enabled !== false;
  }, [draggable, keyboardReorder]);
  const moveKeys = useMemo(() => {
    if (!keyboardReorder || typeof keyboardReorder !== 'object') return undefined;
    const { keys } = keyboardReorder;
    if (!keys) return undefined;
    return {
      prev: keys.prev ? parseKeyCombo(keys.prev) : undefined,
      next: keys.next ? parseKeyCombo(keys.next) : undefined,
    };
  }, [keyboardReorder]);
  const moveKeysRef = useRef(moveKeys);
  useEffect(() => { moveKeysRef.current = moveKeys; }, [moveKeys]);

  useEffect(() => {
    const el = boardRef.current;
    if (!el || !keyboardActive) return;
    const handler = (e: KeyboardEvent) => {
      const cardEl = (e.target as HTMLElement).closest('[data-dnd-card]') as HTMLElement | null;
      if (!cardEl) return;
      const cardId = cardEl.getAttribute('data-card-id');
      const colId = cardEl.getAttribute('data-column-id');
      const cardIdx = parseInt(cardEl.getAttribute('data-card-index') || '0', 10);
      if (!cardId || !colId) return;

      if (!keyboardMoveCard) {
        if (e.key === ' ' || e.key === 'Space') {
          e.preventDefault();
          setKeyboardMoveCard({ cardId, columnId: colId });
          cardEl.setAttribute('data-keyboard-dragging', 'true');
          cardEl.setAttribute('aria-grabbed', 'true');
          const cardTitle = cardEl.getAttribute('aria-label') || boardDataRef.current[cardId]?.data?.title || cardId;
          setDndAnnouncement(t('scheduling.kanban.pickedUpCard', { title: cardTitle }));
        }
        return;
      }
      if (keyboardMoveCard.cardId !== cardId) return;

      // L4.5: keys.prev/next override the default Arrow move keys; when no
      // override is configured the shipped Arrow matching applies as-is.
      const keys = moveKeysRef.current;
      const movePrev = () => {
        const curIdx = columnsRef.current.findIndex(c => c.id === keyboardMoveCard.columnId);
        if (curIdx > 0) {
          const targetColId = columnsRef.current[curIdx - 1].id;
          moveCardKeyboardRef.current(boardDataRef.current, cardId, keyboardMoveCard.columnId, targetColId, cardIdx, 0);
          setKeyboardMoveCard({ cardId, columnId: targetColId });
          setDndAnnouncement(t('scheduling.kanban.cardMovedTo', { title: columnsRef.current[curIdx - 1]?.title || targetColId }));
        }
      };
      const moveNext = () => {
        const curIdx = columnsRef.current.findIndex(c => c.id === keyboardMoveCard.columnId);
        if (curIdx < columnsRef.current.length - 1) {
          const targetColId = columnsRef.current[curIdx + 1].id;
          moveCardKeyboardRef.current(boardDataRef.current, cardId, keyboardMoveCard.columnId, targetColId, cardIdx, 0);
          setKeyboardMoveCard({ cardId, columnId: targetColId });
          setDndAnnouncement(t('scheduling.kanban.cardMovedTo', { title: columnsRef.current[curIdx + 1]?.title || targetColId }));
        }
      };
      const cancel = () => {
        cardEl.removeAttribute('data-keyboard-dragging');
        cardEl.removeAttribute('aria-grabbed');
        setKeyboardMoveCard(null);
        setDndAnnouncement(t('scheduling.kanban.cardDragCancelled'));
      };

      let action: (() => void) | undefined;
      if (e.key === 'Escape') {
        action = cancel;
      } else if (keys?.prev ? comboMatchesKey(keys.prev, e) : e.key === 'ArrowLeft') {
        action = movePrev;
      } else if (keys?.next ? comboMatchesKey(keys.next, e) : e.key === 'ArrowRight') {
        action = moveNext;
      }
      if (action) { e.preventDefault(); action(); }
    };
    el.addEventListener('keydown', handler);
    return () => el.removeEventListener('keydown', handler);
  }, [keyboardActive, keyboardMoveCard, boardRef, boardLive, boardDataRef, setKeyboardMoveCard, setDndAnnouncement]);

  useEffect(() => {
    if (!boardRef.current) return;
    const tc = dropState.targetColumnId;
    boardRef.current.querySelectorAll('[data-dnd-column]').forEach((el) => {
      if (el.getAttribute('data-column-id') === tc && tc) el.setAttribute('data-drop-target', 'true');
      else el.removeAttribute('data-drop-target');
    });
  }, [dropState.targetColumnId, boardRef]);

  useEffect(() => {
    if (!boardRef.current) return;
    boardRef.current.querySelectorAll('[data-dnd-card]').forEach((el) => { el.removeAttribute('data-dragging'); el.removeAttribute('aria-grabbed'); });
    if (dragState.isDragging && dragState.draggingCardId) {
      const cardEl = boardRef.current.querySelector(
        `[data-card-id="${escapeCssAttrValue(dragState.draggingCardId)}"]`,
      );
      if (cardEl) { cardEl.setAttribute('data-dragging', 'true'); cardEl.setAttribute('aria-grabbed', 'true'); }
      setDndAnnouncement(t('scheduling.kanban.draggingCard', { title: boardData[dragState.draggingCardId]?.data?.title || dragState.draggingCardId }));
    } else if (!dragState.isDragging) { setDndAnnouncement(''); }
  }, [dragState.isDragging, dragState.draggingCardId, boardData, boardRef, setDndAnnouncement]);
}

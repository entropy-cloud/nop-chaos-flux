import { useEffect, useRef, useState, useCallback } from 'react';
import { draggable, dropTargetForElements, monitorForElements } from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine';
import type { BoardData } from '../kanban.types.js';
import { moveCard, resolveDropIndex } from '../kanban-helpers.js';

export interface DragState {
  isDragging: boolean;
  draggingCardId: string | null;
  sourceColumnId: string | null;
}

export interface DropState {
  targetColumnId: string | null;
  targetCardIndex: number | null;
  closestEdge: 'before' | 'after' | null;
}

export interface UseKanbanDndOptions {
  boardData: BoardData;
  onBoardChange: (board: BoardData, cardId?: string, fromColumnId?: string, toColumnId?: string, fromIndex?: number, toIndex?: number) => void;
  onCardMove?: (payload: {
    cardId: string;
    fromColumnId: string;
    toColumnId: string;
    fromIndex: number;
    toIndex: number;
    overLimit?: boolean;
  }) => void;
  wipOverLimitColumns?: Set<string>;
}

export function useKanbanDnd({ boardData, onBoardChange, onCardMove, wipOverLimitColumns }: UseKanbanDndOptions) {
  const [dragState, setDragState] = useState<DragState>({
    isDragging: false,
    draggingCardId: null,
    sourceColumnId: null,
  });
  const [dropState, setDropState] = useState<DropState>({
    targetColumnId: null,
    targetCardIndex: null,
    closestEdge: null,
  });

  const stateRef = useRef({ boardData, onBoardChange, onCardMove, wipOverLimitColumns, setDropState, dragState, dropState });

  useEffect(() => {
    stateRef.current = { boardData, onBoardChange, onCardMove, wipOverLimitColumns, setDropState, dragState, dropState };
  }, [boardData, onBoardChange, onCardMove, wipOverLimitColumns, setDropState, dragState, dropState]);

  // onDrop 读取的最近 hover 边缘——直接在 onDrag/onDragEnter 里同步写入 ref，
  // 不经 effect 镜像 stateRef，避免最后一次 pointermove 的 setState 尚未
  // flush 时 onDrop 读到过期 edge（插入位置与指示线错位的另一种来源）。
  const liveEdgeRef = useRef<'before' | 'after' | null>(null);

  useEffect(() => {
    return monitorForElements({
      canMonitor({ source }) {
        return source.data.type === 'kanban-card';
      },
      onDragStart({ source }) {
        const cardId = source.data.cardId as string;
        const columnId = source.data.columnId as string;
        setDragState({ isDragging: true, draggingCardId: cardId, sourceColumnId: columnId });
      },
      onDrop({ source, location }) {
        const liveEdge = liveEdgeRef.current;
        liveEdgeRef.current = null;
        setDragState({ isDragging: false, draggingCardId: null, sourceColumnId: null });
        setDropState({ targetColumnId: null, targetCardIndex: null, closestEdge: null });

        const cardId = source.data.cardId as string;
        const fromColumnId = source.data.columnId as string;
        const sourceIndex = source.data.cardIndex as number;

        const target = location.current.dropTargets[0];
        if (!target) return;

        const targetData = target.data;
        const toColumnId = targetData.columnId as string;
        const dropIndex = targetData.dropIndex as number;

        if (toColumnId == null || dropIndex == null) return;

        const isCardTarget = targetData.type === 'kanban-card-target';
        if (isCardTarget) {
          if (fromColumnId === toColumnId && (targetData.cardIndex as number) === sourceIndex) return;
        }

        const toIndex = resolveDropIndex({
          targetType: targetData.type as string | undefined,
          cardIndex: targetData.cardIndex as number | undefined,
          dropIndex,
          edge: liveEdge ?? stateRef.current.dropState.closestEdge,
          fromColumnId,
          toColumnId,
          sourceIndex: typeof sourceIndex === 'number' ? sourceIndex : -1,
        });

        const { boardData: currentBoard, onBoardChange: changeBoard, onCardMove: moveEvent, wipOverLimitColumns: wipSet } = stateRef.current;
        // P1-MA4.3-006 第二重守卫：onDrop 解析（内层卡片目标优先）后仍拒绝
        // 超限列——canDrop 与 onDrop 双防，杜绝任何解析路径旁路整列排除。
        if (wipSet?.has(toColumnId)) {
          return;
        }
        const newBoard = moveCard(currentBoard, cardId, toColumnId, toIndex);

        const fromCol = currentBoard[fromColumnId];
        const fromIndex = fromCol ? fromCol.children.indexOf(cardId) : -1;

        changeBoard(newBoard, cardId, fromColumnId, toColumnId, fromIndex, toIndex);

        if (moveEvent) {
          const overLimit = wipSet?.has(toColumnId) ?? false;
          moveEvent({ cardId, fromColumnId, toColumnId, fromIndex, toIndex, overLimit });
        }
      },
    });
  }, []);

  const registerCard = useCallback((
    element: HTMLElement, cardId: string, columnId: string, index: number,
  ) => {
    return combine(
      draggable({
        element,
        getInitialData: () => ({
          type: 'kanban-card',
          cardId,
          columnId,
          cardIndex: index,
        }),
      }),
      dropTargetForElements({
        element,
        getData: () => ({
          type: 'kanban-card-target',
          columnId,
          cardIndex: index,
          dropIndex: index,
        }),
        canDrop({ source }) {
          if (source.data.type !== 'kanban-card') return false;
          // P1-MA4.3-006: WIP strict 整列排除对卡片粒度目标同样生效
          // （live 读 stateRef，防注册时快照过期）
          const { wipOverLimitColumns: cardWipSet } = stateRef.current;
          if (cardWipSet?.has(columnId)) return false;
          return true;
        },
        onDrag({ location, self }) {
          const rect = self.element.getBoundingClientRect();
          const clientY = location.current.input.clientY;
          const midY = rect.top + rect.height / 2;
          const edge = clientY < midY ? 'before' : 'after';
          liveEdgeRef.current = edge;
          setDropState((prev) => {
            if (prev.targetColumnId === columnId && prev.targetCardIndex === index && prev.closestEdge === edge) return prev;
            return { targetColumnId: columnId, targetCardIndex: index, closestEdge: edge };
          });
        },
        onDragLeave() {
          setDropState((prev) =>
            prev.targetCardIndex === index ? { targetColumnId: prev.targetColumnId, targetCardIndex: null, closestEdge: null } : prev,
          );
        },
      }),
    );
  }, []);

  const registerColumn = useCallback((
    element: HTMLElement, columnId: string, cardCount: number,
  ) => {
    return dropTargetForElements({
      element,
      getData: () => ({
        type: 'kanban-column',
        columnId,
        dropIndex: cardCount,
      }),
      canDrop({ source }) {
        if (source.data.type !== 'kanban-card') return false;
        // P1-MA5.2-001: live-read stateRef (same pattern as card-level fix in
        // R2.7) — prevents stale wipSet snapshot from registration time.
        const { wipOverLimitColumns: wipLive } = stateRef.current;
        if (wipLive?.has(columnId)) return false;
        return true;
      },
      onDragEnter() {
        // K-D3: 列级落点也要给出位置反馈（插到列尾），否则空列/列空白区只有
        // 高亮而无落点指示。cardCount 为真实 children 长度（调用方传入）。
        liveEdgeRef.current = 'after';
        setDropState({
          targetColumnId: columnId,
          targetCardIndex: cardCount,
          closestEdge: 'after',
        });
      },
      onDragLeave() {
        setDropState((prev) =>
          prev.targetColumnId === columnId
            ? { targetColumnId: null, targetCardIndex: null, closestEdge: null }
            : prev,
        );
      },
    });
  }, []);

  const moveCardKeyboard = (
    boardData: BoardData,
    cardId: string,
    fromColumnId: string,
    toColumnId: string,
    fromIndex: number,
    toIndex: number,
  ) => {
    const { onBoardChange: changeBoard, onCardMove: moveEvent, wipOverLimitColumns: wipSet } = stateRef.current;
    const newBoard = moveCard(boardData, cardId, toColumnId, toIndex);
    changeBoard(newBoard, cardId, fromColumnId, toColumnId, fromIndex, toIndex);

    const fromCol = boardData[fromColumnId];
    const finalFromIndex = fromCol ? fromCol.children.indexOf(cardId) : -1;
    moveEvent?.({
      cardId,
      fromColumnId,
      toColumnId,
      fromIndex: finalFromIndex,
      toIndex,
      overLimit: wipSet?.has(toColumnId) ?? false,
    });
  };

  return {
    dragState,
    dropState,
    registerCard,
    registerColumn,
    moveCardKeyboard,
  };
}

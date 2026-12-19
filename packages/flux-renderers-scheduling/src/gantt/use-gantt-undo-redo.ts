import { useCallback, useEffect, useState } from 'react';

type UndoStackLike = {
  undo(): void;
  redo(): void;
  subscribe(listener: () => void): () => void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
};

/**
 * Toolbar/keyboard undo-redo presentation for the gantt canvas: stable
 * handlers over the undo stack plus a version counter so the availability
 * getters (canUndo/canRedo) are re-read on every stack change.
 */
export function useGanttUndoRedo(undoStack: UndoStackLike): {
  handleUndo: () => void;
  handleRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
} {
  const handleUndo = useCallback(() => {
    undoStack.undo();
  }, [undoStack]);
  const handleRedo = useCallback(() => {
    undoStack.redo();
  }, [undoStack]);

  const [undoVersion, setUndoVersion] = useState(0);
  useEffect(() => undoStack.subscribe(() => setUndoVersion((v) => v + 1)), [undoStack]);
  void undoVersion;

  return { handleUndo, handleRedo, canUndo: undoStack.canUndo, canRedo: undoStack.canRedo };
}

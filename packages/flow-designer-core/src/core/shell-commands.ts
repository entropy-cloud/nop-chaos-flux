import type { DesignerEvent, GraphDocument } from '../types.js';
import type { DesignerShellState } from './shell-state.js';
import { setShellViewport } from './shell-state.js';
import { viewportsEqual } from './viewport.js';

type ShellControls = ReturnType<typeof import('./shell-controls.js').createShellControls>;

interface ShellCommandsInput {
  shellControls: ShellControls;
  shellState: DesignerShellState;
  isTreeMode: boolean;
  assertReadonly: (methodName: string) => boolean;
  rejectTreeMutation: (method: string) => void;
  getDoc: () => GraphDocument;
  getSelectedNodeIds: () => string[];
  setDoc: (nextDoc: GraphDocument) => void;
  emit: (event: DesignerEvent) => void;
  addNode: (
    type: string,
    position: { x: number; y: number },
    data?: Record<string, unknown>,
  ) => unknown;
  beginTransaction: (label?: string, transactionId?: string) => string;
  commitTransaction: (transactionId?: string) => unknown;
  rollbackTransaction: (transactionId?: string) => unknown;
}

export function createShellCommands(input: ShellCommandsInput) {
  const { shellControls, shellState } = input;

  function copySelection(): void {
    if (input.assertReadonly('copySelection')) return;
    shellControls.copySelection(input.getSelectedNodeIds());
  }

  function pasteClipboard(): void {
    if (input.isTreeMode) {
      input.rejectTreeMutation('pasteClipboard');
      return;
    }
    if (input.assertReadonly('pasteClipboard')) return;
    if (shellState.clipboard.length === 0) {
      return;
    }
    const transactionId = input.beginTransaction('paste-selection');
    // arm6 P1-MA2.2-009: an exception mid-paste must never leak an open
    // transaction — flow-designer-core hard-rejects undo()/redo() while a
    // transaction is open, so a leaked one freezes the whole session.
    try {
      shellControls.pasteClipboard(input.addNode);
      input.commitTransaction(transactionId);
    } catch (error) {
      input.rollbackTransaction(transactionId);
      throw error;
    }
  }

  function toggleGrid(): void {
    shellControls.toggleGrid();
  }

  function setGrid(enabled: boolean): void {
    shellControls.setGrid(enabled);
  }

  function togglePalette(): void {
    shellControls.togglePalette();
  }

  function setPaletteCollapsed(collapsed: boolean): void {
    shellControls.setPaletteCollapsed(collapsed);
  }

  function toggleInspector(): void {
    shellControls.toggleInspector();
  }

  function setInspectorCollapsed(collapsed: boolean): void {
    shellControls.setInspectorCollapsed(collapsed);
  }

  function setPaletteWidth(width: number): void {
    shellControls.setPaletteWidth(width);
  }

  function setInspectorWidth(width: number): void {
    shellControls.setInspectorWidth(width);
  }

  function setViewport(newViewport: { x: number; y: number; zoom: number }): void {
    shellControls.setViewport(newViewport);
  }

  // Revision-free viewport persistence: writes the final gesture viewport into
  // the document (so host save/restore paths can read it) without counting as
  // a content edit — no docRevision bump, no history entry, no dirty flip.
  // The gate compares against doc.viewport (not shell state): at gesture end
  // the shell already holds the final value, so a shell-change gate would skip
  // the write entirely.
  function persistViewport(newViewport: { x: number; y: number; zoom: number }): void {
    const shellChanged = setShellViewport(shellState, newViewport);
    const viewport = shellState.viewport;
    const docViewport = input.getDoc().viewport;
    const docChanged = !docViewport || !viewportsEqual(docViewport, viewport);

    if (!shellChanged && !docChanged) {
      return;
    }

    if (docChanged) {
      input.setDoc({ ...input.getDoc(), viewport });
    }
    input.emit({ type: 'viewportChanged', viewport });
  }

  return {
    copySelection,
    pasteClipboard,
    toggleGrid,
    setGrid,
    togglePalette,
    setPaletteCollapsed,
    toggleInspector,
    setInspectorCollapsed,
    setPaletteWidth,
    setInspectorWidth,
    setViewport,
    persistViewport,
  };
}

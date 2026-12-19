import { DeleteTaskCommand, UpdateTaskCommand } from './undo-stack.js';
import type { GanttStoreApi } from './gantt.types.js';

// WA-scheduling-009 (plan 568): the four keyboard-edit cases shared one
// 8-10 line shape (UTC day shift → payload → dispatch → update → undo);
// these two micro-primitives hold the date math, the cases stay one call
// each. Resize keeps its boundary check at the call site (real semantic
// difference per the audit adjudication).
function shiftTaskDatesUtc(
  startIso: string,
  endIso: string,
  days: number,
): { start: string; end: string } {
  const newStart = new Date(startIso);
  newStart.setUTCDate(newStart.getUTCDate() + days);
  const newEnd = new Date(endIso);
  newEnd.setUTCDate(newEnd.getUTCDate() + days);
  return { start: newStart.toISOString().slice(0, 10), end: newEnd.toISOString().slice(0, 10) };
}
function resizeTaskEndUtc(endIso: string, days: number): string {
  const newEnd = new Date(endIso);
  newEnd.setUTCDate(newEnd.getUTCDate() + days);
  return newEnd.toISOString().slice(0, 10);
}

export type GanttBarKeyAction =
  | 'move-up'
  | 'move-down'
  | 'resize-left'
  | 'resize-right'
  | 'select';

type ApplyGanttBarKeyActionInput = {
  store: GanttStoreApi;
  undoStack: {
    push(command: UpdateTaskCommand | DeleteTaskCommand): void;
  };
  dispatchTaskEdit: (payload: Record<string, unknown>) => void;
};

/**
 * Keyboard bar-action dispatcher (move/resize/select). Keyboard date edits are
 * EDIT-type changes — dispatched through onTaskEdit (design §8.1 split), NOT
 * the drag-end channel (2-19 adjudication).
 */
export function applyGanttBarKeyAction(
  input: ApplyGanttBarKeyActionInput,
  taskId: string | number,
  action: GanttBarKeyAction,
): void {
  const { store, undoStack, dispatchTaskEdit } = input;
  const task = store.tasks.get(taskId);
  if (!task) return;
  const oldStart = task.start;
  const oldEnd = task.end;
  const oldStartDt = new Date(oldStart);
  switch (action) {
    case 'move-up':
    case 'move-down': {
      // 2-19 adjudication: keyboard date edits are EDIT-type changes —
      // dispatched through onTaskEdit (design §8.1 split), NOT the
      // drag-end channel. Hosts persisting via onTaskEdit no longer miss
      // keyboard rescheduling.
      const { start: startVal, end: endVal } = shiftTaskDatesUtc(
        oldStart,
        oldEnd,
        action === 'move-up' ? -1 : 1,
      );
      const payload = { _taskId: taskId, changes: { start: startVal, end: endVal } };
      dispatchTaskEdit(payload);
      store.updateTask(taskId, { start: startVal, end: endVal });
      undoStack.push(
        new UpdateTaskCommand(
          store,
          taskId,
          { start: oldStart, end: oldEnd },
          { start: startVal, end: endVal },
        ),
      );
      break;
    }
    case 'resize-left': {
      const endVal = resizeTaskEndUtc(oldEnd, -1);
      if (new Date(endVal) > oldStartDt) {
        const payload = { _taskId: taskId, changes: { end: endVal } };
        dispatchTaskEdit(payload);
        store.updateTask(taskId, { end: endVal });
        undoStack.push(new UpdateTaskCommand(store, taskId, { end: oldEnd }, { end: endVal }));
      }
      break;
    }
    case 'resize-right': {
      const endVal = resizeTaskEndUtc(oldEnd, 1);
      const payload = { _taskId: taskId, changes: { end: endVal } };
      dispatchTaskEdit(payload);
      store.updateTask(taskId, { end: endVal });
      undoStack.push(new UpdateTaskCommand(store, taskId, { end: oldEnd }, { end: endVal }));
      break;
    }
    case 'select': {
      store.selectTask(taskId);
      break;
    }
  }
}

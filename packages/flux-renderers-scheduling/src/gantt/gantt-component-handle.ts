import type {
  ComponentHandle,
  ComponentHandleRegistryCore,
  ReactionHandle,
} from '@nop-chaos/flux-core';

type GanttStoreLike = {
  currentZoom: string;
  tasks: { size: number };
};

type RegisterGanttComponentHandleParams = {
  registry: ComponentHandleRegistryCore;
  id: string;
  cid?: number;
  store: GanttStoreLike;
  doZoomIn: () => void;
  doZoomOut: () => void;
  scrollToToday: () => void;
  scrollToTask: (taskId: string | number) => void;
  handleUndo: () => void;
  handleRedo: () => void;
  reactions: Readonly<Record<string, ReactionHandle>>;
};

const GANTT_HANDLE_METHODS = [
  'zoomIn',
  'zoomOut',
  'scrollToToday',
  'scrollToTask',
  'undo',
  'redo',
] as const;

/**
 * Component handle for the gantt canvas: makes `component:<method>` actions
 * resolvable (design.md §8.2/§8.3). Handle invoke also dispatches the
 * matching schema reaction (22-13 family standard, aligned with calendar).
 */
export function registerGanttComponentHandle(input: RegisterGanttComponentHandleParams): () => void {
  const { registry, id, cid, store, reactions } = input;
  const handle: ComponentHandle = {
    id,
    type: 'gantt',
    capabilities: {
      invoke(method, payload) {
        switch (method) {
          case 'zoomIn':
            input.doZoomIn();
            void reactions.zoomIn?.dispatch();
            return { ok: true };
          case 'zoomOut':
            input.doZoomOut();
            void reactions.zoomOut?.dispatch();
            return { ok: true };
          case 'scrollToToday':
            input.scrollToToday();
            void reactions.scrollToToday?.dispatch();
            return { ok: true };
          case 'undo':
            input.handleUndo();
            void reactions.undo?.dispatch();
            return { ok: true };
          case 'redo':
            input.handleRedo();
            void reactions.redo?.dispatch();
            return { ok: true };
          case 'scrollToTask': {
            const taskId = (payload as { taskId?: string | number } | undefined)?.taskId;
            if (taskId == null) {
              return { ok: false, error: new Error('gantt scrollToTask requires a taskId') };
            }
            input.scrollToTask(taskId);
            // 22-13: 滚动后派发；失败路径（缺 taskId）不派发。
            void reactions.scrollToTask?.dispatch();
            return { ok: true };
          }
          default:
            return { ok: false, error: new Error(`Unsupported gantt method: ${method}`) };
        }
      },
      hasMethod(method) {
        return (GANTT_HANDLE_METHODS as readonly string[]).includes(method);
      },
      listMethods() {
        return [...GANTT_HANDLE_METHODS];
      },
      getDebugData() {
        return { currentZoom: store.currentZoom, taskCount: store.tasks.size };
      },
    },
  };
  return registry.register(handle, { cid });
}

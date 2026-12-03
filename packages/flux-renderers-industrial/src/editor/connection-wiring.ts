import { ConnectionDragController } from './connection/connection-drag-controller.js';
import { ConnectionOverlayRenderer } from './connection/connection-overlay-renderer.js';
import { findNodeInWorking } from './editor-working-helpers.js';
import type { EditorRuntimeContext } from './runtime-factories.js';
import type { EditorRuntimeMutators } from './runtime-mutators.js';

/**
 * 连线拖拽控制器 wiring + DOM pointer listeners（plan 2026-08-07-1835-2 Phase 1 / multi P1-03）。
 *
 * 从 `use-editor-engine.ts` 抽出（E8 M-1 修正：接通连线三段式 pointer 交互状态机到生产路径，
 * design-connection.md §4.2）。控制器驱动纯逻辑状态机（begin/update/commit）+ overlay 投影，
 * DOM pointer 事件经此入口。提交经 onCommit 写 working copy + undo 栈。
 *
 * 返回 cleanup fn——unmount / 模式切换时退订，防泄漏（R5 不泄漏验证 #4）。
 */
export function wireConnectionDrag(
  ctx: EditorRuntimeContext,
  container: HTMLDivElement,
  writeConnection: EditorRuntimeMutators['writeConnection'],
): () => void {
  const { engine, session, connectionDragActiveRef } = ctx;

  const overlayRenderer = new ConnectionOverlayRenderer(engine);
  const connectionController = new ConnectionDragController(
    {
      getSymbols: () => session.workingConfig.symbols,
      findNode: (id) => findNodeInWorking(session.workingConfig.symbols, id),
      viewportToWorld: (p) => engine.getWorldPoint(p),
    },
    {
      onOverlayUpdate: (state) => overlayRenderer.update(state),
      onCommit: (result) => {
        writeConnection(result.junctionId, result.connections);
      },
    },
  );
  const toViewportPoint = (e: PointerEvent) => {
    const rect = container.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  const detachWindowListeners = (): void => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerup', endConnectionDrag);
      window.removeEventListener('pointercancel', cancelConnectionDrag);
    }
  };
  // HCA11-P2-2 + P1-MA1.2-015：pointerup/pointercancel 终止态成对挂 window，
  // 任一事件落地时移除另一个监听；pointercancel 走 cancel 不提交。
  const endConnectionDrag = (): void => {
    detachWindowListeners();
    if (!connectionDragActiveRef.current) return;
    connectionDragActiveRef.current = false;
    connectionController.endDrag();
  };
  const cancelConnectionDrag = (): void => {
    detachWindowListeners();
    if (!connectionDragActiveRef.current) return;
    connectionDragActiveRef.current = false;
    connectionController.cancel();
  };
  const onConnectionPointerDown = (e: PointerEvent) => {
    if (session.mode !== 'edit') return;
    const junction = connectionController.hitTestJunction(toViewportPoint(e));
    if (!junction) return;
    detachWindowListeners();
    connectionDragActiveRef.current = true;
    connectionController.beginDrag(junction.id);
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerup', endConnectionDrag);
      window.addEventListener('pointercancel', cancelConnectionDrag);
    }
    e.preventDefault();
  };
  const onConnectionPointerMove = (e: PointerEvent) => {
    if (!connectionDragActiveRef.current) return;
    connectionController.moveDrag(toViewportPoint(e));
  };
  container.addEventListener('pointerdown', onConnectionPointerDown);
  container.addEventListener('pointermove', onConnectionPointerMove);

  return () => {
    container.removeEventListener('pointerdown', onConnectionPointerDown);
    container.removeEventListener('pointermove', onConnectionPointerMove);
    detachWindowListeners();
    connectionDragActiveRef.current = false;
    connectionController.cancel();
    overlayRenderer.clear();
  };
}

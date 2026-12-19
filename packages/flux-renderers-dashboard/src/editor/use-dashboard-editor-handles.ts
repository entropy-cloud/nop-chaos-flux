import { useEffect, useRef } from 'react';
import type {
  ComponentHandleRegistry,
} from '@nop-chaos/flux-core';
import { useEditorComponentHandles } from '@nop-chaos/flux-react';
import type { EditorCore } from '@nop-chaos/editor-core';
import type { DashboardDocument } from './dashboard-domain-adapter.js';

export const EDITOR_HANDLE_METHODS = ['save', 'undo', 'redo', 'getLayout', 'setMode'] as const;

export interface UseDashboardEditorHandlesArgs {
  componentRegistry: ComponentHandleRegistry | undefined;
  id: string | undefined;
  cid: number | undefined;
  core: EditorCore<DashboardDocument, unknown> | null;
  /** commit 成功后的回调（host 下游同步 + schema onSave 事件派发）。 */
  onCommitted?: (serialized: string, layout: DashboardDocument) => void;
}

/**
 * dashboard editor 组件句柄（`component:save()` / `undo` / `redo` / `getLayout`，
 * 对齐 hmi editor 句柄注册模式 design-architecture.md §8.5）。
 *
 * P4.3（plan 557）：注册骨架收敛共享 helper `useEditorComponentHandles`
 * （原 "derived copy of the industrial wiring" 复制体消灭）；本文件只保留家族 invoke 映射。
 */
export function useDashboardEditorHandles(args: UseDashboardEditorHandlesArgs): void {
  const latest = useRef(args);
  useEffect(() => {
    latest.current = args;
  });

  useEditorComponentHandles({
    componentRegistry: args.componentRegistry,
    id: args.id,
    cid: args.cid,
    componentType: 'dashboard-editor',
    methods: EDITOR_HANDLE_METHODS,
    invoke: (method, payload) => {
      const current = latest.current.core;
      if (!current) return { ok: false, error: new Error('not-mounted') };
      switch (method) {
        case 'save': {
          const result = current.commit();
          if (!result.ok) return { ok: false, error: result.error ?? new Error('commit failed') };
          latest.current.onCommitted?.(result.serialized as string, current.getState().working);
          return { ok: true, data: result.serialized };
        }
        case 'undo': {
          const ok = current.undo();
          return ok ? { ok: true } : { ok: false, error: new Error('no-undo') };
        }
        case 'redo': {
          const ok = current.redo();
          return ok ? { ok: true } : { ok: false, error: new Error('no-redo') };
        }
        case 'getLayout': {
          return { ok: true, data: current.getState().working.panels };
        }
        case 'setMode': {
          // arm9 R1 (P1-MA9.2-001 sibling sweep): the definition declared
          // `setMode` but the handle never implemented it — component:setMode
          // was rejected as an unknown method while authoring advertised it.
          const mode = (payload as { mode?: unknown } | undefined)?.mode;
          if (mode !== 'edit' && mode !== 'preview') {
            return {
              ok: false,
              error: new Error('component:setMode requires { mode: "edit" | "preview" }'),
            };
          }
          current.setMode(mode);
          return { ok: true };
        }
        default:
          return { ok: false, error: new Error(`unknown method "${method}"`) };
      }
    },
  });
}

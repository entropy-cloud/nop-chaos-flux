import type { ActionScope } from '@nop-chaos/flux-core';
import type { createDebuggerStore } from './store.js';

/**
 * Extracted from controller.ts (oversized-file split, mmr M5 delivery):
 * appends the `state:snapshot` event describing the active action scope, or
 * no-ops when the scope exposes no debug snapshot.
 */
export function appendActionScopeSnapshotEvent(args: {
  store: ReturnType<typeof createDebuggerStore>;
  actionScope: ActionScope;
}) {
  const debugSnapshot = args.actionScope.getDebugSnapshot?.();
  if (!debugSnapshot) {
    return;
  }

  args.store.append({
    kind: 'state:snapshot',
    group: 'node',
    level: 'info',
    source: 'controller.setActionScope',
    summary: `action scope snapshot (${debugSnapshot.namespaces.length} namespace${debugSnapshot.namespaces.length === 1 ? '' : 's'})`,
    detail: `scopeId=${debugSnapshot.id} | parentId=${debugSnapshot.parentId ?? 'none'}`,
    exportedData: debugSnapshot,
  });
}

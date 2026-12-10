import { cloneDeep } from '@nop-chaos/flux-core';
import type { GraphDocument } from '../types.js';
import { cloneDocument, cloneTreeDocument, generateId } from './clone.js';
import type { TreeDocument } from '../types.js';

export interface DesignerTransaction {
  id: string;
  label: string;
  snapshotBefore: GraphDocument;
  treeSnapshotBefore?: TreeDocument;
  revisionBefore?: number;
}

export function beginTransactionState(
  stack: DesignerTransaction[],
  doc: GraphDocument,
  treeDocument: TreeDocument | undefined,
  label?: string,
  transactionId?: string,
  revisionBefore?: number,
): { stack: DesignerTransaction[]; id: string } {
  const id = transactionId ?? generateId();
  return {
    id,
    stack: [
      ...stack,
      {
        id,
        label: label ?? '',
        snapshotBefore: cloneDocument(doc),
        treeSnapshotBefore: cloneTreeDocument(treeDocument),
        revisionBefore,
      },
    ],
  };
}

export function commitTransactionState(
  stack: DesignerTransaction[],
  transactionId?: string,
): {
  stack: DesignerTransaction[];
  committedId?: string;
  shouldPushHistory: boolean;
} | null {
  if (stack.length === 0) {
    return null;
  }

  if (!transactionId) {
    const txn = stack[stack.length - 1];
    const nextStack = stack.slice(0, -1);
    return {
      stack: nextStack,
      committedId: txn.id,
      shouldPushHistory: nextStack.length === 0,
    };
  }

  const index = stack.findIndex((txn) => txn.id === transactionId);
  if (index === -1) {
    return null;
  }

  if (index === 0) {
    const txn = stack[0];
    return {
      stack: [],
      committedId: txn.id,
      shouldPushHistory: true,
    };
  }

  const txn = stack[index];
  const nextStack = [...stack.slice(0, index), ...stack.slice(index + 1)];
  return {
    stack: nextStack,
    committedId: txn.id,
    shouldPushHistory: nextStack.length === 0,
  };
}

export function rollbackTransactionState(
  stack: DesignerTransaction[],
  transactionId?: string,
): {
  stack: DesignerTransaction[];
  snapshotBefore: GraphDocument;
  treeSnapshotBefore?: TreeDocument;
  revisionBefore?: number;
  rolledBackIds: string[];
} | null {
  if (stack.length === 0) {
    return null;
  }

  if (!transactionId) {
    const txn = stack[stack.length - 1];
    return {
      stack: stack.slice(0, -1),
      snapshotBefore: cloneDocument(txn.snapshotBefore),
      treeSnapshotBefore: txn.treeSnapshotBefore ? cloneDeep(txn.treeSnapshotBefore) : undefined,
      revisionBefore: txn.revisionBefore,
      rolledBackIds: [txn.id],
    };
  }

  const index = stack.findIndex((txn) => txn.id === transactionId);
  if (index === -1) {
    return null;
  }

  const txn = stack[index];
  const innerStack = stack.slice(index);
  // rolledBackIds keeps stack order: outermost requested id first (the
  // rollbackTransaction caller contract returns rolledBackIds[0] as the
  // transactionId), followed by each nested inner id — innermost included.
  const rolledBackIds = innerStack.map((entry) => entry.id);

  return {
    stack: stack.slice(0, index),
    snapshotBefore: cloneDocument(txn.snapshotBefore),
    treeSnapshotBefore: txn.treeSnapshotBefore ? cloneDeep(txn.treeSnapshotBefore) : undefined,
    revisionBefore: txn.revisionBefore,
    rolledBackIds,
  };
}

// P1-MA2.3-002 (arm3 R2.3): undo/redo must hard-reject while a transaction is
// active — silently consuming history steps (or clearing the redo chain)
// during a gesture destroys the editing session. Rejection is observable via
// the same lifecycleHookError channel as the readonly assertion.
export function assertTransactionFree(
  transactionStack: unknown[],
  emit: (event: { type: 'lifecycleHookError'; hook: string; error: Error }) => void,
  methodName: 'undo' | 'redo',
): boolean {
  if (transactionStack.length > 0) {
    emit({
      type: 'lifecycleHookError',
      hook: methodName,
      error: new Error(`${methodName} inside an active transaction is unavailable`),
    });
    return true;
  }
  return false;
}

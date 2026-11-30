import React from 'react';
import { Badge } from '@nop-chaos/ui';
import type { CommandLogEntry } from '../command-tree.js';

/**
 * WT5 console live step tree: client-side incremental consumption of the
 * gateway kernel event stream. The runner rebuilds trees wholesale at window
 * close (`buildCommandTree`); the console anchors each arrival immediately and
 * binds arriving assertions to the most recent step (mirrors the runner's
 * `lastCommandSeq` attribution). Same shared parent/root semantics: an entry
 * whose parent has not arrived (or does not exist) lands at the root layer.
 */

export interface StepNode {
  id: number;
  parentId?: number;
  kind: string;
  summary: string;
  durationMs?: number;
  nodeId?: string;
  actionType?: string;
  rendererType?: string;
  path?: string;
  assertPassed: number;
  assertFailed: number;
  status?: 'pass' | 'fail';
  children: StepNode[];
}

export interface StepTree {
  nodes: Map<number, StepNode>;
  roots: StepNode[];
  /** seq of the most recent entry inserted — the assertion attach anchor. */
  lastSeq?: number;
}

export function createStepTree(): StepTree {
  return { nodes: new Map(), roots: [], lastSeq: undefined };
}

function cloneAlongPath(tree: StepTree, id: number): void {
  const node = tree.nodes.get(id);
  if (!node) return;
  const copy: StepNode = { ...node, children: [...node.children] };
  tree.nodes.set(id, copy);
  if (copy.parentId !== undefined) {
    cloneAlongPath(tree, copy.parentId);
    const parent = tree.nodes.get(copy.parentId);
    if (parent) {
      const index = parent.children.findIndex((child) => child.id === id);
      if (index >= 0) parent.children[index] = copy;
      else parent.children.push(copy);
      return;
    }
  }
  const rootIndex = tree.roots.findIndex((child) => child.id === id);
  if (rootIndex >= 0) tree.roots[rootIndex] = copy;
  else tree.roots.push(copy);
}

export function insertEntries(tree: StepTree, entries: CommandLogEntry[]): StepTree {
  const next: StepTree = { nodes: new Map(tree.nodes), roots: [...tree.roots], lastSeq: tree.lastSeq };
  for (const entry of entries) {
    if (next.nodes.has(entry.seq)) continue;
    const node: StepNode = {
      id: entry.seq,
      kind: entry.kind,
      summary: entry.summary,
      ...(entry.parentId !== undefined ? { parentId: entry.parentId } : {}),
      ...(entry.durationMs !== undefined ? { durationMs: entry.durationMs } : {}),
      ...(entry.nodeId !== undefined ? { nodeId: entry.nodeId } : {}),
      ...(entry.actionType !== undefined ? { actionType: entry.actionType } : {}),
      ...(entry.rendererType !== undefined ? { rendererType: entry.rendererType } : {}),
      ...(entry.path !== undefined ? { path: entry.path } : {}),
      assertPassed: 0,
      assertFailed: 0,
      children: [],
    };
    next.nodes.set(entry.seq, node);
    const parent = entry.parentId !== undefined ? next.nodes.get(entry.parentId) : undefined;
    if (parent) parent.children.push(node);
    else next.roots.push(node);
    next.lastSeq = entry.seq;
  }
  return next;
}

/** Bind an arriving assertion to the most recent step (absent anchor = spec-level, no-op). */
export function attachAssertion(tree: StepTree, passed: boolean): StepTree {
  const anchor = tree.lastSeq;
  if (anchor === undefined) return tree;
  const next: StepTree = { nodes: new Map(tree.nodes), roots: [...tree.roots], lastSeq: anchor };
  cloneAlongPath(next, anchor);
  const node = next.nodes.get(anchor);
  if (!node) return next;
  if (passed) node.assertPassed += 1;
  else node.assertFailed += 1;
  node.status = node.assertFailed > 0 ? 'fail' : 'pass';
  return next;
}

function maxDurationOf(nodes: StepNode[], acc = 0): number {
  for (const node of nodes) {
    if (node.durationMs !== undefined && node.durationMs > acc) acc = node.durationMs;
    acc = maxDurationOf(node.children, acc);
  }
  return acc;
}

function StepRow({ node, depth, maxDuration }: { node: StepNode; depth: number; maxDuration: number }): React.ReactElement {
  return (
    <div data-testid="step-node" data-step-id={node.id} className={depth === 0 ? '' : 'ml-4 border-l border-border pl-2'}>
      <div className="flex items-center gap-2 py-0.5 font-mono text-[11px]">
        <span className="opacity-60">[{node.kind}]</span>
        <span>{node.summary}</span>
        {node.durationMs !== undefined ? (
          <>
            <div className="h-1 w-16 overflow-hidden rounded bg-muted" data-testid="step-duration-track">
              <div className="flux-duration-bar" style={{ width: `${Math.max(6, Math.round((maxDuration > 0 ? node.durationMs / maxDuration : 1) * 100))}%` }} data-testid="step-duration-bar" />
            </div>
            <Badge variant="outline" data-testid="step-duration">{node.durationMs}ms</Badge>
          </>
        ) : null}
        {node.nodeId !== undefined ? <Badge variant="secondary" data-testid="step-node-id">{node.nodeId}</Badge> : null}
        {node.actionType !== undefined ? <Badge variant="secondary">{node.actionType}</Badge> : null}
        {node.rendererType !== undefined ? <Badge variant="outline">{node.rendererType}</Badge> : null}
        {node.path !== undefined ? <span className="opacity-50">{node.path}</span> : null}
        {node.status !== undefined ? (
          <Badge variant={node.status === 'fail' ? 'destructive' : 'secondary'} className="flux-status-badge text-[11px]" data-status={node.status} data-testid="step-status">
            {node.status === 'fail' ? 'fail' : 'pass'}
          </Badge>
        ) : null}
        {node.assertPassed + node.assertFailed > 0 ? (
          <span className="opacity-70" data-testid="step-asserts">
            断言 {node.assertPassed}✓ / {node.assertFailed}✗
          </span>
        ) : null}
      </div>
      {node.children.map((child) => (
        <StepRow key={child.id} node={child} depth={depth + 1} maxDuration={maxDuration} />
      ))}
    </div>
  );
}

export function StepTreeView({ tree }: { tree: StepTree }): React.ReactElement {
  const maxDuration = maxDurationOf(tree.roots);
  return (
    <div data-testid="step-tree">
      {tree.roots.map((node) => (
        <StepRow key={node.id} node={node} depth={0} maxDuration={maxDuration} />
      ))}
    </div>
  );
}

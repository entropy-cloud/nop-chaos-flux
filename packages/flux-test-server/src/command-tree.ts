/**
 * WT5 shared command-tree surface: the kernel event entries and the pure
 * parent/root resolution used by the runner (full rebuild at window close)
 * and the console (incremental live insert). The two consumption modes stay
 * separate; this module is the single owner of the shared shape and the
 * resolve-parent-or-root semantics (orphans land at the root layer).
 */

export interface CommandLogEntry {
  seq: number;
  parentId?: number;
  kind: string;
  summary: string;
  durationMs?: number;
  nodeId?: string;
  actionType?: string;
  rendererType?: string;
  path?: string;
  /** WT11 action forensics: kernel detail line (action input side / error detail). */
  detail?: string;
  /** WT11 action forensics: redacted exportedData as capped JSON text (result/throw side). */
  result?: string;
  resultTruncated?: boolean;
}

export interface CommandLogNode {
  id: number;
  parentId?: number;
  kind: string;
  summary: string;
  durationMs?: number;
  nodeId?: string;
  actionType?: string;
  rendererType?: string;
  path?: string;
  detail?: string;
  result?: string;
  resultTruncated?: boolean;
  /** WT1 Phase 3: derived from bound assertions — any failing → fail, all passing → pass, unbound → absent. */
  status?: 'pass' | 'fail';
  children: CommandLogNode[];
}

export function toCommandNode(entry: CommandLogEntry): CommandLogNode {
  return {
    id: entry.seq,
    kind: entry.kind,
    summary: entry.summary,
    ...(entry.parentId !== undefined ? { parentId: entry.parentId } : {}),
    ...(entry.durationMs !== undefined ? { durationMs: entry.durationMs } : {}),
    ...(entry.nodeId !== undefined ? { nodeId: entry.nodeId } : {}),
    ...(entry.actionType !== undefined ? { actionType: entry.actionType } : {}),
    ...(entry.rendererType !== undefined ? { rendererType: entry.rendererType } : {}),
    ...(entry.path !== undefined ? { path: entry.path } : {}),
    ...(entry.detail !== undefined ? { detail: entry.detail } : {}),
    ...(entry.result !== undefined ? { result: entry.result } : {}),
    ...(entry.resultTruncated !== undefined ? { resultTruncated: entry.resultTruncated } : {}),
    children: [],
  };
}

export function buildCommandTree(entries: CommandLogEntry[]): CommandLogNode[] {
  const byId = new Map<number, CommandLogNode>();
  for (const entry of entries) {
    byId.set(entry.seq, toCommandNode(entry));
  }
  const roots: CommandLogNode[] = [];
  for (const entry of entries) {
    const node = byId.get(entry.seq)!;
    const parent = entry.parentId !== undefined ? byId.get(entry.parentId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}

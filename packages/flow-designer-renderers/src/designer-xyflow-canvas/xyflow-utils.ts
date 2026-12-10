import type { Edge, Node } from '@xyflow/react';
import type { DesignerSnapshot, NodeTypeConfig } from '@nop-chaos/flow-designer-core';
import type {
  DesignerFlowEdgeData,
  DesignerFlowNodeData,
  DesignerXyflowControlledViewport,
  XyflowViewportChange,
} from './types.js';

export const VIEWPORT_EPSILON = 0.001;

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value !== 'number') {
    return undefined;
  }

  return Number.isFinite(value) ? value : undefined;
}

export function resolveNodeSize(
  node: DesignerSnapshot['doc']['nodes'][number],
  nodeTypeSize: { minWidth?: number; minHeight?: number } | undefined,
  nodeType?: NodeTypeConfig,
  isTreeMode?: boolean,
) {
  const data = (node.data ?? {}) as Record<string, unknown>;
  const size = (data.size ?? {}) as Record<string, unknown>;

  const treeSize = isTreeMode ? nodeType?.tree?.layoutSize : undefined;

  const width =
    treeSize?.width ??
    toFiniteNumber(data.width) ??
    toFiniteNumber(data.nodeWidth) ??
    toFiniteNumber(size.width) ??
    toFiniteNumber(nodeTypeSize?.minWidth) ??
    220;

  const height =
    treeSize?.height ??
    toFiniteNumber(data.height) ??
    toFiniteNumber(data.nodeHeight) ??
    toFiniteNumber(size.height) ??
    toFiniteNumber(nodeTypeSize?.minHeight) ??
    80;

  return { width, height };
}

export function createXyflowNodes(
  snapshot: Pick<DesignerSnapshot, 'doc' | 'selection' | 'activeBranch'>,
  nodeTypeSizeMap?: Map<string, { minWidth?: number; minHeight?: number }>,
  documentMode?: 'graph' | 'tree',
  nodeTypeMap?: Map<string, NodeTypeConfig>,
): Node[] {
  const branchFocusedNodeId = snapshot.activeBranch?.childId;
  const isTreeMode = documentMode === 'tree';
  // plan 475 Phase 1（M-2）：selected 由全量 selectedNodeIds 映射（不再取 activeNodeId[0]），
  // 否则多选在下一次快照同步时被坍缩回单选。
  const selectedNodeIds = new Set(snapshot.selection.selectedNodeIds);
  return snapshot.doc.nodes.map((node) => {
    const nodeType = nodeTypeMap?.get(node.type);
    const resolved = resolveNodeSize(node, nodeTypeSizeMap?.get(node.type), nodeType, isTreeMode);
    return {
      ...(isTreeMode
        ? {
            width: resolved.width,
            height: resolved.height,
            // plan 475 Phase 2：树分支同样预填 measured，消除 bugs/11 error#015 的残留风险面
            measured: { width: resolved.width, height: resolved.height },
          }
        : {
            width: resolved.width,
            height: resolved.height,
            measured: { width: resolved.width, height: resolved.height },
          }),
      id: node.id,
      type: 'designerNode',
      position: { ...node.position },
      selected: selectedNodeIds.has(node.id),
      data: {
        ...(node.data ?? {}),
        label: String(node.data.label ?? node.id),
        typeLabel: node.type,
        typeId: node.type,
        __fdTreeMode: isTreeMode,
        __fdBranchFocused: branchFocusedNodeId === node.id,
        width: resolved.width,
        height: resolved.height,
      } satisfies DesignerFlowNodeData,
    };
  });
}

export function createXyflowEdges(
  snapshot: Pick<DesignerSnapshot, 'doc' | 'selection' | 'activeBranch'>,
  documentMode?: 'graph' | 'tree',
): Edge[] {
  const edgeType = documentMode === 'tree' ? 'dingflowEdge' : 'designerEdge';
  const branchFocusedNodeId = snapshot.activeBranch?.childId;
  const selectedEdgeIds = new Set(snapshot.selection.selectedEdgeIds);
  return snapshot.doc.edges.map((edge) => ({
    id: edge.id,
    type: edgeType,
    source: edge.source,
    target: edge.target,
    sourceHandle: documentMode === 'tree' ? 'tree-out' : edge.sourcePort,
    targetHandle: documentMode === 'tree' ? 'tree-in' : edge.targetPort,
    label: String(edge.data.label ?? edge.id),
    data: {
      ...(edge.data ?? {}),
      label: String(edge.data.label ?? edge.id),
      typeId: edge.type,
      __fdBranchFocused:
        branchFocusedNodeId != null &&
        (edge.source === branchFocusedNodeId || edge.target === branchFocusedNodeId),
    } satisfies DesignerFlowEdgeData,
    selected: selectedEdgeIds.has(edge.id),
  }));
}

export function normalizeControlledViewport(viewport: {
  x: number;
  y: number;
  zoom: number;
}): DesignerXyflowControlledViewport {
  return {
    x: Number(viewport.x.toFixed(2)),
    y: Number(viewport.y.toFixed(2)),
    zoom: Number(viewport.zoom.toFixed(3)),
  };
}

// WA-flowr-004 (plan 573): this comparator previously existed twice with the
// same name and no cross-reference — exact `===` in designer-command-adapter
// -helpers (persist dedup: a real viewport change must never be dropped) and
// this ε-tolerance one (live xyflow float echo suppression). Unified here with
// an explicit epsilon parameter; callers declare which semantics they need.
export function viewportsEqual(
  left: DesignerXyflowControlledViewport,
  right: DesignerXyflowControlledViewport,
  epsilon = 0,
) {
  if (epsilon <= 0) {
    return left.x === right.x && left.y === right.y && left.zoom === right.zoom;
  }
  return (
    Math.abs(left.x - right.x) < epsilon &&
    Math.abs(left.y - right.y) < epsilon &&
    Math.abs(left.zoom - right.zoom) < epsilon
  );
}

export function normalizeViewportChange(
  value: XyflowViewportChange | null | undefined,
): DesignerXyflowControlledViewport | null {
  if (
    !value ||
    typeof value.x !== 'number' ||
    typeof value.y !== 'number' ||
    typeof value.zoom !== 'number'
  ) {
    return null;
  }

  return normalizeControlledViewport({ x: value.x, y: value.y, zoom: value.zoom });
}

export function normalizePositionSignature(position: { x: number; y: number }) {
  return `${Math.round(position.x)}:${Math.round(position.y)}`;
}

export function parsePositionSignature(signature: string): { x: number; y: number } | null {
  const parts = signature.split(':');
  if (parts.length !== 2) {
    return null;
  }
  const x = Number(parts[0]);
  const y = Number(parts[1]);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  return { x, y };
}

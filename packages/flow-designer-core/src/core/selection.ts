import type { SelectionSummary } from '../types.js';

export interface DesignerSelectionState {
  selectedNodeIds: string[];
  selectedEdgeIds: string[];
  activeBranchId: string | null;
}

function sameIds(left: string[], right: string[]): boolean {
  if (left === right) {
    return true;
  }
  if (left.length !== right.length) {
    return false;
  }
  return left.every((value, index) => value === right[index]);
}

export function createSelectionState(): DesignerSelectionState {
  return {
    selectedNodeIds: [],
    selectedEdgeIds: [],
    activeBranchId: null,
  };
}

export function getSelectionSummary(state: DesignerSelectionState): SelectionSummary {
  return {
    selectedNodeIds: state.selectedNodeIds,
    selectedEdgeIds: state.selectedEdgeIds,
    activeNodeId: state.selectedNodeIds[0] ?? null,
    activeEdgeId: state.selectedEdgeIds[0] ?? null,
    activeBranchId: state.activeBranchId,
  };
}

export function selectSingleNode(
  state: DesignerSelectionState,
  nodeId: string | null,
): DesignerSelectionState {
  if (
    nodeId === null &&
    state.selectedNodeIds.length === 0 &&
    state.selectedEdgeIds.length === 0 &&
    state.activeBranchId === null
  ) {
    return state;
  }
  if (
    nodeId !== null &&
    state.selectedNodeIds.length === 1 &&
    state.selectedNodeIds[0] === nodeId &&
    state.selectedEdgeIds.length === 0 &&
    state.activeBranchId === null
  ) {
    return state;
  }

  return {
    selectedNodeIds: nodeId ? [nodeId] : [],
    selectedEdgeIds: [],
    activeBranchId: null,
  };
}

export function selectSingleEdge(
  state: DesignerSelectionState,
  edgeId: string | null,
): DesignerSelectionState {
  if (
    edgeId === null &&
    state.selectedNodeIds.length === 0 &&
    state.selectedEdgeIds.length === 0 &&
    state.activeBranchId === null
  ) {
    return state;
  }
  if (
    edgeId !== null &&
    state.selectedEdgeIds.length === 1 &&
    state.selectedEdgeIds[0] === edgeId &&
    state.selectedNodeIds.length === 0 &&
    state.activeBranchId === null
  ) {
    return state;
  }

  return {
    selectedNodeIds: [],
    selectedEdgeIds: edgeId ? [edgeId] : [],
    activeBranchId: null,
  };
}

export function clearSelectionState(state: DesignerSelectionState): DesignerSelectionState {
  if (
    state.selectedNodeIds.length === 0 &&
    state.selectedEdgeIds.length === 0 &&
    state.activeBranchId === null
  ) {
    return state;
  }
  return createSelectionState();
}

export function toggleNodeSelection(
  state: DesignerSelectionState,
  nodeId: string,
): DesignerSelectionState {
  if (state.selectedNodeIds.includes(nodeId)) {
    return {
      selectedNodeIds: state.selectedNodeIds.filter((id) => id !== nodeId),
      selectedEdgeIds: state.selectedEdgeIds,
      activeBranchId: state.activeBranchId,
    };
  }

  return {
    selectedNodeIds: [...state.selectedNodeIds, nodeId],
    selectedEdgeIds: [],
    activeBranchId: null,
  };
}

export function toggleExistingEdgeSelection(
  state: DesignerSelectionState,
  edgeId: string,
): DesignerSelectionState {
  if (state.selectedEdgeIds.includes(edgeId)) {
    return {
      selectedNodeIds: state.selectedNodeIds,
      selectedEdgeIds: state.selectedEdgeIds.filter((id) => id !== edgeId),
      activeBranchId: state.activeBranchId,
    };
  }

  return {
    selectedNodeIds: [],
    selectedEdgeIds: [...state.selectedEdgeIds, edgeId],
    activeBranchId: null,
  };
}

export function selectAllNodeIds(
  state: DesignerSelectionState,
  nodeIds: string[],
): DesignerSelectionState {
  if (
    sameIds(state.selectedNodeIds, nodeIds) &&
    state.selectedEdgeIds.length === 0 &&
    state.activeBranchId === null
  ) {
    return state;
  }

  return {
    selectedNodeIds: nodeIds,
    selectedEdgeIds: [],
    activeBranchId: null,
  };
}

export function setSelectionState(
  state: DesignerSelectionState,
  nodeIds: string[],
  edgeIds: string[],
): DesignerSelectionState {
  if (
    sameIds(state.selectedNodeIds, nodeIds) &&
    sameIds(state.selectedEdgeIds, edgeIds) &&
    state.activeBranchId === null
  ) {
    return state;
  }

  return {
    selectedNodeIds: nodeIds,
    selectedEdgeIds: edgeIds,
    activeBranchId: null,
  };
}

export function removeEdgeFromSelection(
  state: DesignerSelectionState,
  edgeId: string,
): DesignerSelectionState {
  if (!state.selectedEdgeIds.includes(edgeId)) {
    return state;
  }

  return {
    selectedNodeIds: state.selectedNodeIds,
    selectedEdgeIds: state.selectedEdgeIds.filter((id) => id !== edgeId),
    activeBranchId: state.activeBranchId,
  };
}

export function selectActiveBranch(
  state: DesignerSelectionState,
  ownerNodeId: string,
  branchId: string | null,
): DesignerSelectionState {
  if (
    state.selectedNodeIds.length === 1 &&
    state.selectedNodeIds[0] === ownerNodeId &&
    state.selectedEdgeIds.length === 0 &&
    state.activeBranchId === branchId
  ) {
    return state;
  }

  return {
    selectedNodeIds: [ownerNodeId],
    selectedEdgeIds: [],
    activeBranchId: branchId,
  };
}

export function pruneSelectionForDocument(
  state: DesignerSelectionState,
  doc: { nodes: readonly { id: string }[]; edges: readonly { id: string }[] },
): DesignerSelectionState {
  const nodeIds = new Set(doc.nodes.map((node) => node.id));
  const edgeIds = new Set(doc.edges.map((edge) => edge.id));
  const nextNodeIds = state.selectedNodeIds.filter((id) => nodeIds.has(id));
  const nextEdgeIds = state.selectedEdgeIds.filter((id) => edgeIds.has(id));
  const activeNodeSurvived =
    nextNodeIds.length > 0 && nextNodeIds[0] === state.selectedNodeIds[0];
  const nextActiveBranchId = activeNodeSurvived ? state.activeBranchId : null;

  if (
    nextNodeIds.length === state.selectedNodeIds.length &&
    nextEdgeIds.length === state.selectedEdgeIds.length &&
    nextActiveBranchId === state.activeBranchId
  ) {
    return state;
  }

  return {
    selectedNodeIds: nextNodeIds,
    selectedEdgeIds: nextEdgeIds,
    activeBranchId: nextActiveBranchId,
  };
}

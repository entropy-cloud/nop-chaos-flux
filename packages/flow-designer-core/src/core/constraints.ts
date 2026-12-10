import type { GraphDocument, NormalizedDesignerConfig, NodeConstraintConfig } from '../types.js';

// WA-flow-designer-core-005: these strings predate the playground→core
// extraction (c936fcc38) and described the demo page; they surface to hosts
// as reconnect failure reasons, so they describe the rule, not a demo.
export const EDGE_SELF_LOOP_ERROR = 'Self-loop edges are not allowed.';
export const EDGE_MISSING_NODE_ERROR = 'Edges must connect existing nodes.';
export const EDGE_DUPLICATE_ERROR = 'Duplicate edges are not allowed.';
const EDGE_DEGREE_CONSTRAINT_ERROR = 'Edge connection violates node degree or direction constraints.';

export function countNodesOfType(doc: GraphDocument, type: string): number {
  return doc.nodes.filter((node) => node.type === type).length;
}

function countIncomingEdges(doc: GraphDocument, nodeId: string, ignoreEdgeId?: string): number {
  return doc.edges.filter((edge) => edge.id !== ignoreEdgeId && edge.target === nodeId).length;
}

function countOutgoingEdges(doc: GraphDocument, nodeId: string, ignoreEdgeId?: string): number {
  return doc.edges.filter((edge) => edge.id !== ignoreEdgeId && edge.source === nodeId).length;
}

function findEdgeNodes(doc: GraphDocument, source: string, target: string) {
  return {
    sourceNode: doc.nodes.find((node) => node.id === source),
    targetNode: doc.nodes.find((node) => node.id === target),
  };
}

export function validateEdgeDegreeConstraints(
  doc: GraphDocument,
  normalizedConfig: NormalizedDesignerConfig,
  source: string,
  target: string,
  ignoreEdgeId?: string,
): string | undefined {
  const { sourceNode, targetNode } = findEdgeNodes(doc, source, target);

  if (sourceNode) {
    const sourceType = normalizedConfig.nodeTypes.get(sourceNode.type);
    if (sourceType?.constraints?.allowOutgoing === false) {
      return EDGE_DEGREE_CONSTRAINT_ERROR;
    }
    const maxOut = sourceType?.constraints?.maxOutgoing;
    if (maxOut !== undefined && countOutgoingEdges(doc, source, ignoreEdgeId) >= maxOut) {
      return EDGE_DEGREE_CONSTRAINT_ERROR;
    }
  }

  if (targetNode) {
    const targetType = normalizedConfig.nodeTypes.get(targetNode.type);
    if (targetType?.constraints?.allowIncoming === false) {
      return EDGE_DEGREE_CONSTRAINT_ERROR;
    }
    const maxIn = targetType?.constraints?.maxIncoming;
    if (maxIn !== undefined && countIncomingEdges(doc, target, ignoreEdgeId) >= maxIn) {
      return EDGE_DEGREE_CONSTRAINT_ERROR;
    }
  }

  return undefined;
}

export function checkMaxInstances(
  doc: GraphDocument,
  constraints: NodeConstraintConfig | undefined,
  type: string,
): boolean {
  if (!constraints?.maxInstances || constraints.maxInstances === 'unlimited') {
    return true;
  }
  return countNodesOfType(doc, type) < constraints.maxInstances;
}

export function checkMinInstances(
  doc: GraphDocument,
  constraints: NodeConstraintConfig | undefined,
  type: string,
): boolean {
  if (constraints?.minInstances === undefined) {
    return true;
  }
  return countNodesOfType(doc, type) > constraints.minInstances;
}

export function hasEdgeConnection(
  doc: GraphDocument,
  source: string,
  target: string,
  sourcePort?: string,
  targetPort?: string,
  ignoreEdgeId?: string,
): boolean {
  return doc.edges.some(
    (edge) =>
      edge.id !== ignoreEdgeId &&
      edge.source === source &&
      edge.target === target &&
      edge.sourcePort === sourcePort &&
      edge.targetPort === targetPort,
  );
}

export function validateEdgeConnection(
  doc: GraphDocument,
  normalizedConfig: NormalizedDesignerConfig,
  source: string,
  target: string,
  sourcePort?: string,
  targetPort?: string,
  ignoreEdgeId?: string,
): string | undefined {
  const { sourceNode, targetNode } = findEdgeNodes(doc, source, target);

  if (!sourceNode || !targetNode) {
    return EDGE_MISSING_NODE_ERROR;
  }
  if (!normalizedConfig.rules.allowSelfLoop && source === target) {
    return EDGE_SELF_LOOP_ERROR;
  }
  if (
    !normalizedConfig.rules.allowMultiEdge &&
    hasEdgeConnection(doc, source, target, sourcePort, targetPort, ignoreEdgeId)
  ) {
    return EDGE_DUPLICATE_ERROR;
  }

  return undefined;
}

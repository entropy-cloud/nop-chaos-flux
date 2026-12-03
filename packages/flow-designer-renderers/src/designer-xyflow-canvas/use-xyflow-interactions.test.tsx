import { describe, expect, it, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { Edge, Node } from '@xyflow/react';
import { useXyflowInteractions } from './use-xyflow-interactions.js';
import { useXyflowSync } from './use-xyflow-sync.js';
import { normalizePositionSignature } from './xyflow-utils.js';

// P1-MA4.3-002 sibling / P1-MA4.4-002 regression guard: xyflow remove-change
// -> delete translation. canvas-adapters.md:139-153 names the delete
// translation as the minimum regression surface; the 49 existing renderer
// tests never asserted the remove branch (audit Round A / A-02).

function createParams() {
  return {
    onNodesChangeInternal: vi.fn(),
    onEdgesChangeInternal: vi.fn(),
    onSelectionToggles: vi.fn(),
    onDeleteNode: vi.fn(),
    onDeleteEdge: vi.fn(),
    onMoveNode: vi.fn(),
    onCompleteReconnect: vi.fn(),
    onViewportChange: vi.fn(),
    lastCommittedPositionsRef: { current: new Map<string, string>() },
  } as never as Parameters<typeof useXyflowInteractions>[0];
}

describe('xyflow remove-change -> delete translation (P1-MA4.4-002)', () => {
  it('a node remove change translates to onDeleteNode for that node id', () => {
    const params = createParams();
    const { result } = renderHook(() => useXyflowInteractions(params));

    act(() => {
      result.current.handleNodesChange([
        { type: 'remove', id: 'node-1' },
      ] as never);
    });

    expect(params.onDeleteNode).toHaveBeenCalledTimes(1);
    expect(params.onDeleteNode).toHaveBeenCalledWith('node-1', undefined);
  });

  it('an edge remove change translates to onDeleteEdge for that edge id', () => {
    const params = createParams();
    const { result } = renderHook(() => useXyflowInteractions(params));

    act(() => {
      result.current.handleEdgesChange([
        { type: 'remove', id: 'edge-1' },
      ] as never);
    });

    expect(params.onDeleteEdge).toHaveBeenCalledTimes(1);
    expect(params.onDeleteEdge).toHaveBeenCalledWith('edge-1', undefined);
  });

  it('non-remove changes do not trigger deletes', () => {
    const params = createParams();
    const { result } = renderHook(() => useXyflowInteractions(params));

    act(() => {
      result.current.handleNodesChange([
        { type: 'select', id: 'node-1', selected: true },
      ] as never);
    });

    expect(params.onDeleteNode).not.toHaveBeenCalled();
    expect(params.onDeleteEdge).not.toHaveBeenCalled();
  });
});

// P1-MA5.1-002 / P1-MA1.5-004: Escape must roll an active drag back to the
// pre-drag committed positions (using the canonical colon signature / synced
// committed positions), clear the active multi-selection, and NOT roll back
// already-completed drags.
describe('xyflow Escape cancels drag and clears selection (P1-MA5.1-002 / P1-MA1.5-004)', () => {
  it('rolls back actively dragged nodes to pre-drag positions and deselects on Escape', () => {
    const params = createParams();
    params.lastCommittedPositionsRef.current.set('node-1', normalizePositionSignature({ x: 100, y: 200 }));
    params.lastCommittedPositionsRef.current.set('node-2', normalizePositionSignature({ x: 40, y: 60 }));
    const { result } = renderHook(() => useXyflowInteractions(params));

    act(() => {
      result.current.handleNodesChange([
        { id: 'node-1', type: 'select', selected: true },
        { id: 'node-2', type: 'select', selected: true },
        // drag begins and moves mid-flight (still dragging: true, not yet committed)
        { id: 'node-1', type: 'position', dragging: true, position: { x: 150, y: 250 } },
        { id: 'node-2', type: 'position', dragging: true, position: { x: 90, y: 110 } },
        { id: 'node-1', type: 'position', dragging: true, position: { x: 300, y: 400 } },
        { id: 'node-2', type: 'position', dragging: true, position: { x: 500, y: 600 } },
      ] as never);
    });

    params.onNodesChangeInternal.mockClear();

    act(() => {
      result.current.handleEscape();
    });

    const rollbacks = params.onNodesChangeInternal.mock.calls
      .map((call) => call[0])
      .flat() as Array<{ id: string; type: string; position?: { x: number; y: number }; selected?: boolean }>;

    const node1Rollback = rollbacks.find((c) => c.id === 'node-1' && c.type === 'position');
    const node2Rollback = rollbacks.find((c) => c.id === 'node-2' && c.type === 'position');
    expect(node1Rollback?.position).toEqual({ x: 100, y: 200 });
    expect(node2Rollback?.position).toEqual({ x: 40, y: 60 });

    const deselects = rollbacks.filter((c) => c.type === 'select');
    expect(deselects).toHaveLength(2);
    expect(deselects.every((c) => c.selected === false)).toBe(true);
  });

  it('does NOT revert a completed drag when Escape is pressed afterwards', () => {
    const params = createParams();
    params.lastCommittedPositionsRef.current.set('node-1', normalizePositionSignature({ x: 100, y: 200 }));
    const { result } = renderHook(() => useXyflowInteractions(params));

    act(() => {
      result.current.handleNodesChange([
        { id: 'node-1', type: 'select', selected: true },
        { id: 'node-1', type: 'position', dragging: true, position: { x: 150, y: 250 } },
        { id: 'node-1', type: 'position', dragging: false, position: { x: 300, y: 400 } },
      ] as never);
    });

    params.onNodesChangeInternal.mockClear();
    params.onMoveNode.mockClear();

    act(() => {
      result.current.handleEscape();
    });

    expect(params.onMoveNode).not.toHaveBeenCalled();
    const changes = params.onNodesChangeInternal.mock.calls
      .map((call) => call[0])
      .flat() as Array<{ id: string; type: string }>;
    expect(changes.filter((c) => c.type === 'position')).toHaveLength(0);
    expect(changes.filter((c) => c.type === 'select')).toHaveLength(1);
  });

  it('Escape with no active drag and no selection issues no changes', () => {
    const params = createParams();
    const { result } = renderHook(() => useXyflowInteractions(params));

    act(() => {
      result.current.handleEscape();
    });

    expect(params.onNodesChangeInternal).not.toHaveBeenCalled();
  });

  // P1-MA1.4-001 / P1-MA1.5-004: the rollback must travel the core document channel
  // (onMoveNode + committed-signature update), not just the local RF setter —
  // otherwise the next snapshot sync (adoptSnapshotPosition) swallows the
  // restored positions back to the drag-committed document values.
  it('routes active drag rollback through the core move channel and refreshes committed signatures', () => {
    const params = createParams();
    params.lastCommittedPositionsRef.current.set('node-1', normalizePositionSignature({ x: 100, y: 200 }));
    params.lastCommittedPositionsRef.current.set('node-2', normalizePositionSignature({ x: 40, y: 60 }));
    const { result } = renderHook(() => useXyflowInteractions(params));

    act(() => {
      result.current.handleNodesChange([
        { id: 'node-1', type: 'select', selected: true },
        { id: 'node-2', type: 'select', selected: true },
        { id: 'node-1', type: 'position', dragging: true, position: { x: 300, y: 400 } },
        { id: 'node-2', type: 'position', dragging: true, position: { x: 500, y: 600 } },
      ] as never);
    });

    params.onNodesChangeInternal.mockClear();
    params.onMoveNode.mockClear();

    act(() => {
      result.current.handleEscape();
    });

    expect(params.onMoveNode).toHaveBeenCalledWith('node-1', undefined, { x: 100, y: 200 });
    expect(params.onMoveNode).toHaveBeenCalledWith('node-2', undefined, { x: 40, y: 60 });
    // committed signatures must be refreshed so the next snapshot sync sees
    // snapshot == committed and keeps the restored local positions.
    expect(params.lastCommittedPositionsRef.current.get('node-1')).toBe('100:200');
    expect(params.lastCommittedPositionsRef.current.get('node-2')).toBe('40:60');
    // the local RF layer still receives the rollback positions for the visual restore
    const rollbacks = params.onNodesChangeInternal.mock.calls
      .map((call) => call[0])
      .flat() as Array<{ id: string; type: string; position?: { x: number; y: number } }>;
    const node1Rollback = rollbacks.find((c) => c.id === 'node-1' && c.type === 'position');
    expect(node1Rollback?.position).toEqual({ x: 100, y: 200 });
  });

  // Integrated useXyflowSync + useXyflowInteractions regression (P1-MA1.5-004):
  // without any manual seeding of lastCommittedPositionsRef, Escape during an
  // active drag rolls back both on the first drag and after a committed drag
  // whose lastCommittedPositionsRef entry was cleared by snapshot sync.
  it('rolls back via real useXyflowSync + useXyflowInteractions without manual ref seeding', () => {
    const onMoveNode = vi.fn();
    const onSelectionToggles = vi.fn();
    const initialNodes: Node[] = [
      { id: 'node-1', type: 'designerNode', position: { x: 120, y: 240 }, data: { label: 'A' } },
    ];
    const emptyEdges: Edge[] = [];

    const { result, rerender } = renderHook(
      ({ snapshotNodes }: { snapshotNodes: Node[] }) => {
        const sync = useXyflowSync({
          snapshotNodes,
          snapshotEdges: emptyEdges,
          hoveredEdgeId: null,
        });
        const interactions = useXyflowInteractions({
          viewport: { x: 0, y: 0, zoom: 1 },
          onNodesChangeInternal: sync.onNodesChangeInternal,
          onEdgesChangeInternal: sync.onEdgesChangeInternal,
          lastCommittedPositionsRef: sync.lastCommittedPositionsRef,
          committedPositionsRef: sync.committedPositionsRef,
          onDeleteNode: vi.fn(),
          onMoveNode,
          onDeleteEdge: vi.fn(),
          onStartConnection: vi.fn(),
          onCompleteConnection: vi.fn(),
          onStartReconnect: vi.fn(),
          onCompleteReconnect: vi.fn(),
          onViewportChange: vi.fn(),
          onSelectionToggles,
        });
        return { sync, interactions };
      },
      { initialProps: { snapshotNodes: initialNodes } },
    );

    // 1. First drag right after mount (lastCommittedPositionsRef is empty) -> Escape rolls back to (120, 240)
    act(() => {
      result.current.interactions.handleNodesChange([
        { id: 'node-1', type: 'position', dragging: true, position: { x: 260, y: 380 } },
      ] as never);
    });
    expect(result.current.sync.localNodes[0]?.position).toEqual({ x: 260, y: 380 });

    act(() => {
      result.current.interactions.handleEscape();
    });
    expect(onMoveNode).toHaveBeenCalledWith('node-1', undefined, { x: 120, y: 240 });
    expect(result.current.sync.localNodes[0]?.position).toEqual({ x: 120, y: 240 });

    // 2. Complete a real drag to (300, 420) and let snapshot sync acknowledge (clearing lastCommittedPositionsRef)
    onMoveNode.mockClear();
    act(() => {
      result.current.interactions.handleNodesChange([
        { id: 'node-1', type: 'position', dragging: true, position: { x: 200, y: 300 } },
        { id: 'node-1', type: 'position', dragging: false, position: { x: 300, y: 420 } },
      ] as never);
    });
    expect(onMoveNode).toHaveBeenCalledWith('node-1', undefined, { x: 300, y: 420 });

    rerender({
      snapshotNodes: [
        { id: 'node-1', type: 'designerNode', position: { x: 300, y: 420 }, data: { label: 'A' } },
      ],
    });
    expect(result.current.sync.lastCommittedPositionsRef.current.size).toBe(0);

    // Escape after completed drag must NOT revert the committed (300, 420) position
    onMoveNode.mockClear();
    act(() => {
      result.current.interactions.handleEscape();
    });
    expect(onMoveNode).not.toHaveBeenCalled();

    // 3. Second drag after snapshot ack -> Escape rolls back to newly committed (300, 420)
    act(() => {
      result.current.interactions.handleNodesChange([
        { id: 'node-1', type: 'position', dragging: true, position: { x: 600, y: 700 } },
      ] as never);
    });
    act(() => {
      result.current.interactions.handleEscape();
    });
    expect(onMoveNode).toHaveBeenCalledWith('node-1', undefined, { x: 300, y: 420 });
    expect(result.current.sync.localNodes[0]?.position).toEqual({ x: 300, y: 420 });
  });

  // P1-MA1.4-001: selection clearing must be reported through the selection
  // bridge (core onSelectionReport), not only flipped in the local RF layer —
  // otherwise core selection survives the Escape and "revives" on next sync.
  it('reports deselect toggles through the selection bridge on Escape', () => {
    const params = createParams();
    const { result } = renderHook(() => useXyflowInteractions(params));

    act(() => {
      result.current.handleNodesChange([
        { id: 'node-1', type: 'select', selected: true },
        { id: 'node-2', type: 'select', selected: true },
      ] as never);
    });

    params.onSelectionToggles.mockClear();

    act(() => {
      result.current.handleEscape();
    });

    const toggles = params.onSelectionToggles.mock.calls
      .map((call) => call[0])
      .flat() as Array<{ id: string; selected: boolean }>;
    expect(toggles).toHaveLength(2);
    expect(toggles.every((t) => t.selected === false)).toBe(true);
    expect(toggles.map((t) => t.id).sort()).toEqual(['node-1', 'node-2']);
  });
});

import { describe, expect, it } from 'vitest';
import { createDesignerCore, createTreeDesignerCore } from '../core.js';
import type { DesignerConfig, DesignerEvent, GraphDocument, TreeDocument } from '../types.js';

function createGraphConfig(overrides?: Partial<DesignerConfig>): DesignerConfig {
  return {
    version: '1.0.0',
    kind: 'flow',
    nodeTypes: [
      {
        id: 'start',
        label: 'Start',
        defaults: { label: 'Start' },
        constraints: { allowIncoming: false, maxOutgoing: 1 },
      },
      {
        id: 'task',
        label: 'Task',
        defaults: { label: 'Task' },
      },
      {
        id: 'singleIn',
        label: 'SingleIn',
        defaults: { label: 'SingleIn' },
        constraints: { maxIncoming: 1 },
      },
      {
        id: 'end',
        label: 'End',
        defaults: { label: 'End' },
        constraints: { allowOutgoing: false },
      },
    ],
    edgeTypes: [{ id: 'default', label: 'Flow', defaults: { label: 'Flow' } }],
    palette: { groups: [{ id: 'basic', label: 'Basic', nodeTypes: ['start', 'task', 'singleIn', 'end'] }] },
    ...overrides,
  };
}

function createGraphDoc(): GraphDocument {
  return {
    id: 'doc-1',
    kind: 'flow',
    name: 'Test Flow',
    version: '1.0.0',
    nodes: [
      { id: 'n1', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
      { id: 'n2', type: 'task', position: { x: 100, y: 0 }, data: { label: 'Task A' } },
      { id: 'n3', type: 'singleIn', position: { x: 200, y: 0 }, data: { label: 'SingleIn' } },
      { id: 'n4', type: 'end', position: { x: 300, y: 0 }, data: { label: 'End' } },
    ],
    edges: [],
    viewport: { x: 0, y: 0, zoom: 1 },
  };
}

function createTreeConfig(): DesignerConfig {
  return {
    ...createGraphConfig(),
    documentMode: 'tree',
    treeConfig: {
      layout: { direction: 'TB', nodeSpacing: 60, layerSpacing: 100 },
      showGatewayNodes: false,
      showMergeNodes: false,
    },
  };
}

function createTreeDoc(label = 'Root'): TreeDocument {
  return {
    id: 'tree-1',
    kind: 'flow',
    name: 'Test Tree',
    version: '1.0.0',
    root: {
      id: 'root-1',
      type: 'start',
      data: { label },
      next: {
        id: 'task-1',
        type: 'task',
        data: { label: 'Child' },
      },
    },
  };
}

describe('P1-MA1.5-008: transactionStack cleared on host replacement and restore', () => {
  it('clears active transactionStack in replaceDocumentFromHost so undo/redo are not permanently blocked', () => {
    const core = createDesignerCore(createGraphDoc(), createGraphConfig());
    const events: DesignerEvent[] = [];
    core.subscribe((e) => events.push(e));

    const txId = core.beginTransaction('open-before-host-replace');
    core.updateNode('n2', { label: 'In Tx' });
    expect(core.isInTransaction()).toBe(true);

    const nextDoc: GraphDocument = {
      ...createGraphDoc(),
      nodes: [{ id: 'host-n1', type: 'task', position: { x: 10, y: 10 }, data: { label: 'Host Node' } }],
    };
    core.replaceDocumentFromHost(nextDoc);

    expect(core.isInTransaction()).toBe(false);
    expect(events.some((e) => e.type === 'transactionRolledBack' && e.transactionId === txId)).toBe(true);
    // Subsequent rollback of stale txId must fail cleanly without overwriting host doc
    expect(core.rollbackTransaction(txId).ok).toBe(false);
    expect(core.getDocument().nodes[0]?.id).toBe('host-n1');

    // New edits and undo/redo work normally
    core.updateNode('host-n1', { label: 'Edited Host Node' });
    expect(core.canUndo()).toBe(true);
    core.undo();
    expect(core.getDocument().nodes[0]?.data.label).toBe('Host Node');
  });

  it('clears active transactionStack in restore() so undo works and stale rollback cannot overwrite restored doc', () => {
    const core = createDesignerCore(createGraphDoc(), createGraphConfig());
    core.save();

    const txId = core.beginTransaction('open-before-restore');
    core.updateNode('n2', { label: 'Unsaved Edit' });
    expect(core.isInTransaction()).toBe(true);

    core.restore();

    expect(core.isInTransaction()).toBe(false);
    expect(core.getDocument().nodes.find((n) => n.id === 'n2')?.data.label).toBe('Task A');
    expect(core.rollbackTransaction(txId).ok).toBe(false);

    core.updateNode('n2', { label: 'After Restore' });
    core.undo();
    expect(core.getDocument().nodes.find((n) => n.id === 'n2')?.data.label).toBe('Task A');
  });

  it('clears active transactionStack in replaceTreeFromHost()', () => {
    const creation = createTreeDesignerCore(createTreeDoc('Initial'), createTreeConfig());
    expect(creation.ok).toBe(true);
    if (!creation.ok) throw new Error('tree core creation failed');
    const core = creation.core;

    const txId = core.beginTransaction('tree-tx');
    core.updateTreeNodeData('root-1', { label: 'In Tx' });
    expect(core.isInTransaction()).toBe(true);

    const replaced = core.replaceTreeFromHost(createTreeDoc('From Host'), 1);
    expect(replaced.ok).toBe(true);
    expect(core.isInTransaction()).toBe(false);
    expect(core.getTreeDocument()?.root.data.label).toBe('From Host');
    expect(core.rollbackTransaction(txId).ok).toBe(false);

    core.updateTreeNodeData('root-1', { label: 'After Host Replace' });
    core.undo();
    expect(core.getTreeDocument()?.root.data.label).toBe('From Host');
  });
});

describe('P1-MA1.5-009: rollbackTransaction nested revision/dirty & tree/viewport events', () => {
  it('preserves dirty state after nested inner rollback + outer commit', () => {
    const core = createDesignerCore(createGraphDoc(), createGraphConfig());
    core.save();
    expect(core.isDirty()).toBe(false);

    const tx1 = core.beginTransaction('outer');
    core.updateNode('n2', { label: 'D1' });
    expect(core.isDirty()).toBe(true);

    const tx2 = core.beginTransaction('inner');
    core.updateNode('n2', { label: 'D2' });

    const rolled = core.rollbackTransaction(tx2);
    expect(rolled).toEqual({ ok: true, transactionId: tx2 });
    expect(core.getDocument().nodes.find((n) => n.id === 'n2')?.data.label).toBe('D1');
    // Must STILL be dirty because D1 differs from saved baseline
    expect(core.isDirty()).toBe(true);

    core.commitTransaction(tx1);
    expect(core.isDirty()).toBe(true);

    // Undoing the committed outer transaction returns to saved baseline (clean)
    core.undo();
    expect(core.getDocument().nodes.find((n) => n.id === 'n2')?.data.label).toBe('Task A');
    expect(core.isDirty()).toBe(false);
  });

  it('emits viewportChanged and treeChanged(reason: rollback) on tree-mode rollbackTransaction', () => {
    const creation = createTreeDesignerCore(createTreeDoc('Baseline'), createTreeConfig());
    expect(creation.ok).toBe(true);
    if (!creation.ok) throw new Error('tree core creation failed');
    const core = creation.core;

    const txId = core.beginTransaction('tree-rollback');
    core.updateTreeNodeData('root-1', { label: 'Mutated' });

    const events: DesignerEvent[] = [];
    core.subscribe((e) => events.push(e));

    const result = core.rollbackTransaction(txId);
    expect(result).toEqual({ ok: true, transactionId: txId });
    expect(events.some((e) => e.type === 'viewportChanged')).toBe(true);
    const treeEvent = events.find((e) => e.type === 'treeChanged');
    expect(treeEvent).toBeDefined();
    if (treeEvent && treeEvent.type === 'treeChanged') {
      expect(treeEvent.reason).toBe('rollback');
      expect(treeEvent.tree.root.data.label).toBe('Baseline');
    }
  });
});

describe('P1-MA1.5-019: selection invariants and edge degree constraints', () => {
  it('clears activeBranchId when clicking the owner node or clearing/setting selection', () => {
    const core = createDesignerCore(createGraphDoc(), createGraphConfig());
    core.selectBranch('n2', 'branch-1');
    expect(core.getSnapshot().selection.activeBranchId).toBe('branch-1');

    core.selectNode('n2');
    expect(core.getSnapshot().selection.activeBranchId).toBeNull();
    expect(core.getSnapshot().selection.selectedNodeIds).toEqual(['n2']);

    core.selectBranch('n2', 'branch-1');
    core.setSelection(['n2'], []);
    expect(core.getSnapshot().selection.activeBranchId).toBeNull();

    core.selectBranch('n2', 'branch-1');
    core.selectAllNodes();
    expect(core.getSnapshot().selection.activeBranchId).toBeNull();
  });

  it('prunes deleted incident edges from selection on deleteNode and prunes deleted nodes on undo/host replace', () => {
    const core = createDesignerCore(createGraphDoc(), createGraphConfig());
    const edge = core.addEdge('n1', 'n2');
    expect(edge).not.toBeNull();
    if (!edge) throw new Error('edge expected');

    core.setSelection(['n2'], [edge.id]);
    core.deleteNode('n2');
    expect(core.getSnapshot().selection.selectedNodeIds).toEqual([]);
    expect(core.getSnapshot().selection.selectedEdgeIds).toEqual([]);

    const added = core.addNode('task', { x: 50, y: 50 }, { label: 'Temp' });
    expect(added).not.toBeNull();
    if (!added) throw new Error('node expected');
    core.selectNode(added.id);
    expect(core.getSnapshot().selection.selectedNodeIds).toEqual([added.id]);

    core.undo();
    expect(core.getSnapshot().selection.selectedNodeIds).toEqual([]);
  });

  it('enforces degree/direction constraints AFTER beforeConnect rewrites source/target', () => {
    const config = createGraphConfig({
      hooks: {
        beforeConnect: (input) => ({
          ...input,
          // Redirect edge to originate from 'end' node which has allowOutgoing: false
          source: 'n4',
        }),
      },
    });
    const core = createDesignerCore(createGraphDoc(), config);

    const edge = core.addEdge('n1', 'n2');
    expect(edge).toBeNull();
    expect(core.getDocument().edges).toHaveLength(0);
  });

  it('enforces degree/direction constraints in reconnectEdge while ignoring the reconnected edge itself', () => {
    const core = createDesignerCore(createGraphDoc(), createGraphConfig());
    const e1 = core.addEdge('n1', 'n3');
    const e2 = core.addEdge('n2', 'n4');
    expect(e1).not.toBeNull();
    expect(e2).not.toBeNull();
    if (!e1 || !e2) throw new Error('edges expected');

    // Reconnecting e2 to target n3 (which has maxIncoming: 1, already occupied by e1) must fail
    const blockedTarget = core.reconnectEdge(e2.id, 'n2', 'n3');
    expect(blockedTarget.ok).toBe(false);
    expect(blockedTarget.reason).toBe('constraint');

    // Reconnecting e2 to source n1 (which has maxOutgoing: 1, already occupied by e1) must fail
    const blockedSource = core.reconnectEdge(e2.id, 'n1', 'n4');
    expect(blockedSource.ok).toBe(false);
    expect(blockedSource.reason).toBe('constraint');

    // Reconnecting e2 to source n4 (allowOutgoing: false) must fail
    const blockedDirection = core.reconnectEdge(e2.id, 'n4', 'n2');
    expect(blockedDirection.ok).toBe(false);
    expect(blockedDirection.reason).toBe('constraint');

    // Reconnecting e1 from n1 to n2 (moving off n3, keeping n1 with maxOutgoing: 1) must SUCCEED
    // because e1 itself is ignored when counting outgoing edges on n1
    const allowedSelfKeep = core.reconnectEdge(e1.id, 'n1', 'n2');
    expect(allowedSelfKeep.ok).toBe(true);
    expect(core.getDocument().edges.find((e) => e.id === e1.id)?.target).toBe('n2');
  });
});

import { describe, expect, it, vi } from 'vitest';
import { createDesignerCore } from '../core.js';
import { createShellCommands } from './shell-commands.js';
import type { DesignerConfig, GraphDocument } from '../types.js';

function createConfig(maxInstances: number | 'unlimited'): DesignerConfig {
  return {
    version: '1.0.0',
    kind: 'flow',
    nodeTypes: [
      {
        id: 'task',
        label: 'Task',
        defaults: { label: 'Task', description: '', config: '{}' },
        constraints: { maxInstances },
      },
    ],
    edgeTypes: [],
    palette: { groups: [{ id: 'basic', label: 'Basic', nodeTypes: ['task'] }] },
  };
}

function createDoc(): GraphDocument {
  return {
    id: 'doc-1',
    kind: 'flow',
    name: 'Example',
    version: '1.0.0',
    nodes: [{ id: 'n1', type: 'task', position: { x: 0, y: 0 }, data: {} }],
    edges: [],
  };
}

describe('arm6 P1-MA1.5-007: duplicateNode with maxInstances', () => {
  it("duplicates nodes whose type declares maxInstances: 'unlimited'", () => {
    const core = createDesignerCore(createDoc(), createConfig('unlimited'));
    const duplicate = core.duplicateNode('n1');
    expect(duplicate).not.toBeNull();
    expect(core.getSnapshot().doc.nodes.length).toBe(2);
  });

  it('still enforces a numeric maxInstances cap', () => {
    const core = createDesignerCore(createDoc(), createConfig(1));
    expect(core.duplicateNode('n1')).toBeNull();
    expect(core.getSnapshot().doc.nodes.length).toBe(1);
  });
});

describe('arm6 P1-MA2.2-009: pasteClipboard transaction rollback', () => {
  function makeInput(pasteImpl: () => void) {
    return {
      shellControls: { pasteClipboard: pasteImpl },
      shellState: { clipboard: [{ id: 'n1', type: 'task' }] } as never,
      isTreeMode: false,
      assertReadonly: () => false,
      rejectTreeMutation: () => {},
      getDoc: () => createDoc(),
      getSelectedNodeIds: () => ['n1'],
      setDoc: () => {},
      emit: () => {},
      addNode: () => ({}),
      beginTransaction: vi.fn(() => 'tx-1'),
      commitTransaction: vi.fn(),
      rollbackTransaction: vi.fn(),
    };
  }

  it('commits the transaction when paste succeeds', () => {
    const input = makeInput(() => {});
    createShellCommands(input).pasteClipboard();
    expect(input.beginTransaction).toHaveBeenCalledWith('paste-selection');
    expect(input.commitTransaction).toHaveBeenCalledWith('tx-1');
    expect(input.rollbackTransaction).not.toHaveBeenCalled();
  });

  it('rolls back and rethrows when paste throws — no leaked open transaction', () => {
    const pasteError = new Error('paste failed');
    const input = makeInput(() => {
      throw pasteError;
    });
    expect(() => createShellCommands(input).pasteClipboard()).toThrow(pasteError);
    expect(input.rollbackTransaction).toHaveBeenCalledWith('tx-1');
    expect(input.commitTransaction).not.toHaveBeenCalled();
  });
});

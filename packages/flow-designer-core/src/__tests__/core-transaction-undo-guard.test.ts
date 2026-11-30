import { describe, expect, it } from 'vitest';
import { createDesignerCore } from '../core.js';
import type { DesignerConfig, DesignerEvent, GraphDocument } from '../types.js';

function createTestDesignerConfig(): DesignerConfig {
  return {
    version: '1.0.0',
    kind: 'flow',
    nodeTypes: [
      {
        id: 'start',
        label: 'Start',
        defaults: { label: 'Start', description: '', config: '{}' },
        constraints: { maxInstances: 1 },
      },
      {
        id: 'task',
        label: 'Task',
        defaults: { label: 'Task', description: 'Do work', config: '{}' },
      },
      {
        id: 'end',
        label: 'End',
        defaults: { label: 'End', description: '', config: '{}' },
      },
    ],
    edgeTypes: [
      {
        id: 'default',
        label: 'Flow',
        defaults: { label: 'Flow', condition: '', lineStyle: 'solid' },
      },
    ],
    palette: {
      groups: [{ id: 'basic', label: 'Basic', nodeTypes: ['start', 'task', 'end'] }],
    },
  };
}

function createBasicDocument(): GraphDocument {
  return {
    id: 'doc-1',
    kind: 'flow',
    name: 'Example',
    version: '1.0.0',
    nodes: [
      {
        id: 'task-1',
        type: 'task',
        position: { x: 120, y: 60 },
        data: { label: 'Task', description: 'Do work', config: '{}' },
      },
    ],
    edges: [],
    viewport: { x: 0, y: 0, zoom: 1 },
  };
}

function collectEvents(core: ReturnType<typeof createDesignerCore>): DesignerEvent[] {
  const events: DesignerEvent[] = [];
  core.subscribe((event) => events.push(event));
  return events;
}

describe('designer undo/redo transaction guard (P1-MA2.3-002)', () => {
  it('undo inside an active transaction is rejected observably and keeps history intact', () => {
    const core = createDesignerCore(createBasicDocument(), createTestDesignerConfig());
    core.updateNode('task-1', { label: 'Committed Edit' });
    expect(core.getSnapshot().canUndo).toBe(true);

    const txId = core.beginTransaction('gesture');
    core.updateNode('task-1', { label: 'Gesture Edit' });

    const events = collectEvents(core);
    core.undo();

    expect(events.some((e) => e.type === 'lifecycleHookError' && e.hook === 'undo')).toBe(true);
    expect(core.getSnapshot().canUndo).toBe(true);
    expect(core.getSnapshot().doc.nodes.find((n) => n.id === 'task-1')?.data.label).toBe(
      'Gesture Edit',
    );

    core.commitTransaction(txId);
    expect(core.getSnapshot().canUndo).toBe(true);
  });

  it('redo inside an active transaction is rejected observably and keeps the redo branch intact', () => {
    const core = createDesignerCore(createBasicDocument(), createTestDesignerConfig());
    core.updateNode('task-1', { label: 'Edit 1' });
    core.undo();
    expect(core.getSnapshot().canRedo).toBe(true);

    const txId = core.beginTransaction('gesture');
    core.updateNode('task-1', { label: 'Gesture Edit' });

    const events = collectEvents(core);
    core.redo();

    expect(events.some((e) => e.type === 'lifecycleHookError' && e.hook === 'redo')).toBe(true);
    expect(core.getSnapshot().canRedo).toBe(true);
    core.commitTransaction(txId);
  });

  it('undo works normally after the transaction commits (gesture history preserved as one step)', () => {
    const core = createDesignerCore(createBasicDocument(), createTestDesignerConfig());
    core.updateNode('task-1', { label: 'Before' });

    const txId = core.beginTransaction('gesture');
    core.updateNode('task-1', { label: 'Gesture Edit' });
    core.undo();
    core.commitTransaction(txId);

    core.undo();
    expect(core.getSnapshot().doc.nodes.find((n) => n.id === 'task-1')?.data.label).toBe('Before');
  });
});

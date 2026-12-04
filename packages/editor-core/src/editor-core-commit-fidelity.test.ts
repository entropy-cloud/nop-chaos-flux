import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEditorCore, type EditorDomainAdapter } from './index.js';

interface TestDocument {
  title: string;
  items: string[];
}

function createTestAdapter(): EditorDomainAdapter<TestDocument, Partial<TestDocument>> {
  return {
    kind: 'test',
    load: () => ({ title: 't0', items: ['a'] }),
    serialize: (doc) => JSON.stringify(doc),
    validate: () => ({ ok: true }),
    diff: (prev, next) => {
      const patch: Partial<TestDocument> = {};
      if (prev.title !== next.title) patch.title = next.title;
      if (prev.items.join('|') !== next.items.join('|')) patch.items = [...next.items];
      return Object.keys(patch).length > 0 ? patch : null;
    },
    applyDiff: (doc, diff) => ({
      title: diff.title ?? doc.title,
      items: diff.items ? [...diff.items] : [...doc.items],
    }),
  };
}

const docWith = (items: string[], title = 't0'): TestDocument => ({ title, items });

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

// arm6 P1-MA1.5-012: onCommitted failure must not corrupt the committed
// baseline, and policy 'auto' commits on undo()/redo().
describe('editor-core commit fidelity (arm6 P1-MA1.5-012)', () => {
  it('a throwing onCommitted leaves committed intact and the snapshot consistent', () => {
    const adapter = createTestAdapter();
    const core = createEditorCore(adapter, {
      initialDocument: docWith(['a']),
      onCommitted: () => {
        throw new Error('host save failed');
      },
    });
    core.update(() => docWith(['a', 'b']));
    const committedBefore = core.getState().committed;
    const result = core.commit();
    expect(result.ok).toBe(false);
    expect((result as { error: Error }).error.message).toBe('host save failed');
    // Baseline rolled back to the pre-commit value.
    expect(core.getState().committed).toBe(committedBefore);
    expect(core.getState().committed.items).toEqual(['a']);
    expect(core.getState().dirty).toBe(true);
    // Notify ran again after rollback, so subscribers hold the consistent view.
    expect(core.getState().working.items).toEqual(['a', 'b']);
  });

  it('getState() inside onCommitted observes the fresh committed snapshot', () => {
    let observed: { committedItems: string[]; dirty: boolean } | null = null;
    const core = createEditorCore(createTestAdapter(), {
      initialDocument: docWith(['a']),
      onCommitted: () => {
        const state = core.getState();
        observed = { committedItems: state.committed.items, dirty: state.dirty };
      },
    });
    core.update(() => docWith(['a', 'b']));
    const result = core.commit();
    expect(result.ok).toBe(true);
    expect(observed).toEqual({ committedItems: ['a', 'b'], dirty: false });
  });

  it('policy auto commits on undo()', () => {
    const onCommitted = vi.fn();
    const core = createEditorCore(createTestAdapter(), {
      policy: 'auto',
      initialDocument: docWith(['a']),
      onCommitted,
    });
    core.update(() => docWith(['a', 'b']));
    onCommitted.mockClear();
    expect(core.undo()).toBe(true);
    expect(onCommitted).toHaveBeenCalledTimes(1);
    expect(core.getState().committed.items).toEqual(['a']);
    expect(core.getState().dirty).toBe(false);
  });

  it('policy auto commits on redo()', () => {
    const onCommitted = vi.fn();
    const core = createEditorCore(createTestAdapter(), {
      policy: 'auto',
      initialDocument: docWith(['a']),
      onCommitted,
    });
    core.update(() => docWith(['a', 'b']));
    core.undo();
    onCommitted.mockClear();
    expect(core.redo()).toBe(true);
    expect(onCommitted).toHaveBeenCalledTimes(1);
    expect(core.getState().committed.items).toEqual(['a', 'b']);
    expect(core.getState().dirty).toBe(false);
  });
});

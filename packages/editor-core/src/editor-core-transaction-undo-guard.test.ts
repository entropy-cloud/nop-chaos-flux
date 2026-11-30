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
    getDocumentIds: (doc) => doc.items,
  };
}

const docWith = (items: string[], title = 't0'): TestDocument => ({ title, items });

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('editor-core undo/redo transaction guard (P1-MA2.3-001)', () => {
  it('undo inside an active transaction is rejected with an observable warning and keeps the stack intact', () => {
    const core = createEditorCore(createTestAdapter(), { initialDocument: docWith(['a']) });
    core.update((doc) => docWith([...doc.items, 'b']));
    expect(core.getState().undoDepth).toBe(1);

    core.beginTransaction();
    core.update((doc) => docWith([...doc.items, 'c']));

    expect(core.undo()).toBe(false);
    expect(core.getState().undoDepth).toBe(1);
    expect(core.getState().redoDepth).toBe(0);
    expect(core.getState().working.items).toEqual(['a', 'b', 'c']);
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining('undo inside an active transaction'),
    );
  });

  it('redo inside an active transaction is rejected with an observable warning and keeps the stack intact', () => {
    const core = createEditorCore(createTestAdapter(), { initialDocument: docWith(['a']) });
    core.update((doc) => docWith([...doc.items, 'b']));
    core.undo();
    expect(core.getState().redoDepth).toBe(1);

    core.beginTransaction();
    core.update((doc) => docWith([...doc.items, 'c']));

    expect(core.redo()).toBe(false);
    expect(core.getState().redoDepth).toBe(1);
    expect(core.getState().undoDepth).toBe(0);
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining('redo inside an active transaction'),
    );
  });

  it('undo works normally after the transaction commits (no truncation, no lost steps)', () => {
    const core = createEditorCore(createTestAdapter(), { initialDocument: docWith(['a']) });
    core.update((doc) => docWith([...doc.items, 'b']));

    core.beginTransaction();
    core.update((doc) => docWith([...doc.items, 'c']));
    expect(core.undo()).toBe(false);
    expect(core.endTransaction()).toBe(true);
    expect(core.getState().undoDepth).toBe(2);

    expect(core.undo()).toBe(true);
    expect(core.getState().working.items).toEqual(['a', 'b']);
    expect(core.undo()).toBe(true);
    expect(core.getState().working.items).toEqual(['a']);
  });
});

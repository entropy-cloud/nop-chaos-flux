import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { attachAssertion, createStepTree, insertEntries, StepTreeView } from './step-tree.js';
import type { CommandLogEntry } from '../command-tree.js';

const entry = (overrides: Partial<CommandLogEntry> & { seq: number }): CommandLogEntry => ({
  kind: 'action:start',
  summary: `step ${overrides.seq}`,
  ...overrides,
});

describe('console live step tree (WT5)', () => {
  it('builds a parent chain from incrementally arriving entries', () => {
    let tree = createStepTree();
    tree = insertEntries(tree, [entry({ seq: 1, summary: 'compile' })]);
    tree = insertEntries(tree, [entry({ seq: 2, parentId: 1, summary: 'submit' })]);
    tree = insertEntries(tree, [entry({ seq: 3, parentId: 2, summary: 'action body' })]);
    expect(tree.roots).toHaveLength(1);
    expect(tree.roots[0]!.children[0]!.id).toBe(2);
    expect(tree.roots[0]!.children[0]!.children[0]!.id).toBe(3);
    expect(tree.lastSeq).toBe(3);
  });

  it('keeps incrementally inserted subtrees intact across state replacements', () => {
    let tree = createStepTree();
    tree = insertEntries(tree, [entry({ seq: 1 }), entry({ seq: 2, parentId: 1 })]);
    const before = tree.roots[0]!.children[0]!.id;
    tree = insertEntries(tree, [entry({ seq: 3, parentId: 2 })]);
    expect(before).toBe(2);
    expect(tree.roots[0]!.children).toHaveLength(1);
    expect(tree.roots[0]!.children[0]!.children[0]!.id).toBe(3);
  });

  it('lands orphan entries (parent absent or never arriving) at the root layer', () => {
    let tree = createStepTree();
    tree = insertEntries(tree, [entry({ seq: 7, parentId: 99, summary: 'orphan' })]);
    expect(tree.roots.map((node) => node.id)).toEqual([7]);
    tree = insertEntries(tree, [entry({ seq: 8, summary: 'root sibling' })]);
    expect(tree.roots.map((node) => node.id)).toEqual([7, 8]);
  });

  it('binds arriving assertions to the most recent step and derives status', () => {
    let tree = createStepTree();
    tree = insertEntries(tree, [entry({ seq: 1 }), entry({ seq: 2, parentId: 1 })]);
    tree = attachAssertion(tree, true);
    tree = attachAssertion(tree, false);
    const child = tree.roots[0]!.children[0]!;
    expect(child.assertPassed).toBe(1);
    expect(child.assertFailed).toBe(1);
    expect(child.status).toBe('fail');
    expect(tree.roots[0]!.status).toBeUndefined();
  });

  it('binds a passing-only sequence to pass and no-ops without an anchor', () => {
    let tree = createStepTree();
    expect(attachAssertion(tree, true)).toBe(tree);
    tree = insertEntries(tree, [entry({ seq: 1 })]);
    tree = attachAssertion(tree, true);
    tree = attachAssertion(tree, true);
    expect(tree.roots[0]!.assertPassed).toBe(2);
    expect(tree.roots[0]!.status).toBe('pass');
  });

  it('renders the nested tree with semantic fields, status and assert counts', () => {
    let tree = createStepTree();
    tree = insertEntries(tree, [
      { seq: 1, kind: 'compile:start', summary: 'compile', nodeId: 'n-root', rendererType: 'page', path: 'page/root', durationMs: 12 },
      { seq: 2, parentId: 1, kind: 'action:start', summary: 'submit', nodeId: 'n-form', actionType: 'submit' },
    ]);
    tree = attachAssertion(tree, false);
    const html = renderToString(<StepTreeView tree={tree} />);
    expect(html).toContain('data-testid="step-tree"');
    expect(html).toContain('data-step-id="2"');
    expect(html).toContain('n-form');
    expect(html).toContain('submit');
    expect(html).toContain('data-testid="step-status"');
    expect(html).toContain('fail');
    expect(html).toContain('data-testid="step-duration"');
    expect(html).toContain('12');
    expect(html).toContain('data-testid="step-asserts"');
  });
});

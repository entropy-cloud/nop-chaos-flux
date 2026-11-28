import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TREE_EMPTY_SLOT_NODE_TYPE } from '@nop-chaos/flow-designer-core';
import { DesignerXyflowNode } from './designer-xyflow-canvas/index.js';

const onPlusButtonClick = vi.fn();

afterEach(() => {
  cleanup();
  onPlusButtonClick.mockClear();
});

vi.mock('@xyflow/react', () => ({
  Handle: () => null,
  Position: { Top: 'top', Bottom: 'bottom', Left: 'left', Right: 'right' },
  NodeToolbar: ({ children, isVisible }: { children?: React.ReactNode; isVisible?: boolean }) =>
    isVisible ? children : null,
}));

vi.mock('@nop-chaos/flux-react', () => ({
  // M1a Phase 2 install-channel stubs: definition modules imported through
  // the mock chain construct bindings; these tests never render via install.
  bindComponent: (definition: unknown, component: unknown) => ({ definition, component }),
  toRendererBindings: (entries: { definition?: unknown }[]) =>
    entries.map((entry) => ('definition' in entry ? entry : { definition: entry, component: (entry as { component: unknown }).component })),
    asReactNode: (value: unknown) => value as object,
  // mmr-m4 Phase 2: production renders <ClassAliasesContext value> directly
  // (React 19 context-as-element), so the stub must be a real context object.
  ClassAliasesContext: React.createContext<Record<string, string> | undefined>(undefined),
  RenderNodes: () => null,
}));

vi.mock('@nop-chaos/flux-i18n', () => ({
  t: (key: string) => key,
}));

vi.mock('./designer-context', () => ({
  DesignerContext: React.createContext(null),
  useDesignerContext: () => ({
    config: { classAliases: undefined },
    dispatch: vi.fn(),
    core: {
      getConfig: () => ({ treeConfig: { layout: { direction: 'TB' } } }),
    },
    onPlusButtonClick,
  }),
  useDesignerSnapshotSelector: (selector: () => unknown) => selector(),
  useNodeTypeConfig: () => undefined,
}));

function renderEmptySlot() {
  return render(
    <DesignerXyflowNode
      id="slot-1"
      selected={false}
      data={{
        typeId: TREE_EMPTY_SLOT_NODE_TYPE,
        label: 'Empty slot',
        typeLabel: 'Empty slot',
        __fdTreeMode: true,
        ownerId: 'node-1',
        branchId: 'branch-1',
      }}
      xPos={0}
      yPos={0}
      dragging={false}
      zIndex={1}
      isConnectable={false}
      type={TREE_EMPTY_SLOT_NODE_TYPE}
    />,
  );
}

function stubSlotRect(element: HTMLElement, overrides: Partial<DOMRect> = {}) {
  element.getBoundingClientRect = () =>
    ({
      left: 100,
      top: 50,
      right: 300,
      bottom: 130,
      width: 200,
      height: 80,
      x: 100,
      y: 50,
      ...overrides,
      toJSON: () => ({}),
    }) as DOMRect;
}

describe('DesignerXyflowNode - empty slot keyboard activation (13-01)', () => {
  it('opens the slot add menu on Enter with finite element-center coordinates', () => {
    renderEmptySlot();
    const slot = screen.getByTestId('designer-tree-empty-slot');
    stubSlotRect(slot);

    fireEvent.keyDown(slot, { key: 'Enter' });

    expect(onPlusButtonClick).toHaveBeenCalledTimes(1);
    const [sourceId, clientX, clientY, sourceKind] = onPlusButtonClick.mock.calls[0] as [
      string,
      number,
      number,
      string,
    ];
    expect(sourceId).toBe('slot:node-1:branch-1');
    expect(Number.isFinite(clientX)).toBe(true);
    expect(Number.isFinite(clientY)).toBe(true);
    expect(clientX).toBe(200);
    expect(clientY).toBe(90);
    expect(sourceKind).toBe('slot');
  });

  it('opens the slot add menu on Space with the element-center coordinates', () => {
    renderEmptySlot();
    const slot = screen.getByTestId('designer-tree-empty-slot');
    stubSlotRect(slot);

    fireEvent.keyDown(slot, { key: ' ' });

    expect(onPlusButtonClick).toHaveBeenCalledTimes(1);
    const [, clientX, clientY] = onPlusButtonClick.mock.calls[0] as [string, number, number];
    expect(clientX).toBe(200);
    expect(clientY).toBe(90);
  });

  it('falls back to origin coordinates for an unlaid-out zero-size slot rect', () => {
    renderEmptySlot();
    const slot = screen.getByTestId('designer-tree-empty-slot');
    stubSlotRect(slot, { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 });

    fireEvent.keyDown(slot, { key: ' ' });

    expect(onPlusButtonClick).toHaveBeenCalledTimes(1);
    const [sourceId, clientX, clientY, sourceKind] = onPlusButtonClick.mock.calls[0] as [
      string,
      number,
      number,
      string,
    ];
    expect(sourceId).toBe('slot:node-1:branch-1');
    expect(clientX).toBe(0);
    expect(clientY).toBe(0);
    expect(sourceKind).toBe('slot');
  });

  it('keeps the pointer path using the mouse event coordinates (behavior unchanged)', () => {
    renderEmptySlot();
    const slot = screen.getByTestId('designer-tree-empty-slot');

    fireEvent.click(slot, { clientX: 55, clientY: 66 });

    expect(onPlusButtonClick).toHaveBeenCalledTimes(1);
    const [sourceId, clientX, clientY, sourceKind] = onPlusButtonClick.mock.calls[0] as [
      string,
      number,
      number,
      string,
    ];
    expect(sourceId).toBe('slot:node-1:branch-1');
    expect(clientX).toBe(55);
    expect(clientY).toBe(66);
    expect(sourceKind).toBe('slot');
  });
});

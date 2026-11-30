import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { DesignerToolbarContent } from './designer-toolbar.js';

// P0-MA3.1-001 companion unit test: the toolbar's schema-driven disabled
// templates (`${!canUndo}` etc.) evaluate against the designer host scope.
// When the host projection store replaces its data AFTER the toolbar's own
// snapshot-driven render (the useHostScope layout effect), the toolbar must
// re-evaluate — this file pins the subscription behavior with a controllable
// fake store, complementing the real-chain integration test in
// designer-page.toolbar-reactivity.test.tsx.

type MockContext = {
  config: any;
  dispatch: ReturnType<typeof vi.fn>;
  designerScope?: any;
  core: { subscribe: () => () => void; getSnapshot: () => any };
};

function readExpressionValue(data: Record<string, unknown>, expression: string): unknown {
  return expression.split('.').reduce<unknown>((value, segment) => {
    if (value == null || typeof value !== 'object') {
      return undefined;
    }
    return (value as Record<string, unknown>)[segment.trim()];
  }, data);
}

const mockState: {
  context: MockContext;
  snapshot: any;
  notify: ReturnType<typeof vi.fn>;
  dispatch: ReturnType<typeof vi.fn>;
  scopeData: Record<string, unknown>;
  scopeListeners: Set<() => void>;
  scopeVersion: number;
} = {
  context: undefined as unknown as MockContext,
  snapshot: undefined,
  notify: vi.fn(),
  dispatch: vi.fn(),
  scopeData: { canUndo: false },
  scopeListeners: new Set(),
  scopeVersion: 0,
};

vi.mock('./designer-context', async () => {
  const actual = await vi.importActual<typeof import('./designer-context')>('./designer-context');
  return {
    ...actual,
    useDesignerContext: () => mockState.context,
    useDesignerSnapshotSelector: (selector: (s: any) => any) => selector(mockState.snapshot),
  };
});

vi.mock('./designer-icon', () => ({
  DesignerIcon: (props: { icon: string }) => <span data-testid={`icon-${props.icon}`} />,
}));

vi.mock('@nop-chaos/flux-react', () => ({
  useCurrentActionScope: () => ({ resolve: vi.fn() }),
  useRendererRuntime: () => ({
    env: { notify: mockState.notify },
    dispatch: mockState.dispatch,
    evaluate: (target: string, scope: { materializeVisible?: () => Record<string, unknown> }) => {
      const data = scope?.materializeVisible?.() ?? {};
      const single = target.match(/^\$\{!\s*([^}]+)\}$/);
      if (single) {
        return !readExpressionValue(data, single[1].trim());
      }
      const plain = target.match(/^\$\{([^}]+)\}$/);
      if (plain) {
        return readExpressionValue(data, plain[1].trim());
      }
      return target.replace(/\$\{([^}]+)\}/g, (_, expression: string) =>
        String(readExpressionValue(data, expression.trim()) ?? ''),
      );
    },
  }),
  useRenderScope: () => ({}),
}));

function createSnapshot(overrides: Partial<any> = {}) {
  return {
    canUndo: false,
    canRedo: false,
    isDirty: false,
    gridEnabled: true,
    selection: { selectedNodeIds: [], selectedEdgeIds: [], activeNodeId: null, activeEdgeId: null, activeBranchId: null },
    doc: { name: 'T', nodes: [], edges: [] },
    activeNode: null,
    activeEdge: null,
    activeBranch: null,
    ...overrides,
  };
}

describe('designer toolbar host-scope store subscription (P0-MA3.1-001)', () => {
  beforeEach(() => {
    cleanup();
    mockState.dispatch.mockReset().mockResolvedValue({ ok: true });
    mockState.snapshot = createSnapshot();
    mockState.scopeData = { canUndo: false };
    mockState.scopeListeners = new Set();
    mockState.scopeVersion = 0;
    mockState.context = {
      config: { toolbar: { items: [] }, palette: { groups: [] }, nodeTypes: [] },
      core: {
        subscribe: () => () => undefined,
        getSnapshot: () => mockState.snapshot,
        getConfig: () => mockState.context.config,
      },
      dispatch: vi.fn(),
      designerScope: {
        materializeVisible: () => mockState.scopeData,
        readVisible: () => mockState.scopeData,
        store: {
          subscribe: (listener: () => void) => {
            mockState.scopeListeners.add(listener);
            return () => mockState.scopeListeners.delete(listener);
          },
          getSnapshot: () => mockState.scopeVersion,
        },
      },
      toolbar: { items: [] },
    };
  });

  it('re-evaluates disabled templates when the host scope store replaces projection', () => {
    mockState.context.config = {
      ...mockState.context.config,
      toolbar: {
        items: [
          { type: 'button', label: 'Undo', action: 'designer:undo', disabled: '${!canUndo}' },
        ],
      },
    };

    render(<DesignerToolbarContent />);
    expect((screen.getByRole('button', { name: 'Undo' }) as HTMLButtonElement).disabled).toBe(true);

    // Host scope replace happens AFTER the toolbar's own snapshot-driven
    // render (useLayoutEffect in useHostScope). The store notification must
    // drive a toolbar re-render so the template resolves fresh data.
    mockState.scopeData = { canUndo: true };
    mockState.snapshot = createSnapshot({ canUndo: true });
    mockState.scopeVersion += 1;
    React.act(() => {
      mockState.scopeListeners.forEach((listener) => listener());
    });

    expect((screen.getByRole('button', { name: 'Undo' }) as HTMLButtonElement).disabled).toBe(false);
  });
});

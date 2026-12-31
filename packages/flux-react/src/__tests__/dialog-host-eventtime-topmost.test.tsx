import React from 'react';
import { describe, expect, it, beforeEach, vi, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => {
  return {
    useCurrentPage: vi.fn(),
    useCurrentSurfaceRuntime: vi.fn(),
    renderSurfaceNode: vi.fn((node: unknown) => (node == null ? null : <span>{String(node)}</span>)),
    useSurfaceScopeSnapshot: vi.fn(),
    resolveContainerElement: vi.fn(() => undefined),
  };
});

vi.mock('../hooks', () => ({
  useCurrentPage: mocks.useCurrentPage,
  useCurrentSurfaceRuntime: mocks.useCurrentSurfaceRuntime,
}));

vi.mock('../dialog-host-surface', () => ({
  renderSurfaceNode: mocks.renderSurfaceNode,
  useSurfaceScopeSnapshot: mocks.useSurfaceScopeSnapshot,
  SurfaceScopeProviders: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../container-hooks', () => ({
  resolveContainerElement: mocks.resolveContainerElement,
}));

vi.mock('@nop-chaos/ui', () => ({
  cn: (...values: Array<string | undefined>) => values.filter(Boolean).join(' '),
  useIsMobile: () => false,
  Dialog: ({ children, onOpenChange }: any) => (
    <div data-testid="dialog-root">
      <button type="button" data-testid="dialog-outside-press" onClick={() => onOpenChange(false, { reason: 'outside-press' })}>
        outside
      </button>
      <button type="button" data-testid="dialog-close-press" onClick={() => onOpenChange(false, { reason: 'close-press' })}>
        close
      </button>
      {children}
    </div>
  ),
  DialogContent: ({ children, ...props }: any) => <div {...props}>{children}</div>,
  DialogBody: ({ children }: any) => <div>{children}</div>,
  DialogHeader: ({ children }: any) => <div>{children}</div>,
  DialogTitle: ({ children }: any) => <div>{children}</div>,
  DialogFooter: ({ children }: any) => <div>{children}</div>,
  Drawer: ({ children, onOpenChange }: any) => (
    <div data-testid="drawer-root">
      <button type="button" data-testid="drawer-outside-press" onClick={() => onOpenChange(false, { reason: 'outside-press' })}>
        outside
      </button>
      <button type="button" data-testid="drawer-focus-out" onClick={() => onOpenChange(false, { reason: 'focus-out' })}>
        focus-out
      </button>
      <button type="button" data-testid="drawer-close-press" onClick={() => onOpenChange(false, { reason: 'close-press' })}>
        close
      </button>
      {children}
    </div>
  ),
  DrawerContent: ({ children, ...props }: any) => <div {...props}>{children}</div>,
  DrawerBody: ({ children }: any) => <div>{children}</div>,
  DrawerHeader: ({ children }: any) => <div>{children}</div>,
  DrawerTitle: ({ children }: any) => <div>{children}</div>,
  DrawerFooter: ({ children }: any) => <div>{children}</div>,
}));

import { DialogHost } from '../dialog-host.js';

function makeScope() {
  return { id: 'scope-1', path: '$', value: {} } as any;
}

function makeSurface(entry: { id: string; kind: 'dialog' | 'drawer'; body?: string }) {
  return {
    id: entry.id,
    kind: entry.kind,
    scope: makeScope(),
    surface: { body: entry.body ?? `${entry.id}-body` },
  } as any;
}

/**
 * e2e23-p5 regression (ai-ticket-console case 8): a trusted pointerdown lands
 * inside a just-opened dialog ≤1 frame after `surfaceRuntime.open` pushed it.
 * The drawer's outside-press detector fires while React has not yet re-rendered
 * the stack, so a render-prop `isTopmost` still reads true and the drawer
 * vanishes. Close gating must consult the live store synchronously.
 */
describe('DialogHost event-time topmost arbitration (drawer under fresh dialog)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useCurrentPage.mockReturnValue({ modalContainer: 'page-modal' });
  });

  afterEach(() => cleanup());

  it('does NOT close the drawer on outside-press fired before the stack re-render lands', () => {
    let stack: any[] = [makeSurface({ id: 'drawer-1', kind: 'drawer' })];
    const listeners = new Set<() => void>();
    const notify = () => {
      for (const listener of listeners) listener();
    };
    const surfaceRuntime = {
      close: vi.fn(),
      store: {
        subscribe: (listener: () => void) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        getState: () => ({ entries: stack }),
      },
    } as any;
    mocks.useCurrentSurfaceRuntime.mockReturnValue(surfaceRuntime);

    render(<DialogHost />);
    // drawer rendered topmost
    expect(screen.getAllByTestId('drawer-outside-press')).toHaveLength(1);

    // dialog-2 opens on top: store mutates, React subscription NOT yet notified
    // (the ≤1-frame window a trusted click can land in)
    stack = [...stack, makeSurface({ id: 'dialog-2', kind: 'dialog' })];

    fireEvent.click(screen.getByTestId('drawer-outside-press'));
    expect(surfaceRuntime.close).not.toHaveBeenCalledWith('drawer-1');
    // the fresh dialog's focus trap also pulls focus out of the drawer —
    // base-ui reports this as reason='focus-out'; the drawer must stay
    fireEvent.click(screen.getByTestId('drawer-focus-out'));
    expect(surfaceRuntime.close).not.toHaveBeenCalledWith('drawer-1');

    // once the stack re-render lands, the fresh topmost dialog closes through
    // its own close path…
    act(() => notify());
    fireEvent.click(screen.getByTestId('dialog-close-press'));
    expect(surfaceRuntime.close).toHaveBeenCalledWith('dialog-2');
    // …and the drawer, unambiguously topmost again, closes on outside-press
    stack = [stack[0]];
    act(() => notify());
    fireEvent.click(screen.getByTestId('drawer-outside-press'));
    expect(surfaceRuntime.close).toHaveBeenCalledWith('drawer-1');
  });

  it('closes the drawer on outside-press once it is genuinely topmost again', () => {
    const entries: any[] = [makeSurface({ id: 'drawer-1', kind: 'drawer' })];
    const surfaceRuntime = {
      close: vi.fn(),
      store: {
        subscribe: () => () => undefined,
        getState: () => ({ entries }),
      },
    } as any;
    mocks.useCurrentSurfaceRuntime.mockReturnValue(surfaceRuntime);

    render(<DialogHost />);
    fireEvent.click(screen.getByTestId('drawer-outside-press'));
    expect(surfaceRuntime.close).toHaveBeenCalledWith('drawer-1');
  });
});

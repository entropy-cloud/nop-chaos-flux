import React from 'react';
import { describe, expect, it, beforeEach, vi, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

// Regression pin for arm11 R3 / MA3.3-001 family: an opened dialog surface must
// fully unmount its [role=dialog] node when the surface is closed, and repeated
// open/close cycles must not accumulate dialog nodes (the adjudicated leak
// curve 2→4→6). Unlike dialog-host-close-behavior.test.tsx, this file keeps the
// REAL @nop-chaos/ui Dialog (Base UI) so the assertions run against the actual
// portal/popup DOM that a11y trees and `[role=dialog]` queries see.

const mocks = vi.hoisted(() => ({
  useCurrentPage: vi.fn(),
  useCurrentSurfaceRuntime: vi.fn(),
  renderSurfaceNode: vi.fn((node: unknown) => (node == null ? null : <span>{String(node)}</span>)),
  useSurfaceScopeSnapshot: vi.fn(),
  resolveContainerElement: vi.fn(() => undefined),
}));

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

import { DialogHost } from '../dialog-host.js';
import type { SurfaceEntry } from '@nop-chaos/flux-core';

function makeScope(id: string) {
  return { id, path: '$', value: {} } as any;
}

/**
 * Minimal stand-in for the flux-runtime SurfaceRuntime store: same entries +
 * subscribe/close contract as packages/flux-runtime/src/surface-runtime.ts.
 * `leakyClose` simulates the adjudicated defect (close keeps the entry mounted)
 * and is used only by the teeth-proof test below.
 */
function makeSurfaceRuntime(options: { leakyClose?: boolean } = {}) {
  const listeners = new Set<() => void>();
  let entries: SurfaceEntry[] = [];
  let closeCalls = 0;
  const runtime = {
    close: vi.fn((surfaceId: string) => {
      closeCalls += 1;
      if (options.leakyClose) {
        return;
      }
      entries = entries.filter((entry) => entry.id !== surfaceId);
      listeners.forEach((notify) => notify());
    }),
    store: {
      subscribe: (notify: () => void) => {
        listeners.add(notify);
        return () => listeners.delete(notify);
      },
      getState: () => ({ entries }),
      // test helper: push an entry like surfaceRuntime.open does
      __open(entry: SurfaceEntry) {
        entries = [...entries, entry];
        listeners.forEach((notify) => notify());
      },
    },
    __closeCalls: () => closeCalls,
  } as any;
  return runtime;
}

function makeDialogSurface(id: string): SurfaceEntry {
  return {
    id,
    kind: 'dialog',
    surface: { title: `审批详情 ${id}`, body: [{ type: 'text', text: 'body' }] },
    scope: makeScope(`${id}-scope`),
    actionScope: makeScope(`${id}-actions`),
    componentRegistry: new Map(),
    title: `审批详情 ${id}`,
    body: [{ type: 'text', text: 'body' }],
    meta: { testid: id },
  } as unknown as SurfaceEntry;
}

function countDialogs() {
  return document.querySelectorAll('[role="dialog"]').length;
}

describe('DialogHost unmount leak regression pin (arm11 R3 / MA3.3-001)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useCurrentPage.mockReturnValue({});
  });

  afterEach(() => {
    cleanup();
  });

  it('unmounts the dialog node on close and stays constant across 3 open/close cycles', async () => {
    const runtime = makeSurfaceRuntime();
    mocks.useCurrentSurfaceRuntime.mockReturnValue(runtime);
    render(<DialogHost />);

    for (let cycle = 1; cycle <= 3; cycle++) {
      const id = `doc-hitl-review-${cycle}`;
      act(() => {
        runtime.store.__open(makeDialogSurface(id));
      });

      // one dialog node while the surface is open
      expect(countDialogs()).toBe(1);
      expect(screen.getAllByTestId(id)).toHaveLength(1);

      // user close path: the built-in close button inside the real Base UI popup
      fireEvent.click(document.querySelectorAll('[data-slot="dialog-close"]')[0]);

      // the node must be REMOVED, not hidden: zero [role=dialog] left in DOM
      expect(runtime.close).toHaveBeenCalledWith(id);
      expect(countDialogs()).toBe(0);
      expect(screen.queryByTestId(id)).toBeNull();
    }

    // leak curve stays flat: no accumulation across cycles
    expect(countDialogs()).toBe(0);
  });

  it('keeps non-topmost stacked dialogs mounted while the topmost closes, then drains to 0', () => {
    const runtime = makeSurfaceRuntime();
    mocks.useCurrentSurfaceRuntime.mockReturnValue(runtime);
    render(<DialogHost />);

    runtime.store.__open(makeDialogSurface('stack-bottom'));
    act(() => {
      runtime.store.__open(makeDialogSurface('stack-top'));
    });
    expect(countDialogs()).toBe(2);

    // closing the topmost (its close button) leaves the bottom mounted
    const closeButtons = document.querySelectorAll('[data-slot="dialog-close"]');
    const topClose = closeButtons[closeButtons.length - 1];
    fireEvent.click(topClose);
    expect(runtime.close).toHaveBeenCalledWith('stack-top');
    expect(countDialogs()).toBe(1);
    expect(screen.getByTestId('stack-bottom')).toBeTruthy();

    // closing the remaining dialog drains fully — zero residue
    fireEvent.click(document.querySelectorAll('[data-slot="dialog-close"]')[0]);
    expect(countDialogs()).toBe(0);
  });

  // Teeth-proof: with the adjudicated leak injected (close keeps the entry
  // mounted), the pin must go red. Red leg recorded in
  // docs/audits/2026-12-10-arm11-R3-dialog-remount-leak-fix.md.
  it('(teeth) fails when close no longer unmounts the dialog node', () => {
    const runtime = makeSurfaceRuntime({ leakyClose: true });
    mocks.useCurrentSurfaceRuntime.mockReturnValue(runtime);
    render(<DialogHost />);

    act(() => {
      runtime.store.__open(makeDialogSurface('leak-1'));
    });
    expect(countDialogs()).toBe(1);
    fireEvent.click(document.querySelectorAll('[data-slot="dialog-close"]')[0]);

    // leaky close: surfaceRuntime.close was called but the node is still there
    expect(runtime.close).toHaveBeenCalledWith('leak-1');
    expect(countDialogs()).toBe(1);
  });
});

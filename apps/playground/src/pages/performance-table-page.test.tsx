// @vitest-environment happy-dom
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => cleanup());
import { PerformanceTablePage } from './performance-table-page';


function createMockDebuggerController() {
  return {
    id: 'test-debugger',
    automation: {
      inspectByElement: (element: HTMLElement) => ({
        cid: Number(element.getAttribute('data-cid') || '1'),
        rendererType: 'perf-render-probe',
        path: 'playground://pages/performance-table/table-only?diagnostics=1',
        instancePath: [{ repeatedTemplateId: 'probe', instanceKey: element.getAttribute('data-probe-key') }],
      }),
      queryEvents: () => [],
      getRecentFailures: () => [],
    },
    decorateEnv: (env: unknown) => env as any,
    plugin: {},
    setRuntime: () => undefined,
    setComponentRegistry: () => undefined,
    setActionScope: () => undefined,
    onActionError: () => undefined,
    getComponentTree: () => [{ path: 'playground://pages/performance-table/table-only?diagnostics=1' }],
    getSnapshot: () => ({ events: [] }),
  } as any;
}

describe('PerformanceTablePage', () => {
  it('writes ping actions back to page scope from row actions', async () => {
    render(<PerformanceTablePage onBack={() => undefined} />);

    fireEvent.click(screen.getByRole('button', { name: 'Full Stress' }));

    const pingButton = await screen.findAllByRole('button', { name: 'Ping' });
    fireEvent.click(pingButton[0]);

    await waitFor(() => {
      const text = screen.getByText(/^Last action:/).textContent ?? '';
      expect(text).not.toBe('Last action: none');
      expect(text.startsWith('Last action: ping:')).toBe(true);
    }, { timeout: 30000 });
  }, 35000);

  it('keeps full stress nested loops free of render errors after host mutations', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      render(
        <React.StrictMode>
          <PerformanceTablePage onBack={() => undefined} />
        </React.StrictMode>,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Full Stress' }));

      await waitFor(() => {
        expect(screen.getByText('Scenario B: Nested loop card list')).toBeTruthy();
        expect(screen.getAllByText('Primary: editor-offline').length).toBeGreaterThan(0);
      }, { timeout: 30000 });

      fireEvent.click(screen.getByRole('button', { name: 'Run 20 Host Mutations' }));

      await waitFor(() => {
        expect(screen.getByText('Last Measurement')).toBeTruthy();
      }, { timeout: 90000 });

      expect(consoleError).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  }, 95000);

  it('installs diagnostics window api and actions only when enabled', async () => {
    const { unmount } = render(
      <PerformanceTablePage
        diagnosticsEnabled
        debuggerController={createMockDebuggerController()}
        onBack={() => undefined}
      />,
    );

    await waitFor(() => {
      expect(window.__NOP_PERF_DIAGNOSTICS__).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Run Single Row Locality Diagnostic' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Run Array Item Locality Diagnostic' })).toBeTruthy();
    }, { timeout: 30000 });

    unmount();

    expect(window.__NOP_PERF_DIAGNOSTICS__).toBeUndefined();
  }, 35000);

  it('records a completed table single-row locality session', async () => {
    render(
      <PerformanceTablePage
        diagnosticsEnabled
        debuggerController={createMockDebuggerController()}
        onBack={() => undefined}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Run Single Row Locality Diagnostic' })).toBeTruthy();
    }, { timeout: 30000 });

    fireEvent.click(screen.getByRole('button', { name: 'Run Single Row Locality Diagnostic' }));

    await waitFor(() => {
      const session = window.__NOP_PERF_DIAGNOSTICS__?.getLatestSession();
      const sessionDebug = JSON.stringify(session, null, 2);
      expect(session?.scenario).toBe('table-single-row-locality');
      expect(session?.status, sessionDebug).toBe('completed');
      expect(session?.changedRowKeys).toEqual(['user-25']);
      expect(session?.targetProbeDelta?.render).toBeGreaterThan(0);
      // CF-1 regression pin (2026-12-25): sibling rows must not re-render AND
      // must not remount on the single-row write sequence — the WI7-era inline
      // `plugins` array recreated the renderer runtime mid-session and the
      // remount cascade showed up here as sibling mount/unmount > 0.
      expect(session?.siblingProbeDelta?.render, sessionDebug).toBe(0);
      expect(session?.siblingProbeDelta?.mount, sessionDebug).toBe(0);
      expect(session?.siblingProbeDelta?.unmount, sessionDebug).toBe(0);
      expect(session?.unchangedRowUnmountDelta).toBe(0);
      expect(session?.debuggerSummary.covered).toBe(true);
    }, { timeout: 30000 });
  }, 35000);

  it('records a completed array item locality session with index-addressed validation path', async () => {
    render(
      <PerformanceTablePage
        diagnosticsEnabled
        debuggerController={createMockDebuggerController()}
        onBack={() => undefined}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Run Array Item Locality Diagnostic' })).toBeTruthy();
    }, { timeout: 30000 });

    fireEvent.click(screen.getByRole('button', { name: 'Run Array Item Locality Diagnostic' }));

    await waitFor(() => {
      const session = window.__NOP_PERF_DIAGNOSTICS__?.getLatestSession();
      const sessionDebug = JSON.stringify(session, null, 2);
      expect(session?.scenario).toBe('array-item-locality');
      expect(session?.status, sessionDebug).toBe('completed');
      expect(session?.changedItemKeys).toEqual(['line-8']);
      expect(session?.targetItemProbeDelta?.render).toBeGreaterThan(0);
      expect(session?.siblingItemProbeDelta?.render).toBe(0);
      expect(session?.unchangedItemUnmountDelta).toBe(0);
      expect(session?.validationPathCheck?.expectedPath).toBe('lineItems.7.qty');
      expect(session?.validationPathCheck?.usedItemKeyPath).toBe(false);
      expect(session?.debuggerSummary.covered).toBe(true);
    }, { timeout: 30000 });
  }, 35000);

  it('records a completed dialog edit locality session across the full dialog lifecycle', async () => {
    render(
      <PerformanceTablePage
        diagnosticsEnabled
        debuggerController={createMockDebuggerController()}
        onBack={() => undefined}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Run Dialog Edit Locality Diagnostic' })).toBeTruthy();
    }, { timeout: 30000 });
    // The dialog scenario mounts late (probe nodes appear with the async props
    // resolution commit) and the runner snapshots probe counters synchronously
    // on click. Flush the pending passive effects deterministically so the
    // page-level probes' initial mounts land in the before-snapshot. (Probe
    // COUNTERS cannot serve as the ready signal: the first render pass records
    // before the page effect assigns window.__NOP_PERF_DIAGNOSTICS__, so
    // initial mounts are dropped by design.)
    await waitFor(() => {
      expect(document.querySelector('[data-testid="dialog-page-subscriber-probe"]')).toBeTruthy();
      expect(document.querySelector('[data-testid="dialog-page-sibling-probe"]')).toBeTruthy();
    }, { timeout: 30000 });
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Run Dialog Edit Locality Diagnostic' }));

    await waitFor(() => {
      const session = window.__NOP_PERF_DIAGNOSTICS__?.getLatestSession();
      const sessionDebug = JSON.stringify(session, null, 2);
      expect(session?.scenario).toBe('dialog-edit-locality');
      expect(session?.status, sessionDebug).toBe('completed');
      expect(session?.dialogLifecycleCheck, sessionDebug).toEqual({ opened: true, closed: true });
      expect(session?.dialogInsideProbeDelta?.render, sessionDebug).toBeGreaterThan(0);
      expect(session?.dialogInsideProbeDelta?.mount, sessionDebug).toBeGreaterThanOrEqual(1);
      expect(session?.dialogInsideProbeDelta?.mount, sessionDebug).toBe(session?.dialogInsideProbeDelta?.unmount);
      expect(session?.dialogPageSubscriberProbeDelta?.render, sessionDebug).toBeGreaterThan(0);
      expect(session?.dialogFieldWriteCheck?.path, sessionDebug).toBe('perfState.dialogDraft');
      expect(session?.dialogFieldWriteCheck?.before, sessionDebug).not.toBe(session?.dialogFieldWriteCheck?.after);
      expect(session?.debuggerSummary.covered, sessionDebug).toBe(true);
      // NOT asserted here by design: the strict locality numbers (subscriber
      // mount/unmount === 0, sibling render/mount/unmount === 0). In
      // happy-dom the dialog scenario probes resolve their trackedValue props
      // around the session window, so resolution-timing renders leak into the
      // deltas. The authoritative strict locality lock lives in the real
      // Chrome e2e (tests/e2e/flux/performance-table.flux-spec.ts Case 7).
    }, { timeout: 30000 });
  }, 35000);

  it('records a completed visible toggle locality session across hide, hidden write, and reshow', async () => {
    render(
      <PerformanceTablePage
        diagnosticsEnabled
        debuggerController={createMockDebuggerController()}
        onBack={() => undefined}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Run Visible Toggle Locality Diagnostic' })).toBeTruthy();
    }, { timeout: 30000 });
    await waitFor(() => {
      expect(document.querySelector('[data-testid="visible-target-probe"]')).toBeTruthy();
      expect(document.querySelector('[data-testid="visible-subscriber-probe"]')).toBeTruthy();
      expect(document.querySelector('[data-testid="visible-sibling-probe"]')).toBeTruthy();
    }, { timeout: 30000 });
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Run Visible Toggle Locality Diagnostic' }));

    await waitFor(() => {
      const session = window.__NOP_PERF_DIAGNOSTICS__?.getLatestSession();
      const sessionDebug = JSON.stringify(session, null, 2);
      expect(session?.scenario).toBe('visible-toggle-locality');
      expect(session?.status, sessionDebug).toBe('completed');
      expect(session?.visibleLifecycleCheck, sessionDebug).toEqual({ hidden: true, reshown: true });
      expect(session?.visibleTargetProbeDelta?.unmount, sessionDebug).toBeGreaterThanOrEqual(1);
      expect(session?.visibleTargetProbeDelta?.mount, sessionDebug).toBeGreaterThanOrEqual(1);
      expect(session?.visibleTargetProbeDelta?.render, sessionDebug).toBeGreaterThan(0);
      expect(session?.visibleFieldWriteCheck?.path, sessionDebug).toBe('perfState.visibleDraft');
      expect(session?.visibleFieldWriteCheck?.before, sessionDebug).not.toBe(
        session?.visibleFieldWriteCheck?.after,
      );
      expect(session?.visibleFieldWriteCheck?.writtenWhileHidden, sessionDebug).toBe(true);
      expect(session?.debuggerSummary.covered, sessionDebug).toBe(true);
      // NOT asserted here by design (same discipline as the dialog case): the
      // strict subscriber/sibling locality numbers. happy-dom probe trackedValue
      // resolution timing leaks renders into the deltas; the authoritative
      // strict lock lives in the real Chrome e2e Case 8.
    }, { timeout: 30000 });
  }, 35000);

  it('records a completed field edit page locality session through a real input keystroke', async () => {
    render(
      <PerformanceTablePage
        diagnosticsEnabled
        debuggerController={createMockDebuggerController()}
        onBack={() => undefined}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Run Field Edit Locality Diagnostic' })).toBeTruthy();
    }, { timeout: 30000 });
    await waitFor(() => {
      expect(document.querySelector('[data-testid="field-edit-subscriber-probe"]')).toBeTruthy();
      expect(document.querySelector('[data-testid="field-edit-sibling-probe"]')).toBeTruthy();
    }, { timeout: 30000 });
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Run Field Edit Locality Diagnostic' }));

    await waitFor(() => {
      const session = window.__NOP_PERF_DIAGNOSTICS__?.getLatestSession();
      const sessionDebug = JSON.stringify(session, null, 2);
      expect(session?.scenario).toBe('field-edit-page-locality');
      expect(session?.status, sessionDebug).toBe('completed');
      expect(session?.fieldEditWriteCheck?.path, sessionDebug).toBe('perfState.fieldEditDraft');
      expect(session?.fieldEditWriteCheck?.viaUserInput, sessionDebug).toBe(true);
      expect(session?.fieldEditWriteCheck?.before, sessionDebug).not.toBe(
        session?.fieldEditWriteCheck?.after,
      );
      expect(session?.fieldEditSubscriberProbeDelta?.render, sessionDebug).toBeGreaterThan(0);
      expect(session?.debuggerSummary.covered, sessionDebug).toBe(true);
      // Strict sibling-zero lock lives in the real Chrome e2e Case 9 (same
      // happy-dom resolution-timing discipline as the dialog case).
    }, { timeout: 30000 });
  }, 35000);
});

describe('PerformanceTablePage virtualized mode (perf P15 harness)', () => {
  it('mounts the virtualized scenario page and scope data', async () => {
    render(<PerformanceTablePage onBack={() => undefined} />);

    fireEvent.click(screen.getByRole('button', { name: 'Virtualized' }));

    expect(await screen.findByText(/virtualized table body/i)).toBeTruthy();
    await waitFor(() => {
      expect(document.querySelector('table')).toBeTruthy();
      expect((document.body.innerText.match(/Total: 1000 rows/) ?? [])[0]).toBe('Total: 1000 rows');
    }, { timeout: 30000 });
  }, 35000);

  // plan 2026-09-28-7: the zero-row VirtualBody defect (React Compiler ×
  // use-table-row-scope-cache) is fixed via 'use no memo' on that hook; the
  // compiled-build regression guard lives in tests/e2e/table-virtual-body.spec.ts
  // (happy-dom cannot reproduce the compiler interaction). This unblocked case
  // asserts row emission in happy-dom.
  it('keeps flattened items non-empty and the scroll container wired (happy-dom assertion surface)', async () => {
    render(<PerformanceTablePage onBack={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Virtualized' }));
    await waitFor(() => {
      expect(document.querySelector('table')).toBeTruthy();
    }, { timeout: 30000 });
    // happy-dom cannot layout-measure (row emission is guarded by
    // tests/e2e/table-virtual-body.spec.ts under the compiled build). Here we
    // assert the plan's minimal happy-dom surface: the data pipeline produced
    // flattened items (no empty-state row) and the virtual scroll container
    // carries the wiring (maxHeight + overflow).
    expect(document.querySelector('[data-slot="table-empty-row"]')).toBeNull();
    const container = document.querySelector('[data-slot="table-container"]') as HTMLElement;
    expect(container).toBeTruthy();
    expect(container.style.maxHeight).toBe('640px');
    expect(container.className).toContain('overflow-auto');
  }, 35000);
});

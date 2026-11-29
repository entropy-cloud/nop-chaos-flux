// @vitest-environment happy-dom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ReportViewerApp, ViewerLoading } from './app.js';
import { TracePanel } from './trace-viewer.js';
import type { ViewerReport, ViewerSpec, ViewerTrace } from './types.js';

// WT7 Phase 2 programmatic channel: keyboard navigation (/-focus, Escape
// drill-back, Enter row drill-down, ←/→ timeline stepping), theme-toggle DOM
// mechanism, and the loading skeleton. Token *value* resolution is asserted on
// the real-browser channel only (happy-dom CSS custom-property resolution is
// incomplete by design — see the plan's Proof ① note).

function specWith(overrides: Partial<ViewerSpec>): ViewerSpec {
  return {
    spec: 'wt7.flux-spec.ts',
    status: 'failed',
    durationMs: 10,
    tests: [],
    tags: [],
    console: [],
    network: [],
    missingArtifacts: [],
    ...overrides,
  };
}

function reportWith(specs: ViewerSpec[]): ViewerReport {
  return { generatedAt: '2026-11-30T00:00:00.000Z', total: specs.length, passed: 0, failed: specs.length, exitCode: 1, durationMs: 20, specs };
}

function traceWith(): ViewerTrace {
  return {
    origin: 1000,
    anchors: [
      { seq: 1, at: 100, kind: 'action', summary: 'action:start submit', kernelEventId: 1, nodeId: 'btn-1', parentEventId: undefined },
      { seq: 2, at: 220, kind: 'render', summary: 'render diff', kernelEventId: 2, nodeId: undefined, parentEventId: 1 },
    ],
    inputs: [],
    frames: [],
    checkpoints: [],
  };
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  delete document.documentElement.dataset.mode;
});

describe('WT7 viewer keyboard navigation', () => {
  it('focuses the search input on "/" outside form fields', () => {
    render(<ReportViewerApp report={reportWith([specWith({})])} />);
    const input = screen.getByTestId('search-input');
    expect(document.activeElement).not.toBe(input);
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).toBe(input);
  });

  it('does not hijack "/" while typing in the search input', () => {
    render(<ReportViewerApp report={reportWith([specWith({})])} />);
    const input = screen.getByTestId('search-input') as HTMLInputElement;
    input.focus();
    fireEvent.keyDown(input, { key: '/' });
    expect(input.value).toBe('');
  });

  it('opens spec detail on Enter (row drill-down) and closes it on Escape (drill-back)', () => {
    render(<ReportViewerApp report={reportWith([specWith({})])} />);
    expect(screen.queryByTestId('spec-detail')).toBeNull();
    const row = screen.getByTestId('spec-row');
    expect(row.getAttribute('role')).toBe('button');
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(screen.getByTestId('spec-detail')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('spec-detail')).toBeNull();
  });

  it('steps the trace timeline with ArrowLeft/ArrowRight', () => {
    const spec = specWith({ trace: traceWith() });
    render(<TracePanel spec={spec} />);
    const panel = screen.getByTestId('trace-panel');
    expect(screen.getByTestId('trace-detail').textContent).toContain('#1');
    fireEvent.keyDown(panel, { key: 'ArrowRight' });
    expect(screen.getByTestId('trace-detail').textContent).toContain('#2');
    fireEvent.keyDown(panel, { key: 'ArrowLeft' });
    expect(screen.getByTestId('trace-detail').textContent).toContain('#1');
    expect(panel.getAttribute('tabindex')).toBe('0');
  });
});

describe('WT7 viewer theme toggle', () => {
  it('applies data-mode to :root and persists the dark override', async () => {
    render(<ReportViewerApp report={reportWith([specWith({})])} />);
    const toggle = screen.getByTestId('theme-toggle');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    // deferred mount effect: apply the deterministic light default first
    await Promise.resolve();
    fireEvent.click(toggle);
    expect(document.documentElement.dataset.mode).toBe('dark');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(window.localStorage.getItem('flux-viewer-mode')).toBe('dark');
    fireEvent.click(toggle);
    expect(document.documentElement.dataset.mode).toBe('light');
    expect(window.localStorage.getItem('flux-viewer-mode')).toBeNull();
  });
});

describe('WT7 viewer loading skeleton', () => {
  it('renders the viewer-loading skeleton for absent report data', () => {
    render(<ViewerLoading note="report data missing (window.__FLUX_REPORT__)" />);
    expect(screen.getByTestId('viewer-loading')).toBeTruthy();
    expect(screen.getByTestId('viewer-loading-note').textContent).toContain('__FLUX_REPORT__');
  });
});

describe('WT7 transition classes (prefers-reduced-motion degradation is CSS-level)', () => {
  it('marks semantic/assertion cards and spec detail with the opt-in transition classes', () => {
    const spec = specWith({
      tests: [
        {
          title: 't1',
          status: 'failed',
          durationMs: 5,
          assertions: [
            {
              channel: 'expect',
              assertion: 'visible',
              passed: false,
              semantic: undefined,
            },
          ],
          commands: [],
        },
      ],
    });
    render(<ReportViewerApp report={reportWith([spec])} />);
    fireEvent.click(screen.getByTestId('spec-row'));
    expect(screen.getByTestId('spec-detail').className).toContain('flux-fade-in');
    expect(screen.getByTestId('assertion-row').className).toContain('flux-panel-transition');
  });
});

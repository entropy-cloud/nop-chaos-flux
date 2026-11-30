// @vitest-environment happy-dom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { ReportViewerApp } from './app.js';
import { renderViewerMarkup } from './prerender.js';
import { CommandTree, AssertionRow } from './command-tree-panel.js';
import { ConsolePanel, SpecDetail } from './spec-panels.js';
import { EmptyState } from './empty-state.js';
import { HistoryPanel } from './history-panel.js';
import type { ViewerAssertion, ViewerCommand, ViewerReport, ViewerSpec } from './types.js';

// WT10 visual-parity polish: programmatic structure contract for the page
// container system, type scale, status four-color tokens, spec-list visual
// system, tab/filter tiers, error-block depth, command-tree duration bars,
// sparkline, and the unified empty state. Hydration zero-mismatch invariant
// covered at the bottom (prerender → hydrateRoot on the new DOM shapes).

function specWith(overrides: Partial<ViewerSpec>): ViewerSpec {
  return {
    spec: 'wt10.flux-spec.ts',
    status: 'passed',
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
  return { generatedAt: '2026-11-30T00:00:00.000Z', total: specs.length, passed: specs.length - 1, failed: 1, exitCode: 1, durationMs: 1234, specs };
}

const cmd = (overrides: Partial<ViewerCommand> & { id: number }): ViewerCommand => ({
  kind: 'action',
  summary: `step ${overrides.id}`,
  children: [],
  ...overrides,
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  delete document.documentElement.dataset.mode;
});

describe('WT10 page container + type scale + stat cards', () => {
  it('constrains the content column to 1080px centered and groups content into cards', () => {
    render(<ReportViewerApp report={reportWith([specWith({})])} />);
    const root = screen.getByTestId('report-viewer');
    expect(root.className).toContain('max-w-[1080px]');
    expect(root.className).toContain('mx-auto');
    // WT10 rev2: the card surface is a semantic class (border + radius + card
    // ground in one place) rather than loose utilities, so the assertion pins
    // the contract instead of the utility soup.
    expect(screen.getByTestId('summary-card').className).toContain('flux-report-card');
    expect(screen.getByTestId('list-card').className).toContain('flux-report-card');
    expect(screen.getByTestId('spec-table').className).toContain('flux-report-card');
  });

  it('renders the summary stat-card grid with pass-rate/total/duration/exit and failed emphasis', () => {
    render(<ReportViewerApp report={reportWith([specWith({})])} />);
    const grid = screen.getByTestId('stat-grid');
    expect(grid.querySelectorAll('[data-testid^="stat-card-"]').length).toBeGreaterThanOrEqual(4);
    // Status emphasis lives in the card's data-tone accent (reference anatomy:
    // neutral shell + coloured left rule), not in four coloured rings.
    expect(screen.getByTestId('stat-card-passed').getAttribute('data-tone')).toBe('pass');
    expect(screen.getByTestId('stat-card-failed').getAttribute('data-tone')).toBe('fail');
    expect(screen.getByTestId('stat-card-failed').querySelector('.text-fail')).not.toBeNull();
    // Exit card now renders as label → numeral → sub-line (reference anatomy).
    expect(screen.getByTestId('stat-card-exit').textContent).toContain('exit code');
    expect(screen.getByTestId('stat-card-exit').textContent).toContain('1');
    expect(screen.getByTestId('exit-code').className).not.toContain('flux-status-badge');
    // Duration renders in the compact reference form (1.2s / 842ms), so assert
    // the value is present rather than pinning one unit rendering.
    expect(screen.getByTestId('stat-card-duration').textContent).toMatch(/1234ms|1\.2s/);
  });

  it('applies the 5-level type scale classes (page title / section / meta / body / code)', () => {
    render(<ReportViewerApp report={reportWith([specWith({})])} />);
    expect(screen.getByTestId('page-title').className).toContain('flux-type-page-title');
    expect(document.querySelector('[data-testid="list-section-title"]')!.className).toContain('flux-type-section');
  });
});

describe('WT10 spec-list visual system', () => {
  it('carries the 3px left status edge, four-color status badge, hover class, and badge-ized counters', () => {
    render(<ReportViewerApp report={reportWith([specWith({ status: 'failed', assertions: { passed: 4, failed: 1 }, tags: ['flaky'] })])} />);
    const row = screen.getByTestId('spec-row');
    expect(row.className).toContain('flux-row-hover');
    const edge = row.querySelector('[data-testid="spec-status-edge"]');
    expect(edge).not.toBeNull();
    expect(edge!.getAttribute('data-status')).toBe('failed');
    const badge = row.querySelector('[data-testid="spec-status-badge"]');
    expect(badge!.className).toContain('flux-status-badge');
    expect(badge!.getAttribute('data-status')).toBe('failed');
    expect(row.textContent).toContain('4/5');
    expect(row.querySelector('[data-testid="spec-tag-badge"]')).not.toBeNull();
  });

  it('tiers the filter chips (active solid vs inactive ghost) with count badges', () => {
    render(<ReportViewerApp report={reportWith([specWith({})])} />);
    const failed = screen.getByTestId('filter-failed');
    expect(failed.className).toContain('flux-chip');
    expect(failed.getAttribute('data-tier')).toBe('inactive');
    fireEvent.click(failed);
    expect(screen.getByTestId('filter-failed').getAttribute('data-tier')).toBe('active');
    expect(screen.getByTestId('filter-failed').querySelector('[data-testid="filter-count"]')).not.toBeNull();
  });

  it('tiers the tab triggers (active solid primary vs inactive ghost) via data-active', () => {
    render(
      <ReportViewerApp
        report={{
          ...reportWith([specWith({})]),
          history: { window: 10, trend: { window: 10, runsAnalyzed: 3, direction: 'flat', deltaRatio: 0, avgDurationMs: 1, minDurationMs: 1, maxDurationMs: 1, series: [], failureTop: [] } },
        }}
      />,
    );
    const specs = screen.getByTestId('tab-specs');
    const history = screen.getByTestId('tab-history');
    expect(specs.className).toContain('flux-tab-trigger');
    expect(specs.hasAttribute('data-active')).toBe(true);
    expect(history.className).toContain('flux-tab-trigger');
    expect(history.hasAttribute('data-active')).toBe(false);
    fireEvent.click(history);
    expect(screen.getByTestId('tab-history').hasAttribute('data-active')).toBe(true);
  });
});

describe('WT10 error block + command tree depth', () => {
  it('renders the code frame with muted line numbers and the > current-line marker', () => {
    render(
      <SpecDetail
        spec={specWith({
          status: 'failed',
          error: { message: 'boom' },
          codeFrame: { source: 'line one\nline two\nline three', startLine: 10, errorLine: 11, disclaimer: 'approximate' },
        })}
      />,
    );
    const frame = screen.getByTestId('code-frame');
    const lines = frame.querySelectorAll('[data-testid="code-frame-line"]');
    expect(lines).toHaveLength(3);
    expect(lines[1]!.getAttribute('data-current')).toBe('true');
    expect(lines[1]!.textContent).toContain('>');
    expect(lines[0]!.getAttribute('data-current')).toBeNull();
  });

  it('colors expected green / received red inline spans in assertion rows', () => {
    const assertion: ViewerAssertion = { channel: 'expect', assertion: 'locator("#a") toBeVisible', passed: false, expected: 'visible', actual: 'hidden' };
    render(<AssertionRow assertion={assertion} />);
    expect(screen.getByTestId('assertion-expected').className).toContain('text-pass');
    expect(screen.getByTestId('assertion-received').className).toContain('text-fail');
    expect(screen.getByTestId('assertion-locator').className).toContain('text-fail');
  });

  it('draws proportional amber duration bars in the command tree (width ∝ duration)', () => {
    const nodes = [cmd({ id: 1, durationMs: 20, status: 'pass' }), cmd({ id: 2, durationMs: 80, status: 'fail' })];
    render(<CommandTree nodes={nodes} />);
    const bars = screen.getAllByTestId('command-duration-bar');
    expect(bars).toHaveLength(2);
    const w1 = parseFloat(bars[0]!.style.width);
    const w2 = parseFloat(bars[1]!.style.width);
    expect(w2).toBeGreaterThan(w1);
    expect(Math.round((w1 / w2) * 100)).toBe(25);
    expect(bars[0]!.className).toContain('flux-duration-bar');
    expect(screen.getAllByTestId('command-duration-text')[0]!.className).toContain('font-mono');
  });

  it('carries verdict marks inside badges (never bare clickable spans); DOM text stays verbatim for the hydration contract', () => {
    const nodes = [cmd({ id: 1, status: 'fail' })];
    render(<CommandTree nodes={nodes} />);
    const status = screen.getByTestId('command-status');
    expect(status.getAttribute('data-slot')).toBe('badge');
    // the ✓✕ marks are CSS pseudo-element marks on the four-color badge — the
    // DOM text stays exactly 'fail' (hydrate.test.tsx sentinel asserts toBe)
    expect(status.textContent).toBe('fail');
    expect(status.className).toContain('flux-status-badge');
    expect(status.getAttribute('data-status')).toBe('fail');
    const css = readFileSync('src/theme/tokens.css', 'utf8');
    expect(css).toContain("content: '✕ '");
    expect(css).toContain("content: '✓ '");
    cleanup();
    render(<CommandTree nodes={[cmd({ id: 2, status: 'pass' })]} />);
    expect(screen.getByTestId('command-status').textContent).toBe('pass');
  });

  it('dims repeated call-log lines with an N × counter and marks error lines red', () => {
    const spec = specWith({
      status: 'failed',
      console: [
        { type: 'log', text: 'repeat me', at: 1 },
        { type: 'log', text: 'repeat me', at: 2 },
        { type: 'log', text: 'repeat me', at: 3 },
        { type: 'error', text: 'boom failed', at: 4 },
      ],
    });
    render(<ConsolePanel spec={spec} />);
    const dim = document.querySelectorAll('[data-testid="call-log-dim"]');
    expect(dim.length).toBe(2);
    const counter = screen.getByTestId('call-log-repeat-count');
    expect(counter.textContent).toContain('3 ×');
    expect(screen.getByTestId('call-log-error').className).toContain('text-fail');
  });
});

describe('WT10 sparkline + flake tiers + empty states', () => {
  it('renders a pure-SVG sparkline over the trend series', () => {
    const history = {
      window: 10,
      trend: {
        window: 10,
        runsAnalyzed: 4,
        direction: 'flat' as const,
        deltaRatio: 0,
        avgDurationMs: 150,
        minDurationMs: 100,
        maxDurationMs: 200,
        series: [
          { runId: 'r1', startedAt: '', durationMs: 100, passed: 1, failed: 0, total: 1 },
          { runId: 'r2', startedAt: '', durationMs: 200, passed: 1, failed: 0, total: 1 },
          { runId: 'r3', startedAt: '', durationMs: 150, passed: 1, failed: 0, total: 1 },
        ],
        failureTop: [],
      },
    };
    render(<HistoryPanel history={history} />);
    const svg = screen.getByTestId('trend-sparkline');
    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(svg.querySelectorAll('[data-testid="sparkline-point"]')).toHaveLength(3);
  });

  it('maps flakeRate to the four-tier color classes', () => {
    const { container } = render(
      <div>
        <span data-testid="t0" className="flux-flake-rate flux-flake-tier-0">0%</span>
      </div>,
    );
    expect(container.querySelector('[data-testid="t0"]')!.className).toContain('flux-flake-tier-0');
    const history = {
      window: 10,
      flakes: [
        { spec: 'a.flux-spec.ts', runs: 4, passed: 2, failed: 2, transitions: 3, flakeRate: 1, classification: 'flake' as const, history: [] },
        { spec: 'b.flux-spec.ts', runs: 4, passed: 4, failed: 0, transitions: 0, flakeRate: 0, classification: 'stable-pass' as const, history: [] },
      ],
    };
    render(<HistoryPanel history={history} />);
    const rates = document.querySelectorAll('[data-testid="flake-rate"]');
    expect(rates[0]!.className).toContain('flux-flake-tier-3');
    expect(rates[1]!.className).toContain('flux-flake-tier-0');
  });

  it('uses the unified empty-state block (64px whitespace + note + collapsible reason)', () => {
    render(<EmptyState note="本 spec 无 trace 数据" reason="trace 录制仅对失败/超时 spec 开启。" />);
    const empty = screen.getByTestId('empty-state');
    expect(empty.className).toContain('flux-empty');
    expect(empty.textContent).toContain('本 spec 无 trace 数据');
    // reason starts collapsed; the trigger expands it
    expect(screen.queryByTestId('empty-state-reason')).toBeNull();
    fireEvent.click(screen.getByText('为何为空？'));
    expect(screen.getByTestId('empty-state-reason').textContent).toContain('失败/超时');
  });
});

describe('WT10 hydration zero-mismatch invariant on the new DOM shapes', () => {
  it('hydrates the polished markup (cards/stat grid/edges/duration bars/code frame/console) without mismatch', async () => {
    const errors: unknown[][] = [];
    const errorSpy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      errors.push(args);
    });
    const rich: ViewerReport = reportWith([
      specWith({
        spec: 'rich.flux-spec.ts',
        status: 'failed',
        durationMs: 90,
        error: { message: 'boom at locator("#submit")' },
        codeFrame: { source: 'a\nb\nc', startLine: 1, errorLine: 2, disclaimer: 'approximate' },
        assertions: { passed: 1, failed: 1 },
        tags: ['flaky'],
        console: [
          { type: 'log', text: 'dup', at: 1 },
          { type: 'log', text: 'dup', at: 2 },
          { type: 'error', text: 'fail line', at: 3 },
        ],
        tests: [
          {
            title: 'case',
            status: 'failed',
            durationMs: 60,
            assertions: [{ channel: 'expect', assertion: 'visible', passed: false, expected: 'true', actual: 'false', commandSeq: 1 }],
            commands: [
              cmd({ id: 1, durationMs: 40, status: 'fail', children: [cmd({ id: 2, durationMs: 10, parentId: 1 })] }),
            ],
          },
        ],
      }),
    ]);
    const container = document.createElement('div');
    container.innerHTML = renderViewerMarkup(rich);
    act(() => {
      hydrateRoot(container, <ReportViewerApp report={rich} />);
    });
    const hydrationErrors = errors.filter((args) => String(args[0]).toLowerCase().includes('hydration'));
    expect(hydrationErrors).toEqual([]);
    expect(container.querySelectorAll('[data-testid="spec-row"]')).toHaveLength(1);
    expect(container.querySelector('[data-testid="stat-grid"]')).not.toBeNull();
    errorSpy.mockRestore();
  });
});

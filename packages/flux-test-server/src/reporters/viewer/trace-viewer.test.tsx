// @vitest-environment happy-dom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ReportViewerApp } from './app.js';
import type { ViewerReport, ViewerSpec, ViewerTrace } from './types.js';

function specWith(overrides: Partial<ViewerSpec>): ViewerSpec {
  return {
    spec: 'wt3.flux-spec.ts',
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
  return { generatedAt: '2026-11-29T00:00:00.000Z', total: specs.length, passed: 0, failed: specs.length, exitCode: 1, durationMs: 20, specs };
}

function traceWith(overrides: Partial<ViewerTrace>): ViewerTrace {
  return {
    origin: 1000,
    anchors: [
      { seq: 1, at: 100, kind: 'action', summary: 'action:start submit', kernelEventId: 1, nodeId: 'btn-1', parentEventId: undefined },
      { seq: 2, at: 150, kind: 'state', summary: 'state:write form.total', kernelEventId: 2 },
      { seq: 3, at: 300, kind: 'error', summary: 'error:boom', kernelEventId: 3 },
      { seq: 4, at: 50, kind: 'render', summary: 'render:start', kernelEventId: 4 },
    ],
    checkpoints: [
      { step: 5, pathHashes: { 'page::form.total': 'h1', 'page::form.name': 'h2' } },
      { step: 10, pathHashes: { 'page::form.total': 'h1x', 'page::form.name': 'h2' } },
    ],
    inputs: [{ seq: 1, at: 100, type: 'click' }],
    frames: [
      { file: 'wt3.frame-0.jpeg', at: 1100, kind: 'screencast' },
      { file: 'wt3.frame-1.jpeg', at: 1200, kind: 'screencast' },
      { file: 'wt3.failed.png', at: 1300, kind: 'failure-boundary' },
    ],
    ...overrides,
  };
}

const whyAssertion = {
  channel: 'expect' as const,
  assertion: 'cid.why',
  passed: false,
  commandSeq: 5,
  semantic: {
    cid: 7,
    why: {
      verdict: 'fail',
      confidence: 'high',
      parts: [{ category: 'scope', verdict: 'form.total 未写入' }],
      evidence: [{ type: 'scope', target: 'page::form.total', label: '写路径未命中' }],
    },
  },
};

const commandNode = { id: 5, kind: 'action', summary: 'click submit', nodeId: 'btn-1', children: [] };

function openDetail(spec: ViewerSpec) {
  render(<ReportViewerApp report={reportWith([spec])} />);
  fireEvent.click(screen.getByTestId('spec-row'));
}

describe('viewer trace panel (WT3)', () => {
  afterEach(() => cleanup());

  it('renders the anchor timeline with the first anchor active and steps forward/back (步进交互判别)', () => {
    openDetail(specWith({ trace: traceWith({}) }));
    const anchors = () => screen.getAllByTestId('trace-anchor');
    expect(anchors().length).toBe(4);
    expect(anchors()[0]!.getAttribute('data-seq')).toBe('1');
    expect(screen.getByTestId('trace-detail').textContent).toContain('action:start submit');
    fireEvent.click(screen.getByTestId('trace-step-forward'));
    expect(anchors()[1]!.className).toContain('bg-primary/10');
    expect(screen.getByTestId('trace-detail').textContent).toContain('state:write form.total');
    fireEvent.click(screen.getByTestId('trace-step-back'));
    expect(screen.getByTestId('trace-detail').textContent).toContain('action:start submit');
    // scrubbing: clicking an anchor row moves the cursor
    fireEvent.click(anchors()[3]!);
    expect(screen.getByTestId('trace-detail').textContent).toContain('render:start');
    expect(screen.getByTestId('trace-step-forward').hasAttribute('disabled')).toBe(false);
  });

  it('lists adjacent-checkpoint scope diffs with path and kind, and the honest empty state (scope diff 判别)', () => {
    openDetail(specWith({ trace: traceWith({}) }));
    const diff = screen.getByTestId('trace-scope-diff');
    expect(diff.textContent).toContain('checkpoint step 5 → 10');
    expect(diff.textContent).toContain('page::form.total');
    expect(diff.textContent).toContain('changed');
    cleanup();
    openDetail(specWith({ spec: 'wt3-empty.flux-spec.ts', trace: traceWith({ checkpoints: [] }) }));
    expect(screen.getByTestId('trace-scope-diff-empty').textContent).toContain('无 checkpoint 记录');
  });

  it('highlights the divergence-mapped anchor red (分歧高亮判别)', () => {
    openDetail(specWith({
      replay: { steps: 1, divergences: [{ step: 1, path: 'form.total', expected: '9900', actual: '0' }] },
      trace: traceWith({}),
    }));
    const divergent = document.querySelectorAll('[data-testid="trace-anchor"][data-divergent="true"]');
    expect(divergent.length).toBe(1);
    expect(divergent[0]!.getAttribute('data-seq')).toBe('1');
    expect(screen.getByTestId('trace-anchor-divergent').textContent).toBe('分歧');
  });

  it('renders the frame lane with artifacts-relative src, co-frame annotation, boundary badge, and honest no-frame state (帧泳道判别)', () => {
    openDetail(specWith({ trace: traceWith({}) }));
    // anchor 1 (abs 1100) is covered by frame-0 together with anchor 2 → co-frame annotation
    const img = screen.getByTestId('trace-frame-img');
    expect(img.getAttribute('src')).toBe('artifacts/wt3.frame-0.jpeg');
    expect(screen.getByTestId('trace-frame-coverage').textContent).toContain('此帧覆盖 2 个事件');
    // anchor 3 (abs 1250) lands in the failure-boundary frame interval → boundary badge, single event
    fireEvent.click(document.querySelectorAll('[data-testid="trace-anchor"]')[2]!);
    expect(screen.getByTestId('trace-frame-boundary').textContent).toContain('失败边界补帧');
    expect(screen.getByTestId('trace-frame-img').getAttribute('src')).toBe('artifacts/wt3.failed.png');
    expect(screen.queryByTestId('trace-frame-coverage')).toBeNull();
    // anchor 4 (abs 1050) predates every frame → honest 无帧
    fireEvent.click(document.querySelectorAll('[data-testid="trace-anchor"]')[3]!);
    expect(screen.getByTestId('trace-frame-absent').textContent).toContain('该事件区间无帧');
  });

  it('renders the capability-boundary disclosure clauses verbatim (披露条款判别)', () => {
    openDetail(specWith({ trace: traceWith({}) }));
    expect(screen.getByTestId('trace-disclosure-pixel').textContent).toContain('像素级任意检视已放弃');
    expect(screen.getByTestId('trace-disclosure-coframe').textContent).toContain('稀疏帧共帧');
    expect(screen.getByTestId('trace-disclosure-semantic').textContent).toContain('语义补偿');
    expect(screen.getByTestId('trace-disclosure-scope-diff').textContent).toContain('每 5 个自动化步捕获');
  });

  it('links the anchor to the why card via nodeId and degrades honestly without a cid bridge (锚→why 判别)', () => {
    openDetail(specWith({
      trace: traceWith({}),
      tests: [{ title: 'case', status: 'failed' as const, durationMs: 5, commands: [commandNode], assertions: [whyAssertion] }],
    }));
    const card = screen.getByTestId('trace-why-card');
    expect(card.textContent).toContain('fail');
    expect(card.textContent).toContain('cid: 7');
    expect(screen.getByTestId('trace-why-evidence').textContent).toContain('写路径未命中');
    // anchor 3 has no nodeId → honest degrade
    fireEvent.click(document.querySelectorAll('[data-testid="trace-anchor"]')[2]!);
    expect(screen.getByTestId('trace-why-absent').textContent).toContain('该锚无 nodeId');
  });

  it('shows honest truncation badges and the absent trace state', () => {
    openDetail(specWith({ trace: traceWith({ truncated: true, framesTruncated: true, videoTruncated: true, inlineTruncated: true }) }));
    expect(screen.getByTestId('trace-truncated').textContent).toContain('会话已截断');
    expect(screen.getByTestId('trace-frames-truncated').textContent).toContain('帧文件已截断');
    expect(screen.getByTestId('trace-inline-truncated').textContent).toContain('内联已截断');
    cleanup();
    openDetail(specWith({ spec: 'wt3-absent.flux-spec.ts' }));
    expect(screen.getByTestId('trace-panel').textContent).toContain('本 spec 无 trace 数据');
    cleanup();
    openDetail(specWith({ spec: 'wt3-noanchors.flux-spec.ts', trace: traceWith({ anchors: [] }) }));
    expect(screen.getByTestId('trace-empty').textContent).toContain('无内核事件锚');
  });
});

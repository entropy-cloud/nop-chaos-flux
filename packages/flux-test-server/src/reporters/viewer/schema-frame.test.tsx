// @vitest-environment happy-dom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ReportViewerApp } from './app.js';
import type { ViewerReport, ViewerSpec } from './types.js';

function specWith(overrides: Partial<ViewerSpec>): ViewerSpec {
  return {
    spec: 'a.flux-spec.ts',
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

const schemaFrame = {
  cid: 7,
  nodeId: 'form-1',
  rendererType: 'form',
  regionPath: 'page/form',
  schemaFragment: '{\n  "type": "form",\n  "$schemaFrameHit": "form-1"\n}',
  bindings: ['visible: ${enabled}'],
};

const assertionWithSchemaFrame = {
  channel: 'expect' as const,
  assertion: 'cid.meta',
  passed: false,
  semantic: { cid: 7, schemaFrame },
};

const assertionDegraded = {
  channel: 'expect' as const,
  assertion: 'cid.rendered',
  passed: false,
  semantic: { cid: 9 },
};

function openDetail(spec: ViewerSpec) {
  render(<ReportViewerApp report={reportWith([spec])} />);
  fireEvent.click(screen.getByTestId('spec-row'));
}

describe('viewer schema frame & degradation chain (WT4)', () => {
  afterEach(() => cleanup());

  it('renders the schema frame with highlight, renderer, region path and bindings', () => {
    openDetail(specWith({
      spec: 'frame.flux-spec.ts',
      tests: [{ title: 'case', status: 'failed' as const, durationMs: 5, commands: [], assertions: [assertionWithSchemaFrame] }],
    }));
    expect(screen.getByTestId('schema-frame')).toBeDefined();
    expect(screen.getByTestId('schema-frame-source').textContent).toContain('"$schemaFrameHit": "form-1"');
    expect(screen.getByTestId('schema-frame-bindings').textContent).toContain('visible: ${enabled}');
    expect(screen.getByTestId('schema-frame').textContent).toContain('renderer: form');
    expect(screen.getByTestId('schema-frame').textContent).toContain('page/form');
    expect(screen.queryByTestId('schema-frame-truncated')).toBeNull();
  });

  it('marks truncation honestly when the frame was capped', () => {
    openDetail(specWith({
      spec: 'truncated.flux-spec.ts',
      tests: [{ title: 'case', status: 'failed' as const, durationMs: 5, commands: [], assertions: [{ ...assertionWithSchemaFrame, semantic: { cid: 7, schemaFrame: { ...schemaFrame, truncated: true } } }] }],
    }));
    expect(screen.getByTestId('schema-frame-truncated')).toBeDefined();
  });

  it('marks honest absence when a cid is reachable but no frame came back (degraded/unmounted)', () => {
    openDetail(specWith({
      spec: 'absent.flux-spec.ts',
      tests: [{ title: 'case', status: 'failed' as const, durationMs: 5, commands: [], assertions: [assertionDegraded] }],
    }));
    expect(screen.getByTestId('schema-frame-absent').textContent).toContain('schema 帧缺席');
    expect(screen.queryByTestId('schema-frame')).toBeNull();
  });

  it('does not render an internal null check as product UI on semantic-less assertions', () => {
    openDetail(specWith({
      spec: 'nonrender.flux-spec.ts',
      tests: [{ title: 'case', status: 'passed' as const, durationMs: 5, commands: [], assertions: [{ channel: 'expectWeb' as const, assertion: 'toBeVisible', passed: true }] }],
    }));
    // A missing `semantic` field must stay invisible; only its PRESENCE earns a chip.
    expect(screen.queryByTestId('non-render-tree-assertion')).toBeNull();
    expect(screen.queryByTestId('render-tree-assertion')).toBeNull();
  });

  it('deduplicates the error message from the stack head (single message owner)', () => {
    const message = 'boom: assertion failed';
    const stack = `${message}\n    at runMicrotasks (<anonymous>)\n    at SpecRunner.run`;
    openDetail(specWith({ spec: 'dup.flux-spec.ts', error: { message, stack } }));
    expect(screen.getByTestId('error-message').textContent).toBe(message);
    const stackText = screen.getByTestId('error-stack').textContent ?? '';
    expect(stackText).not.toContain(message);
    expect(stackText).toContain('at SpecRunner.run');
  });

  it('deduplicates the `Error: <message>` V8 stack-head form as well', () => {
    const message = 'boom: assertion failed';
    const stack = `Error: ${message}\n    at SpecRunner.run`;
    openDetail(specWith({ spec: 'dup-v8.flux-spec.ts', error: { message, stack } }));
    const stackText = screen.getByTestId('error-stack').textContent ?? '';
    expect(stackText).not.toContain(message);
    expect(stackText).toContain('at SpecRunner.run');
  });

  it('deduplicates the runner-wrapped `FluxTestError: <message>` stack-head form too', () => {
    const message = 'cdp-request-failed: page evaluate threw: Error: wt4 deliberate failure';
    const stack = `FluxTestError: ${message}\n    at runSingleSpec (runner.js:436)`;
    openDetail(specWith({ spec: 'dup-wrap.flux-spec.ts', error: { message, stack } }));
    const stackText = screen.getByTestId('error-stack').textContent ?? '';
    expect(stackText).not.toContain('wt4 deliberate failure');
    expect(stackText).toContain('at runSingleSpec');
  });

  it('keeps a stack whose head is not the message intact (no false strip)', () => {
    const stack = 'Error: other\n    at frame';
    openDetail(specWith({ spec: 'keep.flux-spec.ts', error: { message: 'boom', stack } }));
    expect(screen.getByTestId('error-stack').textContent).toBe(stack);
  });
});

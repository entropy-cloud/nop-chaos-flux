// @vitest-environment happy-dom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';

// happy-dom lacks Element.getAnimations (base-ui ScrollArea animation probe);
// the viewer panels only rely on class toggling, not on real animations.
Element.prototype.getAnimations ??= () => [];
import { DomReplayPanel, parseMhtmlSnapshot } from './dom-replay.js';
import type { ViewerSpec, ViewerTrace } from './types.js';

function specWith(trace: ViewerTrace | undefined): ViewerSpec {
  return {
    spec: 'wt9.flux-spec.ts',
    status: 'failed',
    durationMs: 10,
    tests: [],
    tags: [],
    console: [],
    network: [],
    missingArtifacts: [],
    ...(trace ? { trace } : {}),
  };
}

const traceWith = {
  origin: 1000,
  anchors: [],
  checkpoints: [],
  inputs: [],
  frames: [],
  domSnapshots: [
    { seq: 1, at: 100, html: 'wt9-cap.dom-1.mhtml', ax: 'wt9-cap.ax-1.json' },
    { seq: 5, at: 400, html: 'wt9-cap.dom-5.mhtml', ax: 'wt9-cap.ax-5.json' },
    { seq: 10, at: 700, html: 'wt9-cap.dom-10.mhtml', ax: 'wt9-cap.ax-10.json' },
  ],
  frameStrategy: 'mutation' as const,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('DomReplayPanel (WT9 replay tab)', () => {
  it('degrades honestly when the spec has no DOM snapshots', () => {
    render(<DomReplayPanel spec={specWith(undefined)} />);
    expect(screen.getByTestId('dom-replay-absent').textContent).toContain('无 DOM 快照');
  });

  it('renders the anchor picker + sandboxed iframe with the strategy badge', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('.mhtml')) {
          const mhtml = 'Content-Type: multipart/related; boundary="----wt9"\r\n\r\n------wt9\r\nContent-Type: text/html\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n<div=20id=3D"app">smoke=20page</div>\r\n------wt9--';
          return new Response(mhtml, { status: 200 });
        }
        if (url.endsWith('.json')) {
          return new Response(
            JSON.stringify([
              { nodeId: '1', role: 'generic', name: 'smoke page' },
              { nodeId: '2', role: 'button', name: 'submit', focused: true },
            ]),
            { status: 200 },
          );
        }
        return new Response('', { status: 404 });
      }),
    );
    const { container } = render(<DomReplayPanel spec={specWith(traceWith)} />);
    // anchor picker: 3 sampled anchors
    const anchors = container.querySelectorAll('[data-testid="dom-replay-anchor"]');
    expect(anchors.length).toBe(3);
    // strategy disclosure (c-tier)
    expect(screen.getByTestId('dom-replay-strategy').textContent).toContain('mutation');
    // main iframe: explicit allow-same-origin sandbox, scripts excluded
    await waitFor(() => expect(screen.getByTestId('dom-replay-frame')).toBeTruthy());
    const frame = screen.getByTestId('dom-replay-frame') as HTMLIFrameElement;
    expect(frame.getAttribute('sandbox')).toBe('allow-same-origin');
    expect(frame.getAttribute('sandbox')).not.toContain('allow-scripts');
    expect(frame.getAttribute('srcdoc')).toContain('id="app"');
    // AXTree panel renders with the focused marker
    await waitFor(() => expect(screen.getByTestId('ax-panel')).toBeTruthy());
    expect(screen.getByTestId('ax-focused').textContent).toContain('focused');
    expect(screen.getByTestId('ax-focused').textContent).toContain('submit');
    // Before/After dual panes: active anchor is the first → honest before-absent
    expect(screen.getByTestId('dom-replay-before-absent')).toBeTruthy();
    expect(screen.getByTestId('dom-replay-after')).toBeTruthy();
  });

  it('switches anchors through the picker (Before/After dual panes re-anchor)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Content-Type: multipart/related; boundary="b"\r\n\r\n--b\r\nContent-Type: text/html\r\n\r\n<div>before</div>\r\n--b--', { status: 200 })),
    );
    const { container } = render(<DomReplayPanel spec={specWith(traceWith)} />);
    const middle = container.querySelector('[data-testid="dom-replay-anchor"][data-seq="5"]') as HTMLElement;
    middle.click();
    await waitFor(() => {
      expect(container.querySelector('[data-testid="dom-replay-before"]')).toBeTruthy();
      expect(container.querySelector('[data-testid="dom-replay-after"]')).toBeTruthy();
    });
  });
});


describe('parseMhtmlSnapshot (WT9 resource resolution)', () => {
  it('extracts and quoted-printable-decodes the text/html part', () => {
    const mhtml = [
      'Content-Type: multipart/related; boundary="-----w"',
      '',
      '-------w',
      'Content-Type: text/css',
      '',
      'body { color: red }',
      '-------w',
      'Content-Type: text/html',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      '<div id=3D"app">smoke=20page</div>',
      '-------w--',
    ].join('\r\n');
    const html = parseMhtmlSnapshot(mhtml);
    expect(html).toContain('<div id="app">smoke page</div>');
  });

  it('returns null on non-multipart payloads (honest degrade)', () => {
    expect(parseMhtmlSnapshot('plain text, no boundary')).toBeNull();
  });
});

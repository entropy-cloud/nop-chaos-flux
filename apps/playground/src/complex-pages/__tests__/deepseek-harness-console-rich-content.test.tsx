// M2-WI2 rich-content message (dsh-msg-user-3 / dsh-msg-assistant-3).
//
// DOMPurify's sanitize round-trip needs a spec-compliant DOM: under
// happy-dom its parse/serialize mangles svg-containing markdown (the exact
// caveat documented in flux-renderers-content/src/sanitize.test.ts), so this
// file pins the page-level five-embed rendering on jsdom. Real-browser
// rendering is covered by the e2e visual specs.
// @vitest-environment jsdom

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { createShowcaseEnv } from '../shared/showcase-env';
import { SchemaPage } from '../schema-page';

// mermaid is a lazy chunk that cannot measure SVG in jsdom — mock a failing
// load so the test pins the code-block fallback path deterministically
// (real-browser diagram rendering is covered by the e2e specs).
vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    render: vi.fn().mockRejectedValue(new Error('jsdom: mermaid render unavailable')),
  },
}));

afterEach(() => cleanup());

describe('deepseek-harness-console rich-content message (M2-WI2)', () => {
  const { env } = createShowcaseEnv();

  it('renders the rich-content message with table, latex, inline svg and html embeds', async () => {
    render(<SchemaPage pageId="deepseek-harness-console" env={env} />);

    const rich = await waitFor(() => {
      const el = document.querySelector('[data-testid="dsh-msg-assistant-3"]');
      expect(el).toBeTruthy();
      expect(el!.textContent).toContain('富内容渲染对照');
      return el as Element;
    });

    // full message survives the sanitize round-trip (prefix + suffix intact)
    expect(rich.textContent).toContain('好的，下面这份简报');
    expect(rich.textContent).toContain('受控子集');

    // GFM table: header row + 5 body rows
    const table = rich.querySelector('table');
    expect(table).not.toBeNull();
    expect(table!.querySelectorAll('tr')).toHaveLength(6);
    expect(table!.querySelector('th')?.textContent).toBe('嵌入形态');

    // LaTeX: inline $...$ + block $$...$$
    expect(rich.querySelector('.katex')).not.toBeNull();
    expect(rich.querySelector('.katex-display')).not.toBeNull();

    // static inline SVG passes the sanitizer as a real element
    const svg = rich.querySelector('svg.dsh-inline-svg');
    expect(svg).not.toBeNull();
    expect(svg!.querySelectorAll('rect')).toHaveLength(2);
    expect(svg!.getAttribute('aria-label')).toBe('管线示意：markdown 到 KaTeX');

    // styled HTML block survives the controlled rehype-raw path
    expect(rich.querySelector('.dsh-html-callout')).not.toBeNull();

    // mermaid fence: jsdom mock fails → deterministic code-block fallback
    await waitFor(() => {
      expect(rich.querySelector('[data-slot="ai-bubble-code"]')).not.toBeNull();
    });
    expect(rich.querySelector('[data-slot="ai-bubble-mermaid"]')).toBeNull();
    expect(rich.textContent).toContain('flowchart LR');
  });
});

// M2-WI2 rich-content embeds (table / latex / html / inline-svg / mermaid).
//
// DOMPurify svg-profile round-trips need a spec-compliant DOM; happy-dom's
// parse/serialize mangles svg subtrees, so this suite pins the sanitize boundary
// on jsdom (DOMPurify's reference DOM) — same rationale as
// flux-renderers-content/src/sanitize.test.ts.
// @vitest-environment jsdom

import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { MarkdownContentRenderer } from '../renderers/markdown.js';
import type { ChatMessage } from '../../../engine/types.js';
import type { BubbleContentRendererProps } from '../types.js';

vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    render: vi.fn(),
  },
}));

import mermaid from 'mermaid';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

beforeEach(() => {
  vi.mocked(mermaid.initialize).mockReturnValue(undefined);
});

function makeMessage(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: 'm-rich',
    role: 'assistant',
    content: '',
    createdAt: 0,
    metadata: {},
    ...overrides,
  } as ChatMessage;
}

function makeProps(overrides: Partial<BubbleContentRendererProps> = {}): BubbleContentRendererProps {
  return {
    message: makeMessage(),
    content: '',
    contentIndex: 0,
    ...overrides,
  };
}

function renderContent(content: string) {
  return render(<MarkdownContentRenderer {...makeProps({ message: makeMessage({ content }), content })} />);
}

const INLINE_SVG =
  '<svg class="dsh-inline-svg" width="10" height="10" viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg">'
  + '<rect x="1" y="1" width="8" height="8" fill="#4176e6"/><text x="5" y="5">hi</text></svg>';

describe('MarkdownContentRenderer — rich embed passthrough (M2-WI2)', () => {
  it('renders a GFM table with header and body rows', () => {
    const content = ['前面', '', '| 形态 | 管线 | 状态 |', '| --- | --- | --- |', '| 表格 | remark-gfm | 内置 |', '| 公式 | rehype-katex | 内置 |'].join('\n');
    const { container } = renderContent(content);
    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    expect(table!.querySelectorAll('tr')).toHaveLength(3);
    expect(table!.querySelector('th')?.textContent).toBe('形态');
    expect(table!.textContent).toContain('remark-gfm');
  });

  it('renders inline and block LaTeX into .katex / .katex-display', () => {
    const content = '行内 $O(n \\log n)$ 与块级：\n\n$$\ny = \\frac{a}{b}\n$$';
    const { container } = renderContent(content);
    expect(container.querySelector('.katex')).not.toBeNull();
    expect(container.querySelector('.katex-display')).not.toBeNull();
  });

  it('renders an embedded styled HTML block (rehype-raw path)', () => {
    const content = '前言\n\n<div class="dsh-html-callout" style="padding:8px;border-radius:8px">HTML 卡片</div>\n\n后记';
    const { container } = renderContent(content);
    const callout = container.querySelector('.dsh-html-callout');
    expect(callout).not.toBeNull();
    expect(callout!.textContent).toBe('HTML 卡片');
    expect(container.textContent).toContain('前言');
  });

  it('renders a static inline <svg> (allowSvg pipeline wiring)', () => {
    const { container } = renderContent(`内联示意：\n\n${INLINE_SVG}`);
    const svg = container.querySelector('svg.dsh-inline-svg');
    expect(svg).not.toBeNull();
    expect(svg!.querySelector('rect')).not.toBeNull();
    expect(svg!.querySelector('text')).not.toBeNull();
  });

  it('strips <style> from markdown-source svg even with the svg profile enabled', () => {
    const { container } = renderContent('<svg><style>.a{fill:red}</style><rect width="4" height="4"/></svg>');
    expect(container.querySelector('svg')).not.toBeNull();
    expect(container.querySelector('style')).toBeNull();
    expect(container.querySelector('rect')).not.toBeNull();
  });
});

describe('MarkdownContentRenderer — mermaid fence (M2-WI2)', () => {
  const FENCE = ['以下为架构图：', '', '```mermaid', 'flowchart LR', '  A[编译] --> B[运行时]', '```'].join('\n');

  const MOCK_SVG =
    '<svg class="mmd" width="100" height="50"><style>#mmd-x{font-family:sans-serif}</style>'
    + '<g><rect width="10" height="10"/><foreignObject width="4" height="4"><p>smuggle</p></foreignObject>'
    + '<script>alert(1)</script></g></svg>';

  it('renders a closed mermaid fence as a sanitized diagram block (not a <pre>)', async () => {
    vi.mocked(mermaid.render).mockResolvedValue({ svg: MOCK_SVG } as never);
    const { container } = renderContent(FENCE);
    const block = await waitFor(() => {
      const el = container.querySelector('[data-slot="ai-bubble-mermaid"]');
      expect(el).not.toBeNull();
      return el!;
    });
    // no <pre> wrapper around the diagram
    expect(container.querySelector('[data-slot="ai-bubble-pre"]')).toBeNull();
    // svg output is sanitized on injection: scoped style kept, smuggled payload stripped
    expect(block.querySelector('svg')).not.toBeNull();
    expect(block.querySelector('style')).not.toBeNull();
    expect(block.querySelector('rect')).not.toBeNull();
    expect(block.querySelector('script')).toBeNull();
    expect(block.querySelector('foreignobject')).toBeNull();
    expect(block.innerHTML).not.toContain('alert');
    expect(mermaid.initialize).toHaveBeenCalled();
  });

  it('keeps a mermaid fence as a fallback code block when rendering fails', async () => {
    vi.mocked(mermaid.render).mockRejectedValue(new Error('diagram syntax error'));
    const { container } = renderContent(FENCE);
    await waitFor(() => {
      expect(container.querySelector('[data-slot="ai-bubble-code"]')).not.toBeNull();
    });
    expect(container.querySelector('[data-slot="ai-bubble-mermaid"]')).toBeNull();
    expect(container.querySelector('[data-slot="ai-bubble-code-lang"]')?.textContent).toBe('mermaid');
    expect(container.textContent).toContain('flowchart LR');
  });

  it('keeps the code block fallback when the lazy mermaid chunk itself fails to load', async () => {
    vi.mocked(mermaid.render).mockImplementation(() => {
      throw new Error('chunk load failure');
    });
    const { container } = renderContent(FENCE);
    await waitFor(() => {
      expect(container.querySelector('[data-slot="ai-bubble-code"]')).not.toBeNull();
    });
    expect(container.textContent).toContain('A[编译]');
  });

  it('shows a loading placeholder while the diagram renders', async () => {
    vi.mocked(mermaid.render).mockImplementation(() => new Promise(() => undefined));
    const { container, unmount } = renderContent(FENCE);
    await waitFor(() => {
      expect(container.querySelector('[data-slot="ai-bubble-mermaid"][data-state="loading"]')).not.toBeNull();
    });
    unmount();
  });
});

describe('MarkdownContentRenderer — code regions survive the sanitize round-trip (M2-WI2 fence-verbatim fix)', () => {
  it('renders <, >, & inside a fenced block verbatim (not entity-escaped)', () => {
    const { container } = renderContent('```text\na && b < c > d\n```');
    const code = container.querySelector('[data-slot="ai-bubble-code"]');
    expect(code).not.toBeNull();
    expect(code!.textContent).toContain('a && b < c > d');
    expect(code!.textContent).not.toContain('&amp;');
    expect(code!.textContent).not.toContain('&lt;');
    expect(code!.textContent).not.toContain('&gt;');
  });

  it('renders & inside an inline code span verbatim', () => {
    const { container } = renderContent('run `a &amp; b && c` now');
    const markdown = container.querySelector('[data-slot="ai-bubble-markdown"]');
    expect(markdown!.textContent).toContain('a &amp; b && c');
  });

  it('hands the unescaped diagram source to mermaid.render', async () => {
    const { container } = renderContent('```mermaid\nflowchart LR\n  A --> B\n```');
    await waitFor(() => {
      expect(container.querySelector('[data-slot="ai-bubble-mermaid"]')).not.toBeNull();
    });
    const called = vi.mocked(mermaid.render).mock.calls.at(-1);
    expect(String(called?.[1])).toContain('A --> B');
    expect(String(called?.[1])).not.toContain('--&gt;');
  });
});

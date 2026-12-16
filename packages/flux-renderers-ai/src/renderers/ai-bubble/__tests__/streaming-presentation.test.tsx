import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { initFluxI18n } from '@nop-chaos/flux-i18n';
import { TextShimmer } from '../text-shimmer.js';
import { LoadingContentRenderer } from '../renderers/loading.js';
import { ReasoningContentRenderer, summarizeReasoning } from '../renderers/reasoning.js';
import { MarkdownContentRenderer } from '../renderers/markdown.js';
import type { ChatMessage } from '../../../engine/types.js';

initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });

afterEach(() => {
  cleanup();
});

describe('TextShimmer (M2-WI3, design.md §5)', () => {
  it('renders the real text once and an inert aria-hidden overlay copy when active', () => {
    const { container } = render(<TextShimmer active>Thinking…</TextShimmer>);
    const root = container.querySelector('[data-slot="ai-text-shimmer"]') as HTMLElement;
    expect(root.hasAttribute('data-shimmer')).toBe(true);
    const base = root.querySelector('[data-slot="ai-text-shimmer-base"]') as HTMLElement;
    expect(base.textContent).toBe('Thinking…');
    const overlay = root.querySelector('[data-slot="ai-text-shimmer-overlay"]') as HTMLElement;
    expect(overlay).not.toBeNull();
    // The overlay is decorative: hidden from AT and inert (no focus/selection).
    expect(overlay.getAttribute('aria-hidden')).toBe('true');
    expect(overlay.hasAttribute('inert')).toBe(true);
    expect(overlay.getAttribute('data-slot')).toBe('ai-text-shimmer-overlay');
    // band (mask sweep) wrapping the counter-translated highlight copy
    const copy = overlay.querySelector('[data-slot="ai-text-shimmer-copy"]') as HTMLElement;
    expect(copy).not.toBeNull();
    expect(copy.textContent).toBe('Thinking…');
    expect(overlay.querySelector('[data-slot="ai-text-shimmer-copy-text"]')?.textContent).toBe('Thinking…');
    // The marker: overlay keyed off data-shimmer (mask/animation live in styles.css).
    expect(root.querySelector('[data-shimmer] [data-slot="ai-text-shimmer-overlay"]')).not.toBeNull();
  });

  it('renders plain static text (no overlay, no data-shimmer) when inactive', () => {
    const { container } = render(<TextShimmer>Thinking…</TextShimmer>);
    const root = container.querySelector('[data-slot="ai-text-shimmer"]') as HTMLElement;
    expect(root.hasAttribute('data-shimmer')).toBe(false);
    expect(container.querySelector('[data-slot="ai-text-shimmer-overlay"]')).toBeNull();
    expect(root.textContent).toBe('Thinking…');
  });

  it('keeps a reduced-motion branch in the stylesheet (static assertions only, no computed maskImage)', async () => {
    // happy-dom cannot compute mask-image; assert the CSS contract textually:
    // the reduce-motion block disables the sweep on both animated layers.
    const fs = await import('node:fs');
    const path = await import('node:path');
    const css = fs.readFileSync(path.join(process.cwd(), 'src/styles.css'), 'utf-8');
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?ai-text-shimmer-overlay/);
    // Upstream geometry: 105deg band, 1.5s / steps(48, end), band off-screen
    // for the last third (travel completes at 66.6667%).
    expect(css).toContain('flux-ai-shimmer-sweep');
    expect(css).toContain('flux-ai-shimmer-highlight');
    expect(css).toContain('1.5s');
    expect(css).toContain('steps(48, end)');
    expect(css).toContain('105deg');
    expect(css).toContain('66.6667%');
    // Scoped to the owning renderer root (bare-slot scanner contract).
    expect(css).toMatch(/\.nop-ai-bubble \[data-slot='ai-text-shimmer'\]/);
  });

  it('is used for the loading label (running-state label site)', () => {
    const message = { id: 'm', role: 'assistant', content: '' } as unknown as ChatMessage;
    const { container } = render(
      <LoadingContentRenderer message={message} content="" contentIndex={0} />,
    );
    const shimmer = container.querySelector('[data-slot="ai-bubble-loading"] [data-slot="ai-text-shimmer"]');
    expect(shimmer).not.toBeNull();
    expect(shimmer?.hasAttribute('data-shimmer')).toBe(true);
  });
});

describe('reasoning streaming presentation (M2-WI3)', () => {
  function msg(reasoning: string, extra: Partial<ChatMessage> = {}): ChatMessage {
    return { id: 'r1', role: 'assistant', content: '', reasoning_content: reasoning, ...extra } as ChatMessage;
  }

  it('shimmers the streaming label, sourced from the streaming prop even when message.loading is cleared', () => {
    // Block path: the engine cleared `message.loading` at the first chunk, so
    // only the threaded prop keeps the streaming presentation alive.
    const message = msg('step one', { loading: false });
    const { container } = render(
      <ReasoningContentRenderer message={message} content="" contentIndex={-1} streaming />,
    );
    const shimmer = container.querySelector('[data-slot="ai-bubble-reasoning"] [data-slot="ai-text-shimmer"]');
    expect(shimmer).not.toBeNull();
    expect(shimmer?.hasAttribute('data-shimmer')).toBe(true);
  });

  it('falls back to message.loading when no streaming prop is threaded', () => {
    const message = msg('step one', { loading: true });
    const { container } = render(<ReasoningContentRenderer message={message} content="" contentIndex={-1} />);
    const shimmer = container.querySelector('[data-slot="ai-text-shimmer"]');
    expect(shimmer?.hasAttribute('data-shimmer')).toBe(true);
    // No summary cell while the shimmer label is showing.
    expect(container.querySelector('[data-slot="ai-bubble-reasoning-summary"]')).toBeNull();
  });

  it('settled reasoning renders no shimmer and the first-line summary', () => {
    const message = msg('first line\nsecond line\n\nanother paragraph');
    const { container } = render(
      <ReasoningContentRenderer message={message} content="" contentIndex={-1} streaming={false} />,
    );
    expect(container.querySelector('[data-slot="ai-text-shimmer"]')).toBeNull();
    const summary = container.querySelector('[data-slot="ai-bubble-reasoning-summary"]') as HTMLElement;
    expect(summary.textContent).toBe('first line');
  });

  it('summary advances only at paragraph boundaries while streaming', () => {
    // One completed paragraph + an in-flight second paragraph: the summary is
    // the first line of the last COMPLETED paragraph, so a growing final
    // paragraph never leaks into it.
    expect(summarizeReasoning('Para A line.\n\nPara B still growing', true)).toBe('Para A line.');
    expect(summarizeReasoning('Para A line.\n\nPara B still gro', true)).toBe('Para A line.');
    expect(summarizeReasoning('Para A line.\n\nPara B still', true)).toBe('Para A line.');
    // A new paragraph boundary (double newline) advances the summary.
    expect(summarizeReasoning('Para A line.\n\nPara B line.\n\nPara C in flight', true)).toBe('Para B line.');
    // Settled: first line of the whole text.
    expect(summarizeReasoning('Para A line.\n\nPara B line.\n\nPara C in flight', false)).toBe('Para A line.');
  });

  it('carries the right-edge fade marker on the summary cell (class/attribute assertion only)', () => {
    const message = msg('first line\nsecond line');
    const { container } = render(
      <ReasoningContentRenderer message={message} content="" contentIndex={-1} streaming={false} />,
    );
    const summary = container.querySelector('[data-slot="ai-bubble-reasoning-summary"]') as HTMLElement;
    // Layout + fade class only — happy-dom has no mask-image computed style,
    // so the fade itself is a styles.css rule on this class, not an assertion.
    expect(summary.className).toContain('truncate');
    expect(summary.className).toContain('flux-ai-reasoning-summary-fade');
  });
});

describe('markdown renderer cursor removal (M2-WI3)', () => {
  it('renders no cursor element and no ▍ glyph while streaming', () => {
    const message = { id: 'm', role: 'assistant', content: 'body' } as unknown as ChatMessage;
    const { container } = render(
      <MarkdownContentRenderer message={message} content="body" contentIndex={0} streaming />,
    );
    expect(container.querySelector('[data-slot="ai-bubble-cursor"]')).toBeNull();
    expect(container.textContent).not.toContain('▍');
  });
});

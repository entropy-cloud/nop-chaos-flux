import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, fireEvent, act } from '@testing-library/react';
import type { ComponentType } from 'react';
import { initFluxI18n } from '@nop-chaos/flux-i18n';
import { createMockRendererProps } from '../../test-support.js';
import { AiFeedbackRenderer } from '../ai-feedback.js';
import type { ChatMessage } from '../../engine/types.js';
import type { AiFeedbackSchema } from '../../schemas.js';

initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });

afterEach(() => {
  cleanup();
});

const Feedback = AiFeedbackRenderer as unknown as ComponentType<Record<string, unknown>>;

const MESSAGE = { id: 'm1', role: 'assistant', content: 'hello' };

function makeProps(overrides?: Partial<ReturnType<typeof createMockRendererProps<AiFeedbackSchema>>>) {
  return createMockRendererProps<AiFeedbackSchema>({
    schema: { type: 'ai-feedback' },
    ...overrides,
  });
}

describe('ai-feedback — local echo (value ownership, dim 3)', () => {
  it('like toggles data-active presence locally and clears on second click', () => {
    const onAction = vi.fn();
    const props = makeProps({
      props: {
        type: 'ai-feedback',
        actions: ['like', 'dislike'],
        message: MESSAGE as never,
      },
      events: { onAction },
    });
    const { container } = render(<Feedback {...props} />);
    const like = container.querySelector('[data-slot="ai-feedback-like"]') as HTMLElement;

    // Not active initially (presence-only attribute, no ="false").
    expect(like.hasAttribute('data-active')).toBe(false);

    fireEvent.click(like);
    expect(like.getAttribute('data-active')).toBe(''); // presence-only
    expect(onAction).toHaveBeenCalledTimes(1);

    // Second click clears the echo (toggle off) and fires again.
    fireEvent.click(like);
    expect(like.hasAttribute('data-active')).toBe(false);
    expect(onAction).toHaveBeenCalledTimes(2);
  });

  it('dislike and like are mutually exclusive echo states', () => {
    const props = makeProps({
      props: {
        type: 'ai-feedback',
        actions: ['like', 'dislike'],
        message: MESSAGE as never,
      },
      events: { onAction: vi.fn() },
    });
    const { container } = render(<Feedback {...props} />);
    const like = container.querySelector('[data-slot="ai-feedback-like"]') as HTMLElement;
    const dislike = container.querySelector('[data-slot="ai-feedback-dislike"]') as HTMLElement;

    fireEvent.click(like);
    expect(like.hasAttribute('data-active')).toBe(true);
    expect(dislike.hasAttribute('data-active')).toBe(false);

    fireEvent.click(dislike);
    expect(dislike.hasAttribute('data-active')).toBe(true);
    expect(like.hasAttribute('data-active')).toBe(false);
  });
});

describe('ai-feedback — event dispatch payload + ctx (dim 7)', () => {
  it('like fires onAction with the full payload and dispatch ctx (CX-10 family)', () => {
    const onAction = vi.fn();
    const props = makeProps({
      props: { type: 'ai-feedback', actions: ['like'], message: MESSAGE as never },
      events: { onAction },
    });
    const { container } = render(<Feedback {...props} />);
    fireEvent.click(container.querySelector('[data-slot="ai-feedback-like"]')!);

    expect(onAction).toHaveBeenCalledTimes(1);
    const [payload, ctx] = onAction.mock.calls[0] as unknown[];
    // Full payload shape: type + action + message (message identity preserved).
    expect(payload).toEqual({ type: 'ai:feedback-action', action: 'like', message: MESSAGE });
    // Dispatch ctx: evaluationBindings expose the payload keys so action-args
    // templates can resolve `${action}` / `${message.id}`.
    expect(ctx).toMatchObject({
      event: payload,
      evaluationBindings: expect.objectContaining({ action: 'like', message: MESSAGE }),
    });
  });

  it('sources fires onAction with action: sources', () => {
    const onAction = vi.fn();
    const props = makeProps({
      props: { type: 'ai-feedback', actions: ['sources'], message: MESSAGE as never },
      events: { onAction },
    });
    const { container } = render(<Feedback {...props} />);
    fireEvent.click(container.querySelector('[data-slot="ai-feedback-sources"]')!);
    const [payload] = onAction.mock.calls[0] as unknown[];
    expect(payload).toMatchObject({ type: 'ai:feedback-action', action: 'sources', message: MESSAGE });
  });

  it('copy fires onAction with action: copy and the message', () => {
    const onAction = vi.fn();
    const props = makeProps({
      props: { type: 'ai-feedback', actions: ['copy'], message: MESSAGE as never },
      events: { onAction },
    });
    const { container } = render(<Feedback {...props} />);
    fireEvent.click(container.querySelector('[data-slot="ai-feedback-copy"]')!);
    const [payload] = onAction.mock.calls[0] as unknown[];
    expect(payload).toMatchObject({ type: 'ai:feedback-action', action: 'copy', message: MESSAGE });
  });
});

describe('ai-feedback — copy reset timer cleanup (2-20)', () => {
  it('clears the copied-reset timer on unmount so no setState fires after unmount', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');

    try {
      const props = makeProps({
        props: { type: 'ai-feedback', actions: ['copy'], message: MESSAGE as never },
        events: { onAction: vi.fn() },
      });
      const { container, unmount } = render(<Feedback {...props} />);
      const copyBtn = container.querySelector('[data-slot="ai-feedback-copy"]') as HTMLElement;

      fireEvent.click(copyBtn);
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(copyBtn.textContent).toBe('Copied');

      // Unmount must clear the pending 1500ms reset timer.
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      // Advancing past the reset window after unmount must not throw.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
    } finally {
      clearTimeoutSpy.mockRestore();
      vi.useRealTimers();
    }
  });
});

// ============================================================================
// open-audit P2-7 (plan 2026-08-10-1606-2): the host could not express "no
// action bar" — `normalizeActions` treated an empty array as "use defaults",
// so `actions: []` still rendered copy/refresh. Decision (方案 A): an
// EXPLICIT `actions: []` renders an empty action area; only an ABSENT value
// falls back to the default action set.
// ============================================================================

describe('ai-feedback — R2-F2 family (2026-08-11): missing clipboard API is a failure, not a false "Copied"', () => {
  it('copy with no navigator.clipboard API keeps the button in its pre-copy state', async () => {
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    try {
      const props = makeProps({
        props: { type: 'ai-feedback', actions: ['copy'], message: MESSAGE as never },
        events: { onAction: vi.fn() },
      });
      const { container } = render(<Feedback {...props} />);
      const copyBtn = container.querySelector('[data-slot="ai-feedback-copy"]') as HTMLElement;

      fireEvent.click(copyBtn);
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(copyBtn.textContent).not.toBe('Copied');
    } finally {
      Object.defineProperty(navigator, 'clipboard', {
        value: originalClipboard,
        configurable: true,
      });
    }
  });

  it('copy with a clipboard that lacks writeText keeps the button in its pre-copy state', async () => {
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, 'clipboard', { value: {}, configurable: true });
    try {
      const props = makeProps({
        props: { type: 'ai-feedback', actions: ['copy'], message: MESSAGE as never },
        events: { onAction: vi.fn() },
      });
      const { container } = render(<Feedback {...props} />);
      const copyBtn = container.querySelector('[data-slot="ai-feedback-copy"]') as HTMLElement;

      fireEvent.click(copyBtn);
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(copyBtn.textContent).not.toBe('Copied');
    } finally {
      Object.defineProperty(navigator, 'clipboard', {
        value: originalClipboard,
        configurable: true,
      });
    }
  });
});

describe('ai-feedback — open-audit P2-7 explicit no-action-bar', () => {
  it('actions: [] renders the root with zero buttons (no default fallback)', () => {
    const props = makeProps({
      props: { type: 'ai-feedback', actions: [], message: MESSAGE as never },
      events: { onAction: vi.fn() },
    });
    const { container } = render(<Feedback {...props} />);
    const root = container.querySelector('[data-slot="ai-feedback"]') as HTMLElement;
    expect(root).not.toBeNull();
    // The action area is EMPTY — no copy/refresh defaults leak in.
    expect(root.querySelectorAll('button').length).toBe(0);
  });

  it('absent actions still render the default action set (zero regression)', () => {
    const props = makeProps({
      props: { type: 'ai-feedback', message: MESSAGE as never },
      events: { onAction: vi.fn() },
    });
    const { container } = render(<Feedback {...props} />);
    const root = container.querySelector('[data-slot="ai-feedback"]') as HTMLElement;
    expect(root.querySelector('[data-slot="ai-feedback-copy"]')).not.toBeNull();
    expect(root.querySelector('[data-slot="ai-feedback-refresh"]')).not.toBeNull();
  });

  it('an explicitly filtered-to-empty actions list also renders no bar', () => {
    const props = makeProps({
      props: { type: 'ai-feedback', actions: ['unknown-action'], message: MESSAGE as never },
      events: { onAction: vi.fn() },
    });
    const { container } = render(<Feedback {...props} />);
    const root = container.querySelector('[data-slot="ai-feedback"]') as HTMLElement;
    expect(root.querySelectorAll('button').length).toBe(0);
  });
});

// ============================================================================
// D4 (plan 2026-08-24-2317-1): real side effects — like/dislike write
// `message.metadata.feedback` (+ aria-pressed mirror alongside data-active);
// sources opens a Popover listing `message.metadata.sources` (empty-state
// hint when absent).
// ============================================================================

// ============================================================================
// P2-3 (2026-08-24 open-audit, plan 2026-08-25-0440-1): mount-time seeding —
// a message whose metadata already carries a D4-persisted vote must render
// in that voted state initially, so virtual-list recycling / branch-switch
// remounts keep the visual state in sync with the persisted metadata.
// ============================================================================

describe('ai-feedback — P2-3 mount seeding from message.metadata.feedback', () => {
  it('metadata.feedback "like" renders the like button active on mount', () => {
    const message: ChatMessage = {
      id: 'm-seed-like',
      role: 'assistant',
      content: 'hello',
      metadata: { feedback: 'like' },
    };
    const props = makeProps({
      props: { type: 'ai-feedback', actions: ['like', 'dislike'], message: message as never },
      events: { onAction: vi.fn() },
    });
    const { container } = render(<Feedback {...props} />);
    const like = container.querySelector('[data-slot="ai-feedback-like"]') as HTMLElement;
    const dislike = container.querySelector('[data-slot="ai-feedback-dislike"]') as HTMLElement;

    expect(like.getAttribute('data-active')).toBe('');
    expect(like.getAttribute('aria-pressed')).toBe('true');
    expect(dislike.hasAttribute('data-active')).toBe(false);
    expect(dislike.getAttribute('aria-pressed')).toBe('false');
  });

  it('metadata.feedback "dislike" renders the dislike button active on mount (symmetric)', () => {
    const message: ChatMessage = {
      id: 'm-seed-dislike',
      role: 'assistant',
      content: 'hello',
      metadata: { feedback: 'dislike' },
    };
    const props = makeProps({
      props: { type: 'ai-feedback', actions: ['like', 'dislike'], message: message as never },
      events: { onAction: vi.fn() },
    });
    const { container } = render(<Feedback {...props} />);
    const like = container.querySelector('[data-slot="ai-feedback-like"]') as HTMLElement;
    const dislike = container.querySelector('[data-slot="ai-feedback-dislike"]') as HTMLElement;

    expect(dislike.getAttribute('data-active')).toBe('');
    expect(dislike.getAttribute('aria-pressed')).toBe('true');
    expect(like.hasAttribute('data-active')).toBe(false);
    expect(like.getAttribute('aria-pressed')).toBe('false');
  });

  it('no metadata renders with no initial vote (zero regression)', () => {
    const message: ChatMessage = { id: 'm-seed-none', role: 'assistant', content: 'hello' };
    const props = makeProps({
      props: { type: 'ai-feedback', actions: ['like', 'dislike'], message: message as never },
      events: { onAction: vi.fn() },
    });
    const { container } = render(<Feedback {...props} />);
    const like = container.querySelector('[data-slot="ai-feedback-like"]') as HTMLElement;
    const dislike = container.querySelector('[data-slot="ai-feedback-dislike"]') as HTMLElement;

    expect(like.hasAttribute('data-active')).toBe(false);
    expect(dislike.hasAttribute('data-active')).toBe(false);
  });
});

describe('ai-feedback — D4 metadata write + sources Popover', () => {
  it('like toggle writes message.metadata.feedback and mirrors aria-pressed + data-active', () => {
    const message: ChatMessage = { id: 'm-d4-like', role: 'assistant', content: 'hello' };
    const props = makeProps({
      props: { type: 'ai-feedback', actions: ['like', 'dislike'], message: message as never },
      events: { onAction: vi.fn() },
    });
    const { container } = render(<Feedback {...props} />);
    const like = container.querySelector('[data-slot="ai-feedback-like"]') as HTMLElement;

    expect(like.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(like);
    expect(like.getAttribute('aria-pressed')).toBe('true');
    expect(like.getAttribute('data-active')).toBe('');
    expect(message.metadata?.feedback).toBe('like');

    // Un-vote clears the metadata write.
    fireEvent.click(like);
    expect(like.getAttribute('aria-pressed')).toBe('false');
    expect(like.hasAttribute('data-active')).toBe(false);
    expect(message.metadata?.feedback).toBeUndefined();
  });

  it('dislike writes metadata.feedback="dislike" and clears a prior like (mutual exclusivity)', () => {
    const message: ChatMessage = { id: 'm-d4-dislike', role: 'assistant', content: 'hello' };
    const props = makeProps({
      props: { type: 'ai-feedback', actions: ['like', 'dislike'], message: message as never },
      events: { onAction: vi.fn() },
    });
    const { container } = render(<Feedback {...props} />);
    const like = container.querySelector('[data-slot="ai-feedback-like"]') as HTMLElement;
    const dislike = container.querySelector('[data-slot="ai-feedback-dislike"]') as HTMLElement;

    fireEvent.click(like);
    expect(message.metadata?.feedback).toBe('like');
    fireEvent.click(dislike);
    expect(dislike.getAttribute('aria-pressed')).toBe('true');
    expect(like.getAttribute('aria-pressed')).toBe('false');
    expect(message.metadata?.feedback).toBe('dislike');
  });

  it('sources opens a Popover listing message.metadata.sources entries', async () => {
    const message: ChatMessage = {
      id: 'm-d4-sources',
      role: 'assistant',
      content: 'hello',
      metadata: {
        sources: [
          { label: 'design.md', url: 'https://example.com/design' },
          { label: 'renderers.md', url: 'https://example.com/renderers' },
        ],
      },
    };
    const props = makeProps({
      props: { type: 'ai-feedback', actions: ['sources'], message: message as never },
      events: { onAction: vi.fn() },
    });
    const { container } = render(<Feedback {...props} />);
    fireEvent.click(container.querySelector('[data-slot="ai-feedback-sources"]')!);
    await act(async () => {
      await Promise.resolve();
    });
    const items = document.querySelectorAll('[data-slot="ai-feedback-source-item"]');
    expect(items.length).toBe(2);
    expect(items[0]!.textContent).toContain('design.md');
    expect(items[1]!.textContent).toContain('renderers.md');
    // The link surfaces the source url.
    const link = items[0]!.querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://example.com/design');
  });

  it('sources with no metadata.sources shows the empty-state hint (no throw)', async () => {
    const message: ChatMessage = { id: 'm-d4-sources-empty', role: 'assistant', content: 'hello' };
    const props = makeProps({
      props: { type: 'ai-feedback', actions: ['sources'], message: message as never },
      events: { onAction: vi.fn() },
    });
    const { container } = render(<Feedback {...props} />);
    fireEvent.click(container.querySelector('[data-slot="ai-feedback-sources"]')!);
    await act(async () => {
      await Promise.resolve();
    });
    const empty = document.querySelector('[data-slot="ai-feedback-sources-empty"]');
    expect(empty).not.toBeNull();
    expect(empty?.textContent).toBe('No source available.');
  });

  it('blocks unsafe source URLs (javascript:, data:, vbscript:, whitespace/control-char obfuscated)', async () => {
    const message: ChatMessage = {
      id: 'm-unsafe-sources',
      role: 'assistant',
      content: 'hello',
      metadata: {
        sources: [
          { label: 'JS', url: 'javascript:alert(1)' },
          { label: 'WS JS', url: ' \t\njavascript:alert(2)' },
          { label: 'Tab JS', url: 'java\tscript:alert(3)' },
          { label: 'Ctrl JS', url: '\x01javascript:alert(4)' },
          { label: 'Data HTML', url: 'data:text/html,<script>alert(5)</script>' },
          { label: 'WS Data', url: ' data:text/html,foo' },
          { label: 'VBScript', url: 'vbscript:msgbox(1)' },
          { label: 'Safe HTTPS', url: 'https://example.com/safe' },
          { label: 'Safe Relative', url: '/docs/guide' },
        ],
      },
    };
    const props = makeProps({
      props: { type: 'ai-feedback', actions: ['sources'], message: message as never },
      events: { onAction: vi.fn() },
    });
    const { container } = render(<Feedback {...props} />);
    fireEvent.click(container.querySelector('[data-slot="ai-feedback-sources"]')!);
    await act(async () => {
      await Promise.resolve();
    });
    const items = Array.from(document.querySelectorAll('[data-slot="ai-feedback-source-item"]'));
    expect(items.length).toBe(9);
    for (let i = 0; i < 7; i += 1) {
      expect(items[i]!.querySelector('a')).toBeNull();
    }
    expect(items[7]!.querySelector('a')?.getAttribute('href')).toBe('https://example.com/safe');
    expect(items[8]!.querySelector('a')?.getAttribute('href')).toBe('/docs/guide');
  });
});

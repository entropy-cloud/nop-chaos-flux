/**
 * M3-WI3 (DSH parity D-P3): loading 时长时钟 pin — the loading content
 * renderer mounts a client-side seconds clock (「用时 N 秒」) that ticks with
 * fake timers and unmounts with the loading state (pure presentation; no
 * engine elapsed contract).
 */

import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { initFluxI18n, resetFluxI18n } from '@nop-chaos/flux-i18n';
import type { ChatMessage } from '../../../engine/types.js';
import type { BubbleContentRendererProps } from '../types.js';
import { LoadingContentRenderer } from '../renderers/loading.js';

resetFluxI18n();
initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

function makeProps(): BubbleContentRendererProps {
  return {
    message: { id: 'm-1', role: 'assistant', content: '', metadata: {} } as ChatMessage,
    content: '',
    contentIndex: 0,
  };
}

describe('LoadingContentRenderer — elapsed clock (M3-WI3)', () => {
  it('renders the clock starting at 用时 0 秒 (en: after 0s)', () => {
    const { container } = render(<LoadingContentRenderer {...makeProps()} />);
    const clock = container.querySelector('[data-slot="ai-bubble-loading-elapsed"]');
    expect(clock).not.toBeNull();
    expect(clock!.textContent).toContain('0');
  });

  it('ticks one second per interval', () => {
    const { container } = render(<LoadingContentRenderer {...makeProps()} />);
    act(() => {
      vi.advanceTimersByTime(3100);
    });
    const clock = container.querySelector('[data-slot="ai-bubble-loading-elapsed"]');
    expect(clock!.textContent).toContain('3');
  });

  it('unmounts with the loading state (interval cleared — no post-unmount ticks)', () => {
    const { container, unmount } = render(<LoadingContentRenderer {...makeProps()} />);
    expect(container.querySelector('[data-slot="ai-bubble-loading-elapsed"]')).not.toBeNull();
    unmount();
    // No leaked interval: advancing timers after unmount must not throw or
    // schedule React updates (act warnings would fail the run).
    vi.advanceTimersByTime(5000);
  });
});

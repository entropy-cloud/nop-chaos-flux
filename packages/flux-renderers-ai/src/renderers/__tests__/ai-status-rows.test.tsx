/**
 * M2-WI4 Phase 2 单测：状态行族（turn-error / max-tokens）与
 * `data-inherited-history` 分隔行（design.md §4）。
 */

import { afterEach, describe, it, expect } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { initFluxI18n } from '@nop-chaos/flux-i18n';
import { AiChatProvider, type AiChatContextValue } from '../../adapters/ai-chat-context.js';
import { AiMessageListView } from '../ai-message-list.js';
import { DataPartContentRenderer } from '../ai-bubble/renderers/data-part.js';
import type { ChatMessage, MessageEngine } from '../../engine/types.js';

initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });

afterEach(() => {
  cleanup();
});

/** Engine stub — AiMessageListView only calls getState/subscribe optionally. */
const stubEngine = {
  getState: () => ({ messages: [], requestState: 'idle', isProcessing: false }),
  subscribe: () => () => undefined,
} as unknown as MessageEngine;

const userMessage: ChatMessage = {
  id: 'm1',
  role: 'user',
  content: 'hello',
};

const assistantMessage = (finishReason?: string): ChatMessage => ({
  id: 'm2',
  role: 'assistant',
  content: 'done',
  metadata: finishReason ? { finishReason } : undefined,
});

function chatContext(overrides: Partial<AiChatContextValue> = {}): AiChatContextValue {
  return {
    engine: stubEngine,
    messages: [userMessage],
    requestState: 'idle',
    isProcessing: false,
    sendMessage: async () => undefined,
    abortRequest: async () => undefined,
    ...overrides,
  };
}

describe('M2-WI4 — turn-error status row', () => {
  it('renders when the context projects a normalized lastError on an error turn', () => {
    const { container } = render(
      <AiChatProvider
        value={chatContext({
          messages: [userMessage, assistantMessage()],
          requestState: 'error',
          lastError: { message: 'boom', code: 'E4' },
        })}
      >
        <AiMessageListView />
      </AiChatProvider>,
    );
    const row = container.querySelector('[data-slot="ai-status-turn-error"]');
    expect(row).not.toBeNull();
    expect(row!.textContent).toContain('boom');
    expect(row!.textContent).toContain('E4');
  });

  it('clears when the engine clears lastError (next turn projection)', () => {
    const { container, rerender } = render(
      <AiChatProvider
        value={chatContext({
          messages: [userMessage, assistantMessage()],
          requestState: 'error',
          lastError: { message: 'boom' },
        })}
      >
        <AiMessageListView />
      </AiChatProvider>,
    );
    expect(container.querySelector('[data-slot="ai-status-turn-error"]')).not.toBeNull();
    // Next turn: engine cleared lastError → row gone.
    rerender(
      <AiChatProvider value={chatContext({ requestState: 'idle' })}>
        <AiMessageListView />
      </AiChatProvider>,
    );
    expect(container.querySelector('[data-slot="ai-status-turn-error"]')).toBeNull();
  });

  it('absent on non-error turns even if a stale lastError existed', () => {
    const { container } = render(
      <AiChatProvider value={chatContext({ requestState: 'completed' })}>
        <AiMessageListView />
      </AiChatProvider>,
    );
    expect(container.querySelector('[data-slot="ai-status-turn-error"]')).toBeNull();
  });

  it('M3-WI3: two-line form — bold red title + secondary message line', () => {
    const { container } = render(
      <AiChatProvider
        value={chatContext({
          messages: [userMessage, assistantMessage()],
          requestState: 'error',
          lastError: { message: 'boom', code: 'E4' },
        })}
      >
        <AiMessageListView />
      </AiChatProvider>,
    );
    const title = container.querySelector('[data-slot="ai-status-turn-error-title"]');
    const message = container.querySelector('[data-slot="ai-status-turn-error-message"]');
    expect(title).not.toBeNull();
    expect(title!.className).toContain('font-semibold');
    expect(title!.className).toContain('text-destructive');
    expect(message!.textContent).toBe('boom');
    expect(message!.className).toContain('text-muted-foreground');
  });
});

describe('M2-WI4 — max-tokens status row', () => {
  it('renders when the last assistant carries finishReason length', () => {
    const { container } = render(
      <AiChatProvider value={chatContext({ messages: [userMessage, assistantMessage('length')] })}>
        <AiMessageListView />
      </AiChatProvider>,
    );
    expect(container.querySelector('[data-slot="ai-status-max-tokens"]')).not.toBeNull();
  });

  it('absent for other finishReasons', () => {
    const { container } = render(
      <AiChatProvider value={chatContext({ messages: [userMessage, assistantMessage('stop')] })}>
        <AiMessageListView />
      </AiChatProvider>,
    );
    expect(container.querySelector('[data-slot="ai-status-max-tokens"]')).toBeNull();
  });

  it('M3-WI3: two-line form — amber bold title + muted hint line', () => {
    const { container } = render(
      <AiChatProvider value={chatContext({ messages: [userMessage, assistantMessage('length')] })}>
        <AiMessageListView />
      </AiChatProvider>,
    );
    const title = container.querySelector('[data-slot="ai-status-max-tokens-title"]');
    const hint = container.querySelector('[data-slot="ai-status-max-tokens-hint"]');
    expect(title).not.toBeNull();
    expect(title!.className).toContain('font-semibold');
    expect(title!.className).toContain('text-warning');
    expect(hint).not.toBeNull();
    expect(hint!.className).toContain('text-muted-foreground');
    expect(hint!.textContent!.length).toBeGreaterThan(0);
  });
});

describe('M2-WI4 — data-inherited-history divider', () => {
  it('data-part renderer turns the part into a divider row instead of a JSON preview', () => {
    const { container } = render(
      <DataPartContentRenderer
        message={userMessage}
        content={{ type: 'data-inherited-history', data: { from: 'earlier-session' } }}
        contentIndex={0}
      />,
    );
    const divider = container.querySelector('[data-slot="ai-bubble-inherited-history"]');
    expect(divider).not.toBeNull();
    expect(divider!.getAttribute('role')).toBe('separator');
    expect(container.querySelector('[data-slot="ai-bubble-data-part"]')).toBeNull();
  });

  it('other data parts keep the JSON preview (no shadowing)', () => {
    const { container } = render(
      <DataPartContentRenderer
        message={userMessage}
        content={{ type: 'data-sources', data: [{ title: 'x' }] }}
        contentIndex={0}
      />,
    );
    expect(container.querySelector('[data-slot="ai-bubble-inherited-history"]')).toBeNull();
    expect(container.querySelector('[data-slot="ai-bubble-data-part"]')).not.toBeNull();
  });
});

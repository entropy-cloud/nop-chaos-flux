import { afterEach, describe, expect, it } from 'vitest';
import { useState, useEffect } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { initFluxI18n } from '@nop-chaos/flux-i18n';
import { AiChatProvider } from '../../adapters/ai-chat-context.js';
import { AiMessageListView } from '../ai-message-list.js';
import { AiBubbleView } from '../ai-bubble/index.js';
import { createMessageEngine } from '../../engine/create-engine.js';
import type {
  AiConnectorChunk,
  AiConnectorRequest,
  MessageEngine,
  MessageEngineState,
} from '../../engine/types.js';

initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });

afterEach(() => {
  cleanup();
});

/** Live list harness — same shape `useMessage` → `useEngineView` feeds production. */
function LiveList({ engine }: { engine: MessageEngine }) {
  const [state, setState] = useState<MessageEngineState>(() => engine.getState());
  useEffect(
    () =>
      engine.subscribe((snap: MessageEngineState) => {
        // A bare `setState(engine.getState())` is NOT reliable here: the
        // engine's snapshot carries the LIVE `messages` array in some commit
        // shapes, and React's bail-out ("same value") then swallows the stop
        // stamp (observed: the naive harness renders no badge). Clone the rows
        // so every committed notification is a real update.
        setState({ ...snap, messages: snap.messages.map((m) => ({ ...m })) });
      }),
    [engine],
  );
  return (
    <AiChatProvider
      value={{
        engine,
        messages: state.messages,
        requestState: state.requestState,
        processingState: state.processingState,
        isProcessing: state.isProcessing,
        sendMessage: (content) => engine.sendMessage(content),
        abortRequest: () => engine.abort(),
      }}
    >
      <AiMessageListView autoScroll={false} />
    </AiChatProvider>
  );
}

describe('stopped presentation (M2-WI3, design.md §2 呈现半)', () => {
  it('partial-before-abort: bubble badge appears AND the list note is suppressed', async () => {
    // Gate the stream after one chunk so abort lands on a NON-vacuous residue:
    // `finalizeAbortedRound` stamps finishReason='stopped' and commits it (the
    // zero-chunk case drops the residue and keeps the list note as fallback —
    // pinned unchanged in ai-message-list-error-banner.test.tsx).
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const engine = createMessageEngine({
      connector: {
        async stream(request: AiConnectorRequest) {
          void request;
          async function* gen(): AsyncGenerator<AiConnectorChunk> {
            yield { delta: { content: 'partial answer' } };
            await gate;
            yield { delta: { content: ' never arrives' } };
          }
          return gen();
        },
      },
    });
    const { container } = render(<LiveList engine={engine} />);

    const turn = engine.sendMessage('hi');
    // let the first chunk land so the residue is non-vacuous
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    await act(async () => {
      await engine.abort();
    });
    release();
    await turn;
    // The final commit (stop stamp) is notified inside the turn; flush it
    // through React before asserting the rendered bubble.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    const state = engine.getState();
    expect(state.requestState).toBe('aborted');
    const last = state.messages.at(-1);
    expect(last?.role).toBe('assistant');
    expect(last?.metadata?.finishReason).toBe('stopped');

    // Bubble-level presentation: data-stopped + the noun badge.
    const bubble = container.querySelector('[data-slot="ai-bubble"][data-role="assistant"]') as HTMLElement;
    expect(bubble.hasAttribute('data-stopped')).toBe(true);
    const badge = container.querySelector('[data-slot="ai-bubble-stopped"]') as HTMLElement;
    expect(badge).not.toBeNull();
    expect(badge.textContent).toBe('Stopped');

    // List-level fallback note is mutually excluded with the badge.
    expect(container.querySelector('[data-slot="ai-message-list-aborted"]')).toBeNull();
  });

  it('normal completion carries neither data-stopped nor the badge', () => {
    const message = {
      id: 'm',
      role: 'assistant',
      content: 'done',
      metadata: { finishReason: 'stop' },
    } as never;
    const { container } = render(<AiBubbleView message={message} />);
    const bubble = container.querySelector('[data-slot="ai-bubble"]') as HTMLElement;
    expect(bubble.hasAttribute('data-stopped')).toBe(false);
    expect(container.querySelector('[data-slot="ai-bubble-stopped"]')).toBeNull();
  });
});

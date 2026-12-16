import { afterEach, describe, it, expect } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { ComponentType } from 'react';
import { AiBubbleRenderer, AiBubbleView } from '../ai-bubble/index.js';
import { createMockRendererProps } from '../../test-support.js';
import { AiChatProvider } from '../../adapters/ai-chat-context.js';
import { AiMessageListView } from '../ai-message-list.js';
import type { ChatMessage, ChatMessageContentPart } from '../../engine/types.js';

afterEach(() => {
  cleanup();
});

// M2-WI2: the assistant main path renders from `projectAssistantBlocks` in
// the honest block order [reasoning?] → [text] → [tool-call×N] (+ data parts
// by array order). These pins hold even though the shipped churn tests
// (ai-tool-call-hitl / ai-tool-call-result / ai-bubble-hitl) pass unchanged —
// they guard the ORDER and the data-part passthrough, which the older pins
// never asserted.

function bubbleChildren(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('[data-slot="ai-bubble-content"] > *'))
    .map((el) => el.getAttribute('data-slot') ?? '')
    .filter((slot) => slot.startsWith('ai-bubble-'));
}

describe('ai-bubble block-projection rendering (M2-WI2)', () => {
  it('renders reasoning → text → tools in block order for a settled assistant message', () => {
    const message: ChatMessage = {
      id: 'm1',
      role: 'assistant',
      content: 'Answer text',
      reasoning_content: 'trace',
      tool_calls: [
        { index: 0, id: 'call_1', type: 'function', function: { name: 'get_weather', arguments: '{}' } },
      ],
    };
    const { container } = render(<AiBubbleView message={message} />);
    expect(bubbleChildren(container)).toEqual([
      'ai-bubble-reasoning',
      'ai-bubble-markdown',
      'ai-bubble-tools',
    ]);
    expect(container.querySelector('[data-slot="ai-tool-call"]')).not.toBeNull();
  });

  it('renders data-* parts inline by array order between text segments', () => {
    const dataPart: ChatMessageContentPart = { type: 'data-chart', id: 'c1', data: { x: 1 } };
    const message: ChatMessage = {
      id: 'm2',
      role: 'assistant',
      content: [
        { type: 'text', text: 'before' },
        dataPart,
        { type: 'text', text: 'after' },
      ],
    };
    const { container } = render(<AiBubbleView message={message} />);
    expect(bubbleChildren(container)).toEqual([
      'ai-bubble-markdown',
      'ai-bubble-data-part',
      'ai-bubble-markdown',
    ]);
    const data = container.querySelector('[data-slot="ai-bubble-data-part"]');
    expect(data?.getAttribute('data-part-kind')).toBe('chart');
  });

  it('keeps data-streaming and renders no streaming cursor on the block path (M2-WI3 regression pin)', () => {
    // Accumulation window: the engine already cleared `loading` at the first
    // chunk while the chat-level streaming signal stays on (bug 166 wiring).
    const message: ChatMessage = {
      id: 'm3',
      role: 'assistant',
      content: 'streaming body',
    };
    const { container } = render(<AiBubbleView message={message} streaming />);
    const bubble = container.querySelector('[data-slot="ai-bubble"]');
    expect(bubble?.hasAttribute('data-streaming')).toBe(true);
    // M2-WI3 (design.md §5): upstream has no streaming cursor — the block path
    // must never mount the `▍` marker.
    expect(container.querySelector('[data-slot="ai-bubble-cursor"]')).toBeNull();
    expect(container.textContent).not.toContain('▍');
  });

  it('still renders the loading placeholder while the first chunk is pending (block pass deferred)', () => {
    const message: ChatMessage = { id: 'm4', role: 'assistant', content: '', loading: true };
    const { container } = render(<AiBubbleView message={message} />);
    expect(container.querySelector('[data-slot="ai-bubble-loading"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="ai-bubble-markdown"]')).toBeNull();
  });
});

// M2-WI2 closure audit M2/M3: the A-6 tool-card registry must be reachable on
// the block path, and the message-level pass must genuinely be excluded there
// (not merely produce the same-looking DOM by coincidence).
describe('ai-bubble block path host seams (closure audit M2/M3)', () => {
  const toolMessage: ChatMessage = {
    id: 'm2',
    role: 'assistant',
    content: '',
    tool_calls: [
      { index: 0, id: 'call_h', type: 'function', function: { name: 'read_file', arguments: '{}' } },
    ],
  };

  it('renders a host-registered per-tool card on the settled block path (A-6 registry)', () => {
    const { container } = render(
      <AiBubbleView
        message={toolMessage}
        toolRenderers={[
          {
            toolName: 'read_file',
            renderer: () => <div data-testid="host-tool-card">host card</div>,
          },
        ]}
      />,
    );
    expect(container.querySelector('[data-testid="host-tool-card"]')).not.toBeNull();
  });

  it('excludes the shipped message-level reasoning pass on the block path (matcher-identity exclusion)', () => {
    // A settled message with reasoning renders reasoning exactly once: through
    // the block list. If the message-level pass ran too, the wrapper would
    // contain two reasoning slots.
    const message: ChatMessage = {
      id: 'm3',
      role: 'assistant',
      content: 'body',
      reasoning_content: 'thinking',
    };
    const { container } = render(<AiBubbleView message={message} />);
    expect(container.querySelectorAll('[data-slot="ai-bubble-reasoning"]')).toHaveLength(1);
  });

  it('routes a loading:true tool message through the loading/two-pass path, not the projection', () => {
    // Closure audit M1: the projection is gated on !isLoading, so this pins
    // WHICH path a loading message takes instead of implying a live streaming
    // block vocabulary.
    const message: ChatMessage = { ...toolMessage, id: 'm4', loading: true };
    const { container } = render(<AiBubbleView message={message} toolRenderers={[]} />);
    expect(container.querySelector('[data-slot="ai-loading-indicator"]') ?? container.querySelector('[data-slot="ai-bubble-loading"]')).not.toBeNull();
  });
});

// M2-WI2 closure re-audit B1: the A-6 registry must be reachable from the
// OUTERMOST host plug-in points (`AiBubbleRenderer` via schema, and
// `ai-message-list` via chat context) — a leaf-only pin passes while the root
// stays unpopulated. These pins sit at the registered entry points.
describe('A-6 toolRenderers reachability at host entry points (re-audit B1)', () => {
  const toolMessage: ChatMessage = {
    id: 'm5',
    role: 'assistant',
    content: '',
    tool_calls: [
      { index: 0, id: 'call_b1', type: 'function', function: { name: 'read_file', arguments: '{}' } },
    ],
  };
  const hostRegistrations = [
    { toolName: 'read_file', renderer: () => <div data-testid="host-tool-card">host card</div> },
  ];

  it('AiBubbleRenderer forwards schema toolRenderers to the block path', () => {
    const Bubble = AiBubbleRenderer as unknown as ComponentType<Record<string, unknown>>;
    const { container } = render(
      <Bubble
        {...createMockRendererProps({
          schema: { type: 'ai-bubble' },
          props: { message: toolMessage, toolRenderers: hostRegistrations },
        })}
      />,
    );
    expect(container.querySelector('[data-testid="host-tool-card"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="ai-tool-call"]')).toBeNull();
  });

  it('without schema toolRenderers the fallback card renders (input really drives it)', () => {
    const Bubble = AiBubbleRenderer as unknown as ComponentType<Record<string, unknown>>;
    const { container } = render(
      <Bubble {...createMockRendererProps({ schema: { type: 'ai-bubble' }, props: { message: toolMessage } })} />,
    );
    expect(container.querySelector('[data-testid="host-tool-card"]')).toBeNull();
    expect(container.querySelector('[data-slot="ai-tool-call"]')).not.toBeNull();
  });
});

// Re-audit round 3 Major 1: chain 2 (`ai-chat` → context → `ai-message-list` →
// block path) is the leg every chat message flows through; deleting its single
// forward left all 907 tests green. This pin closes that leg so the mutation
// turns red.
describe('A-6 toolRenderers reachability through ai-message-list (round-3 Major 1)', () => {
  const toolMessage: ChatMessage = {
    id: 'm6',
    role: 'assistant',
    content: '',
    tool_calls: [
      { index: 0, id: 'call_ctx', type: 'function', function: { name: 'read_file', arguments: '{}' } },
    ],
  };

  it('forwards context toolRenderers into the block path', () => {
    const { container } = render(
      <AiChatProvider
        value={{
          engine: {} as never,
          messages: [toolMessage],
          requestState: 'idle',
          isProcessing: false,
          sendMessage: async () => undefined,
          abortRequest: async () => undefined,
          toolRenderers: [
            { toolName: 'read_file', renderer: () => <div data-testid="ctx-host-card">ctx card</div> },
          ],
        }}
      >
        <AiMessageListView />
      </AiChatProvider>,
    );
    expect(container.querySelector('[data-testid="ctx-host-card"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="ai-tool-call"]')).toBeNull();
  });
});

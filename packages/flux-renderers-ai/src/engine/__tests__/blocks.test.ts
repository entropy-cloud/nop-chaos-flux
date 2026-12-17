import { describe, expect, it } from 'vitest';
import {
  projectAssistantBlocks,
  toolCallKey,
  type AssistantBlock,
} from '../blocks.js';
import type { ChatMessage, ChatMessageContentPart, ChatToolCallUIState } from '../types.js';

function msg(partial: Partial<ChatMessage>): ChatMessage {
  return { id: 'm1', role: 'assistant', content: '', ...partial };
}

function kinds(blocks: AssistantBlock[]): string[] {
  return blocks.map((b) => b.kind);
}

const callA = { index: 0, id: 'call_a', type: 'function' as const, function: { name: 'get_weather', arguments: '{}' } };
const callB = { index: 1, id: 'call_b', type: 'function' as const, function: { name: 'get_time', arguments: '{}' } };

describe('toolCallKey', () => {
  it('prefers the call id and falls back to the index form', () => {
    expect(toolCallKey(callA)).toBe('call_a');
    expect(toolCallKey({ index: 2 })).toBe('idx-2');
  });
});

describe('projectAssistantBlocks — honest block order', () => {
  it('string content settles as [reasoning?] → [text] → [tool-call×N]', () => {
    const blocks = projectAssistantBlocks(
      msg({
        content: 'Answer body',
        reasoning_content: 'thinking...',
        tool_calls: [callA, callB],
      }),
    );
    expect(kinds(blocks)).toEqual(['reasoning', 'text', 'tool-call', 'tool-call']);
    expect(blocks[0]).toEqual({ kind: 'reasoning', text: 'thinking...' });
    expect(blocks[1]).toEqual({ kind: 'text', text: 'Answer body' });
    expect(blocks[2]).toEqual({ kind: 'tool-call', callId: 'call_a' });
    expect(blocks[3]).toEqual({ kind: 'tool-call', callId: 'call_b' });
  });

  it('blocks unnamed calls during loading until the tool plugin registers them (append-only visibility)', () => {
    const states: Record<string, ChatToolCallUIState> = { call_a: { status: 'preparing' } };
    const streaming = msg({ loading: true, tool_calls: [callA, callB] });
    expect(projectAssistantBlocks(streaming, states).map((b) => (b.kind === 'tool-call' ? b.callId : b.kind))).toEqual([
      'call_a',
    ]);
    // Settled: every entry becomes visible, never retracted.
    const settled = msg({ tool_calls: [callA, callB] });
    expect(projectAssistantBlocks(settled, states).map((b) => (b.kind === 'tool-call' ? b.callId : b.kind))).toEqual([
      'call_a',
      'call_b',
    ]);
  });

  it('falls back to message.state.toolCall when the override map is omitted', () => {
    const streaming = msg({
      loading: true,
      tool_calls: [callA],
      state: { toolCall: { call_a: { status: 'preparing' } } },
    });
    expect(kinds(projectAssistantBlocks(streaming))).toEqual(['tool-call']);
  });
});

describe('projectAssistantBlocks — visibility semantics', () => {
  it('whitespace-only text renders no block and never retracts once visible', () => {
    const before = msg({ content: '   \n\t' });
    expect(projectAssistantBlocks(before)).toEqual([]);

    const leadingWhitespace = msg({ content: '  hello' });
    const blocks = projectAssistantBlocks(leadingWhitespace);
    expect(kinds(blocks)).toEqual(['text']);
    expect(blocks[0]).toMatchObject({ kind: 'text', text: '  hello' });
  });

  it('marks text and reasoning blocks streaming only while loading', () => {
    const loading = msg({ content: 'hi', reasoning_content: 'r', loading: true });
    expect(projectAssistantBlocks(loading)).toEqual([
      { kind: 'reasoning', text: 'r', streaming: true },
      { kind: 'text', text: 'hi', streaming: true },
    ]);
    expect(projectAssistantBlocks(msg({ content: 'hi', reasoning_content: 'r' }))).toEqual([
      { kind: 'reasoning', text: 'r' },
      { kind: 'text', text: 'hi' },
    ]);
  });
});

describe('projectAssistantBlocks — degenerate messages', () => {
  it('empty message projects to no blocks', () => {
    expect(projectAssistantBlocks(msg({}))).toEqual([]);
  });

  it('tools-only message projects to tool-call blocks only', () => {
    expect(projectAssistantBlocks(msg({ tool_calls: [callA] }))).toEqual([{ kind: 'tool-call', callId: 'call_a' }]);
  });
});

describe('projectAssistantBlocks — array content data-part interleave', () => {
  it('data-* parts inline by array order, splitting contiguous text segments', () => {
    const dataPart: ChatMessageContentPart = { type: 'data-chart', id: 'c1', data: { x: 1 } };
    const imagePart: ChatMessageContentPart = { type: 'image_url', image_url: { url: 'https://x/y.png' } };
    const blocks = projectAssistantBlocks(
      msg({
        content: [
          { type: 'text', text: 'before ' },
          dataPart,
          { type: 'text', text: 'after' },
          imagePart,
        ],
      }),
    );
    expect(kinds(blocks)).toEqual(['text', 'data', 'text']);
    expect(blocks[0]).toMatchObject({ kind: 'text', text: 'before ' });
    expect(blocks[1]).toEqual({ kind: 'data', part: dataPart });
    expect(blocks[2]).toMatchObject({ kind: 'text', text: 'after' });
  });

  it('string-content text→tool→text interleaving is out of contract (no fabrication)', () => {
    // With string content the projection cannot recover a mid-text tool call;
    // tools always settle after the text block.
    const blocks = projectAssistantBlocks(msg({ content: 'a', tool_calls: [callA] }));
    expect(kinds(blocks)).toEqual(['text', 'tool-call']);
  });

  it('pure function: same input → same output, no mutation of the message', () => {
    const m = msg({ content: [{ type: 'text', text: 't' }], tool_calls: [callA] });
    const snapshot = JSON.stringify(m);
    const a = projectAssistantBlocks(m);
    const b = projectAssistantBlocks(m);
    expect(a).toEqual(b);
    expect(a).not.toBe(b);
    expect(JSON.stringify(m)).toBe(snapshot);
  });
});

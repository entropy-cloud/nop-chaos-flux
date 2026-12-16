import { describe, expect, it, vi } from 'vitest';
import { createMessageEngine } from '../create-engine.js';
import { createToolPlugin } from '../plugins/tool-plugin.js';
import type {
  AiConnector,
  AiConnectorChunk,
  ChatMessage,
  ChatMessageMetadata,
  MessageEnginePlugin,
  ToolExecutor,
} from '../types.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function lastAssistant(messages: ChatMessage[]): ChatMessage {
  const found = messages.filter((m) => m.role === 'assistant');
  return found[found.length - 1];
}

describe('M2-WI1 — abort writes finishReason=stopped on the retained partial', () => {
  it('stamps metadata.finishReason="stopped" on a retained partial assistant', async () => {
    const chunkGate = deferred<void>();
    const connector: AiConnector = {
      async *stream(): AsyncGenerator<AiConnectorChunk> {
        yield { delta: { content: 'partial answer' } };
        await chunkGate.promise;
        yield { delta: { content: ' never streamed' }, finishReason: 'stop' };
      },
    };

    const engine = createMessageEngine({ connector });
    const p = engine.sendMessage('hi');
    await new Promise((r) => setTimeout(r, 10));
    await engine.abort();
    chunkGate.resolve();
    await p;

    expect(engine.getState().requestState).toBe('aborted');
    const assistant = lastAssistant(engine.getState().messages);
    expect(assistant.content).toBe('partial answer');
    expect((assistant.metadata as ChatMessageMetadata).finishReason).toBe('stopped');
  });

  it('drops a vacuous aborted round (no stopped stamp resurrecting the empty message)', async () => {
    const chunkGate = deferred<void>();
    const connector: AiConnector = {
      async *stream(): AsyncGenerator<AiConnectorChunk> {
        yield { delta: { content: '' } };
        await chunkGate.promise;
      },
    };

    const engine = createMessageEngine({ connector });
    const p = engine.sendMessage('hi');
    await new Promise((r) => setTimeout(r, 10));
    await engine.abort();
    chunkGate.resolve();
    await p;

    expect(engine.getState().requestState).toBe('aborted');
    expect(engine.getState().messages.filter((m) => m.role === 'assistant')).toHaveLength(0);
  });

  it('does NOT stamp stopped on a normal completion', async () => {
    const connector: AiConnector = {
      async *stream(): AsyncGenerator<AiConnectorChunk> {
        yield { delta: { content: 'done' }, finishReason: 'stop' };
      },
    };

    const engine = createMessageEngine({ connector });
    await engine.sendMessage('hi');

    const assistant = lastAssistant(engine.getState().messages);
    expect((assistant.metadata as ChatMessageMetadata).finishReason).toBe('stop');
  });
});

describe('M2-WI1 — tool call preparing UI state', () => {
  it('unnamed leading delta creates no toolCall entry; first named delta sets preparing; execution flips running; result success', async () => {
    const executor: ToolExecutor = vi.fn(async () => {
      // Pin the preparing→running transition point: by the time the executor
      // runs (executeToolCalls entry), the entry must already be 'running'.
      const assistant = lastAssistant(engine.getState().messages);
      expect(assistant.state?.toolCall?.['call_1']?.status).toBe('running');
      return 'ok';
    });

    let round = 0;
    const connector: AiConnector = {
      async *stream(): AsyncGenerator<AiConnectorChunk> {
        round += 1;
        if (round > 1) {
          yield { delta: { content: 'done' }, finishReason: 'stop' };
          return;
        }
        // Leading unnamed delta (arguments stream before id/name arrive).
        yield { delta: { tool_calls: [{ index: 0, function: { arguments: '{"a"' } }] } };
        const assistantBeforeName = lastAssistant(engine.getState().messages);
        expect(assistantBeforeName.state?.toolCall?.['idx-0']).toBeUndefined();
        expect(assistantBeforeName.state?.toolCall?.['call_1']).toBeUndefined();
        yield {
          delta: {
            tool_calls: [
              { index: 0, id: 'call_1', type: 'function', function: { name: 'search', arguments: '":1"}' } },
            ],
          },
        };
        const assistantNamed = lastAssistant(engine.getState().messages);
        expect(assistantNamed.state?.toolCall?.['call_1']?.status).toBe('preparing');
        yield { finishReason: 'tool_calls' };
      },
    };

    const engine = createMessageEngine({
      connector,
      toolExecutor: executor,
      plugins: [createToolPlugin()],
    });

    await engine.sendMessage('run search');

    const final = engine.getState();
    expect(final.requestState).toBe('completed');
    const assistant = final.messages.find(
      (m) => m.role === 'assistant' && m.tool_calls && m.tool_calls.length > 0,
    ) as ChatMessage;
    expect(assistant.state?.toolCall?.['call_1']?.status).toBe('success');
    expect(executor).toHaveBeenCalledOnce();
  });

  it('streaming entry keyed by index before the id arrives stays absent (unnamed delta only → no call entry)', async () => {
    const gate = deferred<void>();
    const connector: AiConnector = {
      async *stream(): AsyncGenerator<AiConnectorChunk> {
        yield { delta: { tool_calls: [{ index: 3, function: { arguments: '{"x"' } }] } };
        const assistant = lastAssistant(engine.getState().messages);
        expect(assistant.state?.toolCall?.['idx-3']).toBeUndefined();
        yield { finishReason: 'tool_calls' };
        gate.resolve();
      },
    };

    const engine = createMessageEngine({
      connector,
      toolExecutor: async () => 'ok',
      plugins: [createToolPlugin()],
    });
    await engine.sendMessage('go');

    expect(engine.getState().requestState).toBe('completed');
  });
});

describe('M2-WI1 — onQueuedSubmit plugin hook', () => {
  it('fires onQueuedSubmit once with the queued text while processing; idle send does not fire it', async () => {
    const firstTurnGate = deferred<void>();
    const queuedSpy = vi.fn();
    let call = 0;

    const connector: AiConnector = {
      async *stream(): AsyncGenerator<AiConnectorChunk> {
        call += 1;
        if (call === 1) {
          yield { delta: { content: 'first' } };
          await firstTurnGate.promise;
        }
        yield { delta: { content: 'done' }, finishReason: 'stop' };
      },
    };

    const queuedPlugin: MessageEnginePlugin = {
      name: 'queued-spy',
      onQueuedSubmit: queuedSpy,
    };

    const engine = createMessageEngine({ connector, plugins: [queuedPlugin] });

    const p1 = engine.sendMessage('first message');
    await new Promise((r) => setTimeout(r, 10));
    expect(engine.getState().isProcessing).toBe(true);

    // Queued send: silent at the state level, but the hook must fire once.
    await engine.sendMessage('second message');
    expect(queuedSpy).toHaveBeenCalledTimes(1);
    expect(queuedSpy).toHaveBeenCalledWith('second message');
    expect(engine.getState().isProcessing).toBe(true);

    firstTurnGate.resolve();
    await p1;
    expect(engine.getState().requestState).toBe('completed');

    // Idle send: hook must NOT fire again.
    await engine.sendMessage('third message');
    expect(queuedSpy).toHaveBeenCalledTimes(1);
  });

  it('without a consumer, a queued send keeps today behavior (silent ignore, no state change)', async () => {
    const gate = deferred<void>();
    const connector: AiConnector = {
      async *stream(): AsyncGenerator<AiConnectorChunk> {
        yield { delta: { content: 'first' } };
        await gate.promise;
        yield { delta: { content: ' done' }, finishReason: 'stop' };
      },
    };

    const engine = createMessageEngine({ connector });

    const p1 = engine.sendMessage('first');
    await new Promise((r) => setTimeout(r, 10));
    await engine.sendMessage('queued');
    expect(engine.getState().isProcessing).toBe(true);
    expect(engine.getState().messages.filter((m) => m.role === 'user')).toHaveLength(1);
    expect(engine.getState().lastError).toBeUndefined();

    gate.resolve();
    await p1;
    expect(engine.getState().requestState).toBe('completed');
    expect(engine.getState().messages.filter((m) => m.role === 'user')).toHaveLength(1);
  });
});

describe('M2-WI1 — ChatToolCall.parentToolCallId field surface', () => {
  it('propagates parentToolCallId from a tool_calls delta onto the committed assistant tool call', async () => {
    const connector: AiConnector = {
      async *stream(): AsyncGenerator<AiConnectorChunk> {
        yield {
          delta: {
            tool_calls: [
              {
                index: 0,
                id: 'call_child',
                type: 'function',
                function: { name: 'child_tool', arguments: '{}' },
                parentToolCallId: 'call_root',
              },
            ],
          },
          finishReason: 'tool_calls',
        };
      },
    };

    const engine = createMessageEngine({
      connector,
      toolExecutor: async () => 'ok',
      plugins: [createToolPlugin()],
    });
    await engine.sendMessage('nested');

    const assistant = lastAssistant(engine.getState().messages);
    expect(assistant.tool_calls?.[0]?.parentToolCallId).toBe('call_root');
  });
});

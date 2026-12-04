import { describe, expect, it, vi } from 'vitest';
import { createMessageEngine } from '../create-engine.js';
import type { AiConnector, AiConnectorChunk, AiConnectorRequest, MessageEnginePlugin } from '../types.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createMessageEngine abort/send lifecycle race guards (P1-MA2.2-007)', () => {
  it('does not invoke connector.stream when aborted during plugin.onBeforeRequest', async () => {
    const beforeGate = deferred<void>();
    const streamSpy = vi.fn(async function* (_req: AiConnectorRequest): AsyncGenerator<AiConnectorChunk> {
      yield { delta: { content: 'should not stream' }, finishReason: 'stop' };
    });

    const plugin: MessageEnginePlugin = {
      name: 'slow-before',
      async onBeforeRequest() {
        await beforeGate.promise;
      },
    };

    const engine = createMessageEngine({
      connector: { stream: streamSpy },
      plugins: [plugin],
    });

    const p = engine.sendMessage('hello');
    await Promise.resolve();
    await engine.abort();
    beforeGate.resolve();
    await p;

    expect(streamSpy).not.toHaveBeenCalled();
    expect(engine.getState().requestState).toBe('aborted');
    expect(engine.getState().isProcessing).toBe(false);
    expect(engine.getState().messages.filter((m) => m.role === 'assistant')).toHaveLength(0);
  });

  it('closes late generator and preserves Turn 2 activeGenerator when aborted during await connector.stream', async () => {
    const turn1StreamResolve = deferred<AsyncGenerator<AiConnectorChunk>>();
    const turn2Hold = deferred<void>();
    let turn1NextCalled = false;
    let turn1ReturnCalled = false;
    let turn2ReturnCalled = false;

    const fakeTurn1Gen: AsyncGenerator<AiConnectorChunk> = {
      async next() {
        turn1NextCalled = true;
        return { value: { delta: { content: 'stale' } }, done: false };
      },
      async return() {
        turn1ReturnCalled = true;
        return { value: undefined, done: true };
      },
      async throw(err) {
        throw err;
      },
      [Symbol.asyncIterator]() {
        return this;
      },
      async [Symbol.asyncDispose]() {},
    };

    const fakeTurn2Gen: AsyncGenerator<AiConnectorChunk> = {
      async next() {
        await turn2Hold.promise;
        return { value: undefined, done: true };
      },
      async return() {
        turn2ReturnCalled = true;
        return { value: undefined, done: true };
      },
      async throw(err) {
        throw err;
      },
      [Symbol.asyncIterator]() {
        return this;
      },
      async [Symbol.asyncDispose]() {},
    };

    let calls = 0;
    const connector: AiConnector = {
      stream(): Promise<AsyncGenerator<AiConnectorChunk>> | AsyncGenerator<AiConnectorChunk> {
        calls += 1;
        if (calls === 1) {
          return turn1StreamResolve.promise;
        }
        return fakeTurn2Gen;
      },
    };

    const engine = createMessageEngine({ connector });
    const p1 = engine.sendMessage('turn 1');
    await Promise.resolve();

    // Abort Turn 1 while connector.stream() promise is still pending, then immediately start Turn 2.
    await engine.abort();
    const p2 = engine.sendMessage('turn 2');
    await Promise.resolve();

    // Now Turn 1's stream promise resolves late.
    turn1StreamResolve.resolve(fakeTurn1Gen);
    await p1;

    // Turn 1's late generator must be closed without pulling a chunk, and Turn 2 must still be processing.
    expect(turn1ReturnCalled).toBe(true);
    expect(turn1NextCalled).toBe(false);
    expect(engine.getState().isProcessing).toBe(true);
    expect(engine.getState().requestState).toBe('processing');

    // Aborting Turn 2 must call Turn 2's generator.return() — proving Turn 1 did NOT overwrite activeGenerator.
    await engine.abort();
    expect(turn2ReturnCalled).toBe(true);

    turn2Hold.resolve();
    await p2;
  });

  it('skips plugin.onAfterRequest when aborted during streaming', async () => {
    const chunkGate = deferred<void>();
    const afterSpy = vi.fn();

    const connector: AiConnector = {
      async *stream(): AsyncGenerator<AiConnectorChunk> {
        yield { delta: { content: 'partial' } };
        await chunkGate.promise;
      },
    };

    const engine = createMessageEngine({
      connector,
      plugins: [{ name: 'after-spy', onAfterRequest: afterSpy }],
    });

    const p = engine.sendMessage('hi');
    // Wait for first chunk to be processed
    await new Promise((r) => setTimeout(r, 10));
    await engine.abort();
    chunkGate.resolve();
    await p;

    expect(afterSpy).not.toHaveBeenCalled();
    expect(engine.getState().requestState).toBe('aborted');
  });

  it('guards tool-no-executor state write with abortController identity when Turn 2 starts in race', async () => {
    const turn2Gate = deferred<void>();
    let call = 0;

    const connector: AiConnector = {
      async *stream(): AsyncGenerator<AiConnectorChunk> {
        const myCall = ++call;
        if (myCall === 1) {
          yield {
            delta: {
              tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name: 'search', arguments: '{}' } }],
            },
            finishReason: 'tool_calls',
          };
          return;
        }
        await turn2Gate.promise;
        yield { delta: { content: 'turn 2 ok' }, finishReason: 'stop' };
      },
    };

    let p2: Promise<void> | undefined;
    const engine = createMessageEngine({
      connector,
      plugins: [
        {
          name: 'race-on-after',
          onAfterRequest() {
            // Double microtask fires AFTER runOnce returns { kind: 'ok' } (microtask 1)
            // and BEFORE runTurnBody resumes at `const outcome = await runOnce(...)` (microtask 2).
            queueMicrotask(() => {
              queueMicrotask(() => {
                if (call === 1 && !p2) {
                  void engine.abort();
                  p2 = engine.sendMessage('turn 2');
                }
              });
            });
          },
        },
      ],
    });

    const p1 = engine.sendMessage('turn 1');
    await p1;

    expect(p2).toBeDefined();
    // Turn 2 must still be processing — Turn 1's tool-no-executor must NOT clobber Turn 2's state.
    expect(engine.getState().isProcessing).toBe(true);
    expect(engine.getState().requestState).toBe('processing');
    expect(engine.getState().lastError).toBeUndefined();

    turn2Gate.resolve();
    await p2;

    expect(engine.getState().requestState).toBe('completed');
    expect(engine.getState().lastError).toBeUndefined();
  });
});

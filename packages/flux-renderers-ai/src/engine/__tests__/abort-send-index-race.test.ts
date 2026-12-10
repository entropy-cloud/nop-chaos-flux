import { describe, expect, it } from 'vitest';
import { createMessageEngine } from '../create-engine.js';
import type { AiConnector, AiConnectorChunk, AiConnectorRequest } from '../types.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createMessageEngine assistantIndex race safety (arm5 P0-MA1.2-002)', () => {
  it('keeps Turn 2 streaming intact when Turn 1 aborts and splices its vacuous placeholder after Turn 2 starts', async () => {
    const turn1Gate = deferred<void>();
    const turn2Gate = deferred<void>();
    let call = 0;

    const connector: AiConnector = {
      async *stream(_req: AiConnectorRequest): AsyncGenerator<AiConnectorChunk> {
        const myCall = ++call;
        if (myCall === 1) {
          await turn1Gate.promise;
          return;
        }
        await turn2Gate.promise;
        yield { delta: { content: 'Turn 2 ' } };
        yield { delta: { content: 'complete!' }, finishReason: 'stop' };
      },
    };

    const engine = createMessageEngine({ connector });
    const p1 = engine.sendMessage('first');
    await Promise.resolve();
    engine.abort();
    const p2 = engine.sendMessage('second');
    await Promise.resolve();

    // Let Turn 1 unwind and splice its vacuous placeholder at index 1,
    // shifting Turn 2's assistant message from index 3 down to index 2.
    turn1Gate.resolve();
    await p1;

    // Turn 2 streams after index shift — must still commit all chunks.
    turn2Gate.resolve();
    await p2;

    const assistantMessages = engine.getState().messages.filter((m) => m.role === 'assistant');
    expect(assistantMessages).toHaveLength(1);
    expect(assistantMessages[0]?.content).toBe('Turn 2 complete!');
    expect(assistantMessages[0]?.loading).toBe(false);
  });

  it('prevents aborted Turn 1 from splicing or overwriting Turn 2 after clear() + sendMessage()', async () => {
    const turn1Gate = deferred<void>();
    const turn2Gate = deferred<void>();
    let call = 0;

    const connector: AiConnector = {
      async *stream(_req: AiConnectorRequest): AsyncGenerator<AiConnectorChunk> {
        const myCall = ++call;
        if (myCall === 1) {
          await turn1Gate.promise;
          return;
        }
        await turn2Gate.promise;
        yield { delta: { content: 'Fresh reply' }, finishReason: 'stop' };
      },
    };

    const engine = createMessageEngine({ connector });
    const p1 = engine.sendMessage('stale');
    await Promise.resolve();
    engine.abort();
    engine.clear();
    const p2 = engine.sendMessage('fresh');
    await Promise.resolve();

    // Turn 1 settles with assistantIndex === 1, which is now Turn 2's assistant!
    turn1Gate.resolve();
    await p1;

    turn2Gate.resolve();
    await p2;

    const msgs = engine.getState().messages;
    expect(msgs.map((m) => [m.role, m.content])).toEqual([
      ['user', 'fresh'],
      ['assistant', 'Fresh reply'],
    ]);
  });
});

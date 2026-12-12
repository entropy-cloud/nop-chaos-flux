/**
 * R1 (P1-MA2.1-001) 回归测试：stream envelope `status` 语义统一（全局 `status===0=成功`）。
 *
 * 缺陷本体（MA2.1 F-01）：断网时 `env.stream` 返回 `status:0`（stream 旧语义=网络失败），
 * 恰好落入 `ai-connector-factory` 的放行分支 → 空 chunks → engine `runOnce` 自然结束
 * → vacuous assistant 被 `commitOrDropResidue` 删除 → turn 以 `kind:'ok'` 静默收尾。
 *
 * 本测试把 playground 真实 `createDefaultStream`（mock fetch 注入网络失败）接到
 * `createStreamBasedAiConnector` 上，断言：网络失败必须显式抛错（engine 据此写
 * lastError / turn 以 error 终态收尾），不得产出静默空回复。
 */

import { describe, it, expect, vi } from 'vitest';
import { createDefaultStream } from './stream-impl.js';
import { createMessageEngine, createStreamBasedAiConnector } from '@nop-chaos/flux-renderers-ai';
import type { RendererEnv, StreamApiRequest } from '@nop-chaos/flux-core';

function makeEnv(stream: RendererEnv['stream']): RendererEnv {
  return {
    fetcher: (async () => ({ status: 0, data: null })) as RendererEnv['fetcher'],
    stream,
    notify: () => undefined,
  };
}

function buildRequest(): StreamApiRequest {
  return { url: 'https://ai.example/v1/chat/completions', method: 'POST', data: {} };
}

describe('R1 stream envelope contract — network failure must not yield a silent empty reply', () => {
  it('env.stream reports network failure with a non-zero status (global ApiResponse convention)', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    const stream = createDefaultStream({ fetchImpl });
    const env = makeEnv(stream as RendererEnv['stream']);

    const result = await stream!(buildRequest(), { env, scope: {} as never });
    expect(result.response.status).toBe(-1);
    expect(result.response.code).toBe('network-error');
    expect(result.response.msg).toContain('Failed to fetch');
  });

  it('AI connector built on env.stream rejects on network failure (explicit error, not empty generator)', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    const stream = createDefaultStream({ fetchImpl });
    const env = makeEnv(stream as RendererEnv['stream']);

    const connector = createStreamBasedAiConnector({
      env,
      buildRequest: () => buildRequest(),
    });
    await expect(
      (async () => {
        const gen = await connector.stream({
          messages: [{ id: 'u1', role: 'user', content: 'hi' }],
          signal: new AbortController().signal,
        });
        for await (const _c of gen) {
          void _c;
        }
      })(),
    ).rejects.toThrow(/network|Failed to fetch/i);
  });

  it('AI connector rejects on non-2xx HTTP failure and surfaces the HTTP status', async () => {
    const body = new ReadableStream<Uint8Array>({ pull(c) { c.close(); } });
    const fetchImpl = vi.fn(
      async () => new Response(body, { status: 401, statusText: 'Unauthorized' }),
    ) as unknown as typeof fetch;
    const stream = createDefaultStream({ fetchImpl });
    const env = makeEnv(stream as RendererEnv['stream']);

    const connector = createStreamBasedAiConnector({
      env,
      buildRequest: () => buildRequest(),
    });

    await expect(
      (async () => {
        const gen = await connector.stream({
          messages: [{ id: 'u1', role: 'user', content: 'hi' }],
          signal: new AbortController().signal,
        });
        for await (const _c of gen) {
          void _c;
        }
      })(),
    ).rejects.toThrow(/401|Unauthorized/i);
  });

  it('2xx success maps to envelope status 0 (success)', async () => {
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        c.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\n'));
        c.close();
      },
    });
    const fetchImpl = vi.fn(async () => new Response(body, { status: 200 })) as unknown as typeof fetch;
    const stream = createDefaultStream({ fetchImpl });
    const env = makeEnv(stream as RendererEnv['stream']);

    const result = await stream!(buildRequest(), { env, scope: {} as never });
    expect(result.response.status).toBe(0);

    const chunks: unknown[] = [];
    for await (const c of result.chunks) chunks.push(c);
    expect(chunks).toEqual([{ choices: [{ delta: { content: 'ok' }, finish_reason: 'stop' }] }]);
  });

  it('engine turn ends with lastError / error state under network failure (no silent empty reply)', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    const stream = createDefaultStream({ fetchImpl });
    const env = makeEnv(stream as RendererEnv['stream']);

    const connector = createStreamBasedAiConnector({
      env,
      buildRequest: () => buildRequest(),
    });
    const engine = createMessageEngine({ connector });

    await engine.sendMessage('hi');

    const final = engine.getState();
    expect(final.isProcessing).toBe(false);
    expect(final.requestState).toBe('error');
    expect(final.lastError).toBeInstanceOf(Error);
    expect(String(final.lastError)).toMatch(/network|Failed to fetch/i);
  });
});

/**
 * Host-side connectors for the `/#/ai-coverage` e2e page.
 *
 * Deterministic connectors backing the coverage scenarios:
 * - `mock`  fast canned stream (same words as mock-ai-env, short delay)
 * - `slow`  ~300ms per chunk so streaming states (data-streaming /
 *           data-state=processing / disabled widgets) are catchable
 * - `flaky` fails the FIRST request with HTTP 500, then succeeds (retry path)
 * - `eof`   streams two chunks then ends WITHOUT finish_reason (abrupt EOF)
 *
 * Also exposes `engines.nullEngine = null` so a schema can drive the
 * ai-chat `engine: null` switch window (data-state="empty").
 */
import type {
  ApiRequestContext,
  ImportedLibraryModule,
  RendererEnv,
  StreamApiRequest,
  StreamFetchResult,
  StreamFetcher,
  XuiImportSpec,
} from '@nop-chaos/flux-core';
import type {
  AiConnectorChunk,
  AiToolSchema,
  ToolExecutionResult,
  ToolExecutor,
} from '@nop-chaos/flux-renderers-ai';
import { createStreamBasedAiConnector, type AiConnector } from '@nop-chaos/flux-renderers-ai';
import { notifyWithToast } from '../pages/notify-toast.js';

const WORDS_FAST = ['Hello', 'from', 'coverage', 'mock', 'connector!'];
const WORDS_SLOW = ['Slowly', 'streamed', 'coverage', 'reply', 'done.'];
const WORDS_EOF = ['Partial', 'reply'];

function chunk(word: string, finish: string | null = null): unknown {
  return { model: 'flux-coverage', choices: [{ index: 0, delta: finish ? {} : { content: `${word} ` }, finish_reason: finish }] };
}

function wordsStream(
  words: string[],
  delayMs: number,
  abruptEof = false,
  initialDelayMs = 0,
): StreamFetcher {
  const fn = async (_api: StreamApiRequest, _ctx: ApiRequestContext): Promise<StreamFetchResult<unknown>> => {
    async function* generate(): AsyncGenerator<unknown> {
      // Optional pre-first-chunk gap so the message.loading placeholder is
      // observable (plan 472: with per-chunk rendering fixed, the placeholder
      // only exists during this window).
      if (initialDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, initialDelayMs));
      }
      for (const word of words) {
        yield chunk(word);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
      if (!abruptEof) {
        yield chunk('', 'stop');
      }
    }
    return { response: { status: 0, headers: {} }, chunks: generate() } as StreamFetchResult<unknown>;
  };
  return fn as StreamFetcher;
}

function flakyStream(failedOnce: { value: boolean }, delayMs: number): StreamFetcher {
  const fn = async (api: StreamApiRequest, _ctx: ApiRequestContext): Promise<StreamFetchResult<unknown>> => {
    if (!failedOnce.value) {
      failedOnce.value = true;
      return { response: { status: 500, headers: {}, msg: 'coverage first-call failure' } } as StreamFetchResult<unknown>;
    }
    void api;
    async function* generate(): AsyncGenerator<unknown> {
      for (const word of ['Recovered', 'after', 'retry.']) {
        yield chunk(word);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
      yield chunk('', 'stop');
    }
    return { response: { status: 0, headers: {} }, chunks: generate() } as StreamFetchResult<unknown>;
  };
  return fn as StreamFetcher;
}

export interface CoverageConnectors {
  mock: AiConnector;
  slow: AiConnector;
  flaky: AiConnector;
  eof: AiConnector;
  m2slow: AiConnector;
  m2tools: AiConnector;
  m2length: AiConnector;
  m2err: AiConnector;
}

// ── M2 capability connectors (flux-ai M2-WI5 e2e suite) ──
// Direct `AiConnector` objects (raw chunk generators) so the M2 presentation
// surfaces are deterministic and timing-catchable.

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const M2_TOOLS: AiToolSchema[] = [
  { type: 'function', function: { name: 'run_build', description: 'Run the project build' } },
  { type: 'function', function: { name: 'git_diff', description: 'Show the working diff' } },
  { type: 'function', function: { name: 'read_file', description: 'Read a file' } },
];

/** Host tool executor: one structured `resultSummary` kind per tool. */
export const m2ToolExecutor: ToolExecutor = async ({ toolCall }) => {
  await delay(500);
  const name = toolCall.function.name;
  if (name === 'run_build') {
    return {
      ok: true,
      result: '42 modules transformed',
      // e2e23-p4 fixture 更新（C-11 契约对齐）：C-11（2026-12-15 DSH parity audit D-2）
      // 规定 exit-code 摘要是 FAILURE-only 信号——code 0（成功退出）不渲染任何徽标，
      // 旧 fixture 的 code: 0 使 cov-chat-m2-tools 永远等不到 [data-summary-kind="exit-code"]。
      // 改为非零退出码（工具执行本身 ok）以覆盖徽标形态；语义 = 构建完成但进程以
      // 非零码退出（预存 lint 告警）。
      summary: { kind: 'exit-code', code: 3 },
    } satisfies ToolExecutionResult;
  }
  if (name === 'git_diff') {
    return {
      ok: true,
      result: 'diff --git a/app.ts b/app.ts',
      summary: { kind: 'diff-totals', added: 12, removed: 3 },
    } satisfies ToolExecutionResult;
  }
  return {
    ok: true,
    result: 'first line\nsecond line',
    summary: { kind: 'text', line: 'built in 2.1s' },
  } satisfies ToolExecutionResult;
};

function chunkDelta(delta: AiConnectorChunk['delta']): AiConnectorChunk {
  return { delta };
}

/**
 * Slow content stream (600ms first-chunk gap + 300ms per chunk) — long enough
 * for the e2e to catch the loading shimmer and to abort mid-stream (the engine
 * stamps the retained partial with `finishReason='stopped'` → `data-stopped`).
 */
const m2slow: AiConnector = {
  async *stream() {
    await delay(600);
    for (const word of ['Stop', 'me', 'mid', 'stream', 'please', 'now']) {
      yield chunkDelta({ content: `${word} ` });
      await delay(300);
    }
    yield { finishReason: 'stop' };
  },
};

/**
 * Two-round tool loop: round 1 streams three named tool_calls (the 900ms gap
 * after the FIRST named delta is the catchable preparing window; the 500ms
 * executor delay is the running window), round 2 (after the role:'tool'
 * messages appear in the request history) streams the final text.
 */
const m2tools: AiConnector = {
  async *stream(request) {
    const executed = request.messages.some((message) => message.role === 'tool');
    if (executed) {
      yield chunkDelta({ content: 'All three tools finished.' });
      await delay(100);
      yield { finishReason: 'stop' };
      return;
    }
    yield chunkDelta({
      tool_calls: [
        {
          index: 0,
          id: 'call_m2_build',
          type: 'function',
          function: { name: 'run_build', arguments: '{"target":"web"}' },
        },
      ],
    });
    await delay(900);
    yield chunkDelta({
      tool_calls: [
        {
          index: 1,
          id: 'call_m2_diff',
          type: 'function',
          function: { name: 'git_diff', arguments: '{"path":"src"}' },
        },
      ],
    });
    yield chunkDelta({
      tool_calls: [
        {
          index: 2,
          id: 'call_m2_read',
          type: 'function',
          function: { name: 'read_file', arguments: '{"file":"notes.txt"}' },
        },
      ],
    });
    await delay(150);
    yield { finishReason: 'tool_calls' };
  },
};

/** Truncated-by-limit turn: finish_reason 'length' → max-tokens status row. */
const m2length: AiConnector = {
  async *stream() {
    yield chunkDelta({ content: 'Truncated mid-sentence beca' });
    await delay(150);
    yield { finishReason: 'length' };
  },
};

/** Error turn WITH partial content (so the compact turn-error row carries the error). */
const m2err: AiConnector = {
  async *stream() {
    yield chunkDelta({ content: 'partial before the fault' });
    await delay(250);
    throw new Error('m2 connector exploded');
  },
};

export function createCoverageConnectors(): { connectors: CoverageConnectors; env: RendererEnv; importLoader: { load(spec: XuiImportSpec): Promise<ImportedLibraryModule> }; resolveImportUrl: (schemaUrl: string, from: string) => string } {
  const failedOnce = { value: false };
  const stream: StreamFetcher = (async (api: StreamApiRequest, ctx: ApiRequestContext) => {
    const url = api.url as string;
    if (url.includes('slow')) return wordsStream(WORDS_SLOW, 300, false, 900)(api, ctx);
    if (url.includes('flaky')) return flakyStream(failedOnce, 60)(api, ctx);
    if (url.includes('eof')) return wordsStream(WORDS_EOF, 60, true)(api, ctx);
    return wordsStream(WORDS_FAST, 20)(api, ctx);
  }) as StreamFetcher;

  const env: RendererEnv = {
    fetcher: (async () => ({ status: 0, data: null })) as RendererEnv['fetcher'],
    stream,
    notify: notifyWithToast,
  };

  const build = (url: string) =>
    createStreamBasedAiConnector({
      env,
      buildRequest: (req) => ({
        url,
        method: 'POST',
        data: { messages: req.messages, stream: true },
      }),
    });

  const connectors: CoverageConnectors = {
    mock: build('coverage://mock/chat/completions'),
    slow: build('coverage://slow/chat/completions'),
    flaky: build('coverage://flaky/chat/completions'),
    eof: build('coverage://eof/chat/completions'),
    m2slow,
    m2tools,
    m2length,
    m2err,
  };

  const module: ImportedLibraryModule = {
    createNamespace: () => ({
      listMethods: () => [],
      invoke: () => ({ ok: true }),
    }),
    createExpressionHelpers: () => ({
      connectors,
      engines: { nullEngine: null },
    }),
  };

  return {
    connectors,
    env,
    importLoader: {
      load(spec: XuiImportSpec) {
        if (spec.from === 'ai://') {
          return Promise.resolve(module);
        }
        throw new Error(`Unknown AI import: ${spec.from}`);
      },
    },
    resolveImportUrl: (_schemaUrl: string, from: string) => (from === 'ai' ? 'ai://' : from),
  };
}

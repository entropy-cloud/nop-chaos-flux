import type { ExpressionExecutionEnv } from './expression-env-types.js';
import type { ImportedLibraryLoader } from './actions.js';
import type { ScopeRef } from './scope.js';
import type { ExecutableApiRequest, SchemaPath } from './schema-base-types.js';
import type { SchemaInput } from './schema.js';
import type { SchemaDiagnostic } from './schema-diagnostics-types.js';

export interface ApiRequestContext {
  scope: ScopeRef;
  env: RendererEnv;
  signal?: AbortSignal;
  interactionId?: string;
  requestInstanceId?: string;
  execution?: import('./provenance.js').ExecutionAttemptRef;
}

export interface ApiResponse<T = unknown> {
  /**
   * RPC status code. Convention: `status === 0` means success (mirrors backend
   * `ApiResponse.isOk()`); any other value is an error.
   * Consumers should branch on `status` instead of a separate `ok` flag.
   */
  status: number;
  /**
   * Response payload. `T | null` because error/exception paths and
   * successful responses without a data envelope both yield `null`.
   * Callers should only read `data` when `status === 0`.
   */
  data: T | null;
  /** Error code (mirrors backend `ApiResponse.code`). */
  code?: string;
  /** Human-readable error message (mirrors backend `ApiResponse.msg`, a top-level field). */
  msg?: string;
  /** Field-level validation errors (mirrors backend `ApiResponse.errors`). */
  errors?: Record<string, string>;
  headers?: Record<string, string>;
  raw?: unknown;
}

/**
 * A dictionary bean as returned by `DictProvider__getDict` in nop-entropy.
 * `options` is the canonical option list consumed by select-like controls.
 */
export interface DictBean {
  name: string;
  label?: string;
  locale?: string;
  valueType?: string;
  options: Array<{ label: string; value: string; code?: string; description?: string }>;
}

export type ApiFetcher = <T = unknown>(
  api: ExecutableApiRequest,
  ctx: ApiRequestContext,
) => Promise<ApiResponse<T>>;

// ============================================
// env.stream —— 流式响应（SSE / NDJSON / 自动切分+解析）
// 评审来源：docs/discussions/2026-07-21-env-stream-and-websocket-extension.md（第 3 轮最终裁定）
// ============================================

/**
 * 流式协议类型；决定 `env.stream` 如何把字节流切分为 chunk。
 * - `sse`：Server-Sent Events，按 `\n\n` 切 event，提取 `data:` 行；自动识别 `[DONE]` 结束迭代。
 * - `ndjson`：Newline-Delimited JSON，按 `\n` 切行，跳过空行。
 * - `json-lines`：`ndjson` 别名（语义等价）。
 * - `text`：不切分，按网络包到达分块（每个 chunk 一段文本）。
 * - `raw`：不切分，原样返回 `Uint8Array`（与 `streamChunkType:'arraybuffer'` 等价）。
 */
export type StreamProtocol = 'sse' | 'ndjson' | 'json-lines' | 'text' | 'raw';

/**
 * chunk 数据类型；决定 `env.stream` 如何反序列化每个 chunk。
 * - `json`：`JSON.parse(chunk)`；解析失败抛 `StreamChunkParseError`。
 * - `text`：返回 string。
 * - `blob`：返回 Blob。
 * - `arraybuffer`：返回 ArrayBuffer。
 */
export type StreamChunkType = 'json' | 'text' | 'blob' | 'arraybuffer';

/**
 * 流式请求：扁平重声明（不继承 `ExecutableApiRequest`/`SchemaObject`）。
 * 原继承形态下 `data?: SchemaValue` 依赖索引签名，而 TS 只给对象字面量/类型
 * 别名隐式索引签名、接口永无——宿主无法直接构造 interface-typed body（如 AI
 * 消息数组），被迫 `as unknown as StreamApiRequest['data']` 双重 cast（plan 600
 * 探针实录 TS2322+TS2352）。`data?: unknown` 后宿主直赋零 cast。
 *
 * 交换成本：本类型不再可赋回 `ExecutableApiRequest`（`data?: unknown` 对
 * `SchemaValue` 不可赋 + 接口无隐式索引签名）。现无消费者（plan 600 全仓穷举，
 * `StreamFetcher` 参数面本就是 `StreamApiRequest`）；五 never 标记保持
 * fresh-literal excess-property 防护（与 `ExecutableApiRequest` 同防）。
 * 类型钉：`env-stream-socket.test.ts` StreamApiRequest 工效块（恢复继承即
 * tsc 红 = 类型钉红腿机制）。
 */
export interface StreamApiRequest {
  url: string;
  method?: string;
  data?: unknown;
  headers?: Record<string, string>;
  selection?: string;
  params?: never;
  includeScope?: never;
  responseAdaptor?: never;
  requestAdaptor?: never;
  /** Propagated from ApiSchema so the host stream fetcher can read `api.responseType`. */
  responseType?: 'json' | 'blob' | 'text';
  /** Propagated from ApiSchema so the host stream fetcher can read `api.downloadFileName`. */
  downloadFileName?: string;
  /** Request body encoding. `'json'` (default), `'form-data'` (multipart), `'form'` (urlencoded). */
  dataType?: 'json' | 'form-data' | 'form';
  /** 流式协议，默认 `'sse'`。 */
  streamProtocol?: StreamProtocol;
  /** chunk 数据类型，默认 `'json'`。 */
  streamChunkType?: StreamChunkType;
}

/**
 * 流式响应：`response` 携带连接级元信息（与 `ApiResponse` 同构，无 `data` 字段——
 * 流式数据通过 `chunks` 提供），`chunks` 是已切分+已解析的异步迭代。
 * 连接关闭或 `ctx.signal` abort 时迭代自然结束（generator return）。
 *
 * `response.status` 与全局 `ApiResponse` 语义一致（`docs/architecture/api-response-envelope.md`）：
 * `status === 0` 是唯一成功值。失败码域：
 * - HTTP 非 2xx → `status: <HTTP 码>`（HTTP 错误映射），`code: 'http-error'`
 * - 连接级网络错误 → `status: -1`，`code: 'network-error'`
 * - 连接期 abort → `status: -1`，`code: 'aborted'`
 * 消费方一律以 `status !== 0` 判失败；不得用 HTTP 200 语义判定（arm11 R1，MA2.1 F-01）。
 */
export interface StreamFetchResult<T = unknown> {
  response: Omit<ApiResponse, 'data'>;
  chunks: AsyncGenerator<T>;
}

/**
 * `env.stream` 主接口：与 `env.fetcher` 同构（同样接 `ExecutableApiRequest` 的超集 +
 * `ApiRequestContext`），仅返回值不同（流式 envelope 而非一次性 envelope）。
 */
export type StreamFetcher = <T = unknown>(
  api: StreamApiRequest,
  ctx: ApiRequestContext,
) => Promise<StreamFetchResult<T>>;

/**
 * chunk 解析失败错误（`streamChunkType:'json'` 但 chunk 非合法 JSON 时抛出）。
 * 调用方在 `for await (const chunk of chunks)` 内 `try/catch` 捕获。
 */
export class StreamChunkParseError extends Error {
  readonly chunkIndex: number;
  readonly rawChunk: string;
  readonly cause?: unknown;
  constructor(options: { chunkIndex: number; rawChunk: string; cause?: unknown; message?: string }) {
    super(options.message ?? `Failed to parse stream chunk #${options.chunkIndex}`);
    this.name = 'StreamChunkParseError';
    this.chunkIndex = options.chunkIndex;
    this.rawChunk = options.rawChunk;
    if (options.cause !== undefined) {
      this.cause = options.cause;
    }
    type ErrorWithCaptureStack = {
      captureStackTrace?: (target: object, constructor?: object) => void;
    };
    const errorCtor = Error as unknown as ErrorWithCaptureStack;
    if (typeof errorCtor.captureStackTrace === 'function') {
      errorCtor.captureStackTrace(this, StreamChunkParseError);
    }
  }
}

// ============================================
// env.openSocket —— WebSocket 长连接
// ============================================

/** WebSocket 连接选项。与浏览器原生 `WebSocket` 接近，但用结构化字段便于 SSR/test 实现。 */
export interface WebSocketOptions {
  /** 子协议（对应原生 `new WebSocket(url, protocols)`）。 */
  protocols?: string | string[];
  /** 请求头（原生 WebSocket 不支持，SSR/Node 实现可读取；playground 原生实现忽略）。 */
  headers?: Record<string, string>;
  /** 二进制消息类型，对应原生 `WebSocket.binaryType`。 */
  binaryType?: 'blob' | 'arraybuffer';
  /** abort 信号；触发后调用 `close()`，触发 `onclose`。 */
  signal?: AbortSignal;
}

/** WebSocket 连接句柄。结构化 event 替代 DOM `Event` 对象，避免 DOM 类型耦合。 */
export interface WebSocketConnection {
  readonly readyState: 'connecting' | 'open' | 'closing' | 'closed';
  send(data: string | ArrayBufferLike): void;
  close(code?: number, reason?: string): void;
  onopen: ((event: { type: 'open' }) => void) | null;
  onmessage: ((event: { type: 'message'; data: string | ArrayBufferLike }) => void) | null;
  onclose: ((event: { type: 'close'; code: number; reason: string }) => void) | null;
  onerror: ((event: { type: 'error'; error: unknown }) => void) | null;
}

/** `env.openSocket` 主接口：建立 WebSocket 长连接，返回结构化 `WebSocketConnection`。 */
export type WebSocketOpener = (
  url: string,
  options?: WebSocketOptions,
  ctx?: ApiRequestContext,
) => WebSocketConnection;

export interface ErrorMonitorPayload {
  phase: 'compile' | 'render' | 'action' | 'expression' | 'api';
  error: unknown;
  nodeId?: string;
  path?: SchemaPath;
  details?: Record<string, unknown>;
}

/**
 * `env.location` 主接口：host router 查询串的读写视图（hash 路由取 hash 内
 * query）。值域恒为 string；数组由消费方逗号 join，空值删键。
 */
export interface EnvLocation {
  /** 当前 URL 的查询参数（host router 视角）。 */
  getQuery(): Record<string, string>;
  /** Merge-patch 查询参数；值为 undefined 的键删除。缺省 replace，不产生 history 记录。 */
  setQuery(patch: Record<string, string | undefined>, options?: { replace?: boolean }): void;
}

/** `env.clipboard` 主接口：写入文本到系统剪贴板。失败时 reject。 */
export interface ClipboardWriter {
  writeText(text: string): Promise<void>;
}

export interface RendererEnv extends ExpressionExecutionEnv {
  fetcher: ApiFetcher;
  /**
   * 流式响应（SSE / NDJSON / chunked，自动按协议切分+按 chunkType 解析）。
   * 可选；host 不提供时调用方应回退到 `fetcher` + 轮询。使用前必须 capability check（`if (env.stream)`）。
   */
  stream?: StreamFetcher;
  /**
   * WebSocket 长连接。可选；host 不提供时调用方应回退或显示错误。
   * 使用前必须 capability check（`if (env.openSocket)`）。
   */
  openSocket?: WebSocketOpener;
  /**
   * 把当前视图送入宿主打印管线（`window.print` 型页面打印，区别于 web-print
   * 模板设计器轨道）。可选；host 不提供时 `print` action 返回失败并提示。
   * 使用前必须 capability check。评审来源：
   * docs/discussions/2026-09-26-host-channels-print-clipboard-download-toast-url.md
   */
  print?: () => void;
  /**
   * 系统剪贴板写入通道。可选；host 不提供或权限拒绝时 `copy` action 返回
   * 失败并提示（不静默假成功）。使用前必须 capability check。评审来源：
   * docs/discussions/2026-09-26-host-channels-print-clipboard-download-toast-url.md
   */
  clipboard?: ClipboardWriter;
  /**
   * host router 查询串读写通道（filter↔URL 深链）。可选；host 不提供时
   * `syncUrl` 静默关闭并提示一次。使用前必须 capability check。评审来源：
   * docs/discussions/2026-09-26-host-channels-print-clipboard-download-toast-url.md
   */
  location?: EnvLocation;
  notify: (level: 'info' | 'success' | 'warning' | 'error', message: string) => void;
  navigate?: (to: string | number, options?: { replace?: boolean }) => void;
  confirm?: (message: string, title?: string) => Promise<boolean>;
  alert?: (message: string, title?: string) => void;
  functions?: Record<string, (...args: unknown[]) => unknown>;
  filters?: Record<string, (input: unknown, ...args: unknown[]) => unknown>;
  importLoader?: ImportedLibraryLoader;
  resolveImportUrl?: (schemaUrl: string, from: string, options?: Record<string, unknown>) => string;
  resolveImportRevision?: (
    schemaUrl: string,
    from: string,
    resolvedUrl: string,
    options?: Record<string, unknown>,
  ) => string | undefined;

  /** Load a page schema by path. App provides caching, URL resolution, role filtering. */
  loadPage?: (path: string, signal?: AbortSignal) => Promise<SchemaInput>;
  /** Load a dict by name. App provides caching, URL resolution. Returns a DictBean. */
  loadDict?: (name: string, signal?: AbortSignal) => Promise<DictBean>;
  /** Permission check for `xui:roles` filtering. Returns true (allow-all) when absent. */
  hasRole?(role: string): boolean;
  /**
   * Host sink for schema-compile diagnostics collected while rendering with the
   * strict-validation switch on (plan 595). The render path reports every
   * diagnostic (any severity) through this channel; hosts can surface them in
   * a debug panel or forward to telemetry. Optional; when absent the renderer
   * falls back to `console.error`. INV-2 C 档扩充（optional + capability
   * check），评审来源 plan 595（五条标准走查见 renderer-env.md §4.3）。
   */
  reportSchemaDiagnostics?: (diagnostic: SchemaDiagnostic) => void;
  /** Current locale, used as a cache key segment for page/dict caches. */
  locale?: string;
}

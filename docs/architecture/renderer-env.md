# RendererEnv —— Host Transport Boundary

> **定位**：`RendererEnv` 接口的 owner doc。集中描述所有 env 字段、设计哲学、扩充流程。
> **强制性**：扩 `RendererEnv` 接口、新增 IO 类型、实现 host 默认 fetcher/stream/openSocket 等场景必须先读本文。

## 1. 设计哲学

低代码框架本质是**解释器**，它的"系统调用"由**宿主实现**而不是框架硬编码。框架只规定接口，具体实现交给宿主——这让同一套框架可以嵌入不同宿主环境（HTTP 库、路由库、鉴权方案、模块系统的选择权都留在宿主侧）。

`RendererEnv` 就是这套"系统调用"的契约。渲染器、runtime、action dispatcher 永不直接调浏览器/Node 全局 API（`fetch` / `WebSocket` / `localStorage` / `history.pushState` / 动态 `import()` 等），一律经 `env` 抽象。

这是 `docs/references/new-renderer-introduction-audit.md` INV-1 的根本依据。

## 2. env 字段全集

> **状态声明**：以下展示**目标态全集**。当前 `master` 分支 `packages/flux-core/src/types/renderer-api.ts` 的 `RendererEnv` 接口（live 锚点随字段追加下移，2026-10-17 位于 :219 起；QA.1-L3 Minor-4 刷新）已实施字段为：`fetcher / notify / navigate / confirm / alert / functions / filters / importLoader / resolveImportUrl / loadPage / loadDict / hasRole / locale / reportSchemaDiagnostics`。（`monitor` 已从 env 移除，改用 `<SchemaRenderer monitor>` prop，详见 `docs/architecture/flux-monitor.md`。）
>
> `stream` 与 `openSocket` 已于 2026-07-21 经 INV-2 评审通过，并于 2026-07-23 **落地实施**（接口 + playground 默认实现 + decorator hooks，见 §4.3 历史记录）。两个字段均 optional，向后兼容。使用方应 capability check（`if (env.stream) ...`）。

> 2026-09-26：`print` / `clipboard` / `location` 三字段经 INV-2 评审通过（契约文档 `docs/discussions/2026-09-26-host-channels-print-clipboard-download-toast-url.md`，plan 512 Phase 1 design gate），随 plan 512 实施；optional + capability check 同款。

```ts
export interface RendererEnv extends ExpressionExecutionEnv {
  // ===== 网络 IO =====
  fetcher: ApiFetcher; // HTTP 一次性请求（必填，已实施）
  stream?: StreamFetcher; // HTTP 流式响应（SSE/NDJSON/...，可选，2026-07-23 已实施）
  openSocket?: WebSocketOpener; // WebSocket 长连接（可选，2026-07-23 已实施）
  print?: () => void; // 宿主打印管线（可选，2026-09-26 已裁定，plan 512）
  clipboard?: ClipboardWriter; // 系统剪贴板写入（可选，2026-09-26 已裁定，plan 512）
  location?: EnvLocation; // host router 查询串读写（可选，2026-09-26 已裁定，plan 512）

  // ===== UI 反馈 =====
  notify: (level, message) => void; // Toast 通知（必填）
  confirm?: (message, title?) => Promise<boolean>; // 确认对话框
  alert?: (message, title?) => void; // 警告框

  // ===== 路由 =====
  navigate?: (to: string | number, options?) => void;

  // ===== 资源加载 =====
  loadPage?: (path: string, signal?) => Promise<SchemaInput>;
  loadDict?: (name: string, signal?) => Promise<DictBean>;

  // ===== 权限 =====
  hasRole?(role: string): boolean;

  // ===== 业务能力注入 =====
  importLoader?: ImportedLibraryLoader;
  resolveImportUrl?: (schemaUrl: string, from: string, options?) => string;

  // ===== 监控 =====
  // monitor 已移至 <SchemaRenderer monitor> prop（详见 docs/architecture/flux-monitor.md）

  // ===== 表达式扩展 =====
  functions?: Record<string, (...args: any[]) => any>;
  filters?: Record<string, (input: any, ...args: any[]) => any>;

  // ===== 元信息 =====
  locale?: string;
}
```

## 3. 字段规范

### 3.1 `fetcher: ApiFetcher`（必填，HTTP 一次性请求）

```ts
export type ApiFetcher = <T = unknown>(
  api: ExecutableApiRequest,
  ctx: ApiRequestContext,
) => Promise<ApiResponse<T>>;
```

- **职责**：发送 HTTP 请求并接收一次性响应（非流式）
- **自动处理**：URL 拼接（query/path 参数）/ body 序列化（按 `dataType`：json/form/data）/ response 解析（按 `responseType`：json/blob/text/arraybuffer）/ envelope 封装（`{ status, data, code, msg, errors, headers }`）
- **abort**：通过 `ctx.signal: AbortSignal`
- **owner doc**：`docs/architecture/api-data-source.md`、`docs/architecture/api-response-envelope.md`

### 3.2 `stream?: StreamFetcher`（可选，HTTP 流式响应）—— **2026-07-23 已实施**

```ts
export type StreamFetcher = <T = unknown>(
  api: StreamApiRequest,
  ctx: ApiRequestContext,
) => Promise<StreamFetchResult<T>>;

export type StreamApiRequest = ExecutableApiRequest & {
  streamProtocol?: StreamProtocol; // 'sse' | 'ndjson' | 'json-lines' | 'text' | 'raw'，默认 'sse'
  streamChunkType?: StreamChunkType; // 'json' | 'text' | 'blob' | 'arraybuffer'，默认 'json'
};

export interface StreamFetchResult<T = unknown> {
  response: Omit<ApiResponse, 'data'>; // 连接级元信息（与 fetcher envelope 同构，无 data）
  chunks: AsyncGenerator<T>; // 已切分+已解析的 chunk 流
}
```

- **职责**：发送 HTTP 请求并接收流式响应（SSE / NDJSON / chunked / 自定义协议）
- **抽象层次**：与 `fetcher` 同构（高层次抽象，不是低层字节管道）
- **自动处理**：URL/body 序列化（复用 fetcher 逻辑）+ chunk 切分（按 `streamProtocol`）+ chunk 解析（按 `streamChunkType`）+ SSE `[DONE]` 自动结束迭代
- **abort**：通过 `ctx.signal`；触发后 chunks 迭代自然结束
- **错误模型**：
  - 连接级错误：`response.status / code / msg / errors`，`status` 语义与全局 `ApiResponse` 一致（`api-response-envelope.md`）：**`status === 0` 是唯一成功值**。失败码域：HTTP 非 2xx → `status: <HTTP 码>`（HTTP 错误映射，`code:'http-error'`）；网络错误 → `status: -1, code:'network-error'`；连接期 abort → `status: -1, code:'aborted'`。消费方以 `status !== 0` 判失败（arm11 R1 收口，2026-12-10；不得用 HTTP 200 语义判定）
  - chunk 解析错误：抛 `StreamChunkParseError`（含 `chunkIndex` / `rawChunk` / `cause`），由调用方 `try/catch`
- **capability check**：使用前必须 `if (env.stream) { ... } else { fallback or error }`
- **评审来源**：`docs/discussions/2026-07-21-env-stream-and-websocket-extension.md`

#### 自动处理矩阵

| `streamProtocol`            | 如何切分                                                          | `streamChunkType: 'json'` 时                                  |
| --------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------- |
| `'sse'`（默认）             | 按 `\n\n` 切 event，提取 `data:` 行；处理 `data: [DONE]` 自动结束 | `JSON.parse(data)`                                            |
| `'ndjson'` / `'json-lines'` | 按 `\n` 切行；空行跳过                                            | `JSON.parse(line)`                                            |
| `'text'`                    | 按网络包到达分块                                                  | `String(chunk)`                                               |
| `'raw'`                     | 不切分                                                            | 返回 `Uint8Array`（与 `streamChunkType: 'arraybuffer'` 等价） |

#### 典型场景

- AI 对话流式响应（OpenAI / DeepSeek / Anthropic 等 SSE 协议）
- 实时日志推送（NDJSON）
- 服务器事件通知（SSE）
- 大文件分块下载（raw）

### 3.3 `openSocket?: WebSocketOpener`（可选，WebSocket 长连接）—— **2026-07-23 已实施**

```ts
export type WebSocketOpener = (
  url: string,
  options?: WebSocketOptions,
  ctx?: ApiRequestContext,
) => WebSocketConnection;

export interface WebSocketOptions {
  protocols?: string | string[];
  headers?: Record<string, string>;
  binaryType?: 'blob' | 'arraybuffer';
  signal?: AbortSignal;
}

export interface WebSocketConnection {
  readonly readyState: 'connecting' | 'open' | 'closing' | 'closed';
  send(data: string | ArrayBufferLike): void;
  close(code?: number, reason?: string): void;
  onopen: ((event: { type: 'open' }) => void) | null;
  onmessage: ((event: { type: 'message'; data: string | ArrayBufferLike }) => void) | null;
  onclose: ((event: { type: 'close'; code: number; reason: string }) => void) | null;
  onerror: ((event: { type: 'error'; error: unknown }) => void) | null;
}
```

- **职责**：建立 WebSocket 长连接
- **接口形态**：类浏览器原生 `WebSocket`，但用结构化 event 替代 DOM `Event` 对象（避免 DOM 类型耦合，便于 SSR/Node 实现）
- **abort**：通过 `options.signal`；触发后调用 `close()`，触发 `onclose`
- **错误模型**：通过 `onerror` + `onclose(code, reason)`（不经 ApiResponse envelope）
- **capability check**：使用前必须 `if (env.openSocket) { ... } else { fallback or error }`
- **典型场景**：IM 客服、协作编辑、实时游戏、双向消息推送

**使用边界（WI14，2026-12-21）**：`openSocket` 只是低层连接原语，不提供自动重连/退避（backoff）、seq/version 去重、背压、暂停、过期状态机；这些责任由消费方（领域 adapter）自持。使用前必须 capability check（`if (env.openSocket)`），缺失时走 fallback 或显式报错；消费方负责连接生命周期、事件句柄清理、abort/`signal`。现有先例：3D `IndustrialAdapter` + domain-local `ReconnectionManager`（`packages/flux-renderers-3d/src/data-source/industrial-adapter.ts`、`packages/flux-renderers-3d/src/data-source/reconnection-manager.ts`），以及 xlang debug 客户端（`packages/flux-xlang-debug/src/client/debug-client.ts`、`packages/flux-xlang-debug/src/assembly/xlang-debug-editor.tsx`）。评估结论与未来触发条件见 `docs/architecture/api-data-source.md` 的 `LiveDataSource / OpenSocket Evaluation (WI14)`。WI14 不改变本接口/实现。

### 3.4 `notify` / `confirm` / `alert`（UI 反馈）

```ts
notify: (level: 'info' | 'success' | 'warning' | 'error', message: string) => void;  // 必填
confirm?: (message: string, title?: string) => Promise<boolean>;
alert?: (message: string, title?: string) => void;
```

- **职责**：Toast / 确认框 / 警告框
- **owner doc**：`docs/architecture/api-data-source.md:134`（notify 错误归一）、`docs/architecture/variant-vocabulary.md:188`（level 命名规范）
- **禁止**：渲染器直调 `window.alert` / `window.confirm` / 第三方 toast 库

### 3.5 `navigate`（路由）

```ts
navigate?: (to: string | number, options?: { replace?: boolean }) => void;
```

- **职责**：路由跳转
- **owner doc**：`docs/architecture/api-data-source.md:154`（runtime 不绑路由，唯一导航入口）
- **禁止**：渲染器直调 `history.pushState` / `window.location`

### 3.6 `loadPage` / `loadDict`（资源加载）

```ts
loadPage?: (path: string, signal?: AbortSignal) => Promise<SchemaInput>;
loadDict?: (name: string, signal?: AbortSignal) => Promise<DictBean>;
```

- **owner doc**：`docs/architecture/flux-page-dict-loading-and-precompile.md:29`

### 3.7 `hasRole`（权限）

```ts
hasRole?(role: string): boolean;
```

- **职责**：仅供 `xui:roles` 编译期 UI 剪枝使用（配合显式挂载的 opt-in `createXuiRolesPlugin`），**不是**权限 enforcement，不新增权限字段（R1）
- **语义**：节点 `xui:roles` 列表按 `some` 任一命中即允许；未提供/缺省时插件 allow-all/no-op（fail-open，表示编译期 UI 剪枝未启用，不违反 R3；裁定见 `docs/architecture/security-design-requirements.md` "R3 × `xui:roles` fail-open adjudication"）
- **宿主责任**：管理员旁路等语义由宿主在 `hasRole` 内实现；`xui:roles` 隐藏不能替代服务端授权

### 3.8 `importLoader` / `resolveImportUrl`（业务能力注入）

```ts
importLoader?: ImportedLibraryLoader;
resolveImportUrl?: (schemaUrl: string, from: string, options?: Record<string, unknown>) => string;
```

- **owner doc**：`docs/architecture/module-cache-and-import-stack.md:139`
- **用途**：`xui:imports` 的 module 解析入口；同时产生 action namespace + 表达式 helper 两个 channel

### 3.9 `monitor`（已移除）

> `monitor` 已从 `RendererEnv` 移除，改用 `<SchemaRenderer monitor>` prop。详见 `docs/architecture/flux-monitor.md`。

### 3.10 `functions` / `filters`（表达式扩展）

```ts
functions?: Record<string, (...args: any[]) => any>;
filters?: Record<string, (input: any, ...args: any[]) => any>;
```

- **owner doc**：`docs/architecture/flux-formula.md`

### 3.11 `locale`（国际化）

```ts
locale?: string;
```

- 用作 page/dict 缓存的 key 之一

## 4. 扩充流程（INV-2）

当现有 env 能力不覆盖新场景（如未来需要 `env.storage` / `env.bluetooth` / `env.fileSystem`）时，按以下优先级处理：

| 优先级 | 方案                                             | 适用场景                                                                                        |
| ------ | ------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| **A**  | 用现有 env 能力组合                              | 能用 `fetcher` + adapter / 现有 import 解决                                                     |
| **B**  | 走 `env.importLoader` + `xui:imports` 注入连接器 | 业务连接器（自家网关、第三方 SDK、自定义协议）                                                  |
| **C**  | **经架构评审后扩充 `RendererEnv` 接口**          | 通用系统调用（3+ 不相关组件都需要、属于 host transport boundary、不能被 importLoader 优雅覆盖） |

### 4.1 C 档评审标准（5 条全满足）

- ✅ 通用性：3+ 个不相关组件都需要（不是某个业务组件专用）
- ✅ 属于 host transport boundary（系统调用，不是业务能力）
- ✅ 不能被 importLoader 优雅覆盖（import 适合"业务连接器"，env 适合"系统调用"）
- ✅ 跨多个 host 实现可统一抽象（web / SSR / test / 离线）
- ✅ 与现有 env 能力有强耦合（如 `fetch` + streaming 是同一抽象的两个 mode）

### 4.2 C 档评审流程（4 步）

1. **提案**：在 `docs/discussions/` 起草（参考 `2026-07-21-env-stream-and-websocket-extension.md` 范例），说明覆盖场景、为何 A/B 不够、提议的接口形状、向后兼容策略
2. **评审**：discussion 收集意见；通过后更新本文（`docs/architecture/renderer-env.md`）+ 相关 owner doc
3. **实现**：扩 `RendererEnv` 接口（`packages/flux-core/src/types/renderer-api.ts`）；为所有 host 实现（`apps/playground` 等）补默认实现
4. **兼容**：新字段必须 **optional**，不破坏现有 host

### 4.3 历史扩充记录

| 日期       | 字段                                                                                        | 评审来源                                                                          | 状态                                |
| ---------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------- |
| 2026-07-23 | `env.stream?: StreamFetcher`                                                                | `docs/discussions/2026-07-21-env-stream-and-websocket-extension.md`               | 已实施                              |
| 2026-07-23 | `env.openSocket?: WebSocketOpener`                                                          | 同上                                                                              | 已实施                              |
| 2026-09-26 | `env.print?: () => void` + `env.clipboard?: ClipboardWriter` + `env.location?: EnvLocation` | `docs/discussions/2026-09-26-host-channels-print-clipboard-download-toast-url.md` | 已实施（plan 512，2026-09-26 收口） |
| 2026-10-14 | `env.reportSchemaDiagnostics?: (diagnostic: SchemaDiagnostic) => void`                      | plan `docs/plans/595-schema-validation-enforcement-plan.md`（§4.1 五条走查见下）  | 已实施（2026-10-14）                |

#### `env.reportSchemaDiagnostics` §4.1 五条标准走查（2026-10-14）

1. **通用性**：≥3 个不相关消费面需要——playground 调试面板、CI/测试基线上报、宿主遥测/编辑器诊断面板；任何开启 `strictValidation` 的宿主都需要同一诊断出口。
2. **host transport boundary**：诊断外发是宿主可观测性边界（系统调用类），不是某个业务组件能力。
3. **不能被 importLoader 覆盖**：`importLoader` 注入的是 schema 依赖库连接器；诊断通道是渲染器→宿主方向的可观测性回传，方向与机制均不同。A 档组合（`notify`）语义不符——`notify` 是用户面 toast 语义，诊断是工具面事件流（逐条、含 severity/path/sourceLocation），混用会污染用户通知。
4. **跨 host 统一抽象**：web（dev 面板/console）、测试（内存收集断言）、SSR/Node（日志/上报）均可实现同一 `(diagnostic) => void` 签名。
5. **与现有 env 能力强耦合**：与 `strictValidation` 开关构成同一渲染期校验机制的两半（开关决定是否收集，通道决定外发到哪）；与 `notify`/`onActionError` 同属渲染器→宿主的错误面回传家族。

补充语义：optional + 使用前 capability check（`if (env.reportSchemaDiagnostics)`），缺省回退 `console.error` fallback reporter（编译器核心不直接拥有 console）。

## 5. Host 实现责任

每个 host 应用（`apps/playground` / SSR / test）必须为以下字段提供实现：

| 字段                    | 必填？  | playground 默认实现                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fetcher`               | ✅ 必填 | mock / 真实后端                                                                                                                                                                                                                                                                                                                                                         |
| `stream`                | 可选    | **已落地**（`apps/playground/src/env/stream-impl.ts`：`fetch` + `ReadableStream` + `TextDecoder`）                                                                                                                                                                                                                                                                      |
| `openSocket`            | 可选    | **已落地**（`apps/playground/src/env/socket-impl.ts`：代理浏览器原生 `WebSocket`）                                                                                                                                                                                                                                                                                      |
| `notify`                | ✅ 必填 | `@nop-chaos/ui` 的 `toast()`。toast 渲染层须 **app-shell 单例常驻**（route/页面卸载不死，页面与 host 组件不得自挂 `<Toaster/>`——双 viewport 会重复渲染每条 toast；宿主约定出处 `docs/discussions/2026-09-26-host-channels-print-clipboard-download-toast-url.md` §4，playground 落点见 `docs/architecture/playground-experience.md` Core Rule 6；QA.1-L3 Minor-3 补记） |
| `confirm` / `alert`     | 可选    | `@nop-chaos/ui` 的 Dialog                                                                                                                                                                                                                                                                                                                                               |
| `navigate`              | 可选    | 基于 `history` 或路由库                                                                                                                                                                                                                                                                                                                                                 |
| `loadPage` / `loadDict` | 可选    | 后端 API 或本地 mock                                                                                                                                                                                                                                                                                                                                                    |
| `print`                 | 可选    | `window.print()` 代理（plan 512）                                                                                                                                                                                                                                                                                                                                       |
| `clipboard`             | 可选    | `navigator.clipboard.writeText` 代理（plan 512）                                                                                                                                                                                                                                                                                                                        |
| `location`              | 可选    | hash/history router 查询串读写（plan 512；SSR 用静态桩）                                                                                                                                                                                                                                                                                                                |
| `hasRole`               | 可选    | 缺省 allow-all                                                                                                                                                                                                                                                                                                                                                          |
| `importLoader`          | 可选    | 静态注册表或动态 `import()`                                                                                                                                                                                                                                                                                                                                             |
| `monitor`               | 已移除  | 改用 `<SchemaRenderer monitor>` prop（见 `flux-monitor.md`）                                                                                                                                                                                                                                                                                                            |
| `functions` / `filters` | 可选    | 静态注册表                                                                                                                                                                                                                                                                                                                                                              |
| `locale`                | 可选    | i18n 库                                                                                                                                                                                                                                                                                                                                                                 |

## 6. 渲染器/RUNTIME 使用规则（强制）

1. **永不直调**：`fetch` / `XMLHttpRequest` / `axios` / `WebSocket` / `EventSource` / `RTCPeerConnection` / `localStorage` / `sessionStorage` / `IndexedDB` / `history.pushState` / `window.open` / 动态远程 `import()`
2. **必须经 env**：所有 IO 经对应字段（fetcher / stream / openSocket / loadPage / loadDict / navigate / notify / confirm / alert / hasRole / importLoader）
3. **必填字段使用前不检查**（`fetcher` / `notify` 保证存在）；**可选字段使用前必须 capability check**（`if (env.stream) ...`）
4. **env 引用稳定性**：渲染器内部 state（如复杂组件的 engine / store）不应因 env 引用变化而重建（用 `useRef` lazy init + 适配层）

详见 `docs/references/new-renderer-introduction-audit.md` INV-1。

## 7. 与其他 owner doc 的关系

本文是 **`RendererEnv` 字段全集与扩充流程**的 owner doc，不重复字段细节：

| 关注点                                               | 看                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------- |
| 渲染器契约 / `useRendererEnv` hook                   | `docs/architecture/renderer-runtime.md`                             |
| `fetcher` 的 host transport boundary 描述            | `docs/architecture/api-data-source.md`                              |
| org 族数据面契约（org 协议；INV-2 A 档裁定不扩 env） | `docs/architecture/org-data-source-protocol.md`                     |
| `ApiResponse` envelope                               | `docs/architecture/api-response-envelope.md`                        |
| `loadPage` / `loadDict` 接口                         | `docs/architecture/flux-page-dict-loading-and-precompile.md`        |
| `importLoader` / `resolveImportUrl`                  | `docs/architecture/module-cache-and-import-stack.md`                |
| `monitor` 在性能诊断中的角色                         | `docs/architecture/flux-monitor.md`                                 |
| `functions` / `filters` 表达式扩展                   | `docs/architecture/flux-formula.md`                                 |
| 设计哲学（为什么 IO 经 env）                         | `docs/articles/flux-design-introduction.md:606`                     |
| Runtime requirements（环境稳定性 / 域私有通道）      | `docs/low-code-dsl-runtime-requirements.md`                         |
| INV-1 / INV-2 原则审计                               | `docs/references/new-renderer-introduction-audit.md`                |
| 2026-07-21 stream / openSocket 评审                  | `docs/discussions/2026-07-21-env-stream-and-websocket-extension.md` |

## 8. env 装饰器（decorator）

`decorateRendererEnv(env, hooks)`（`packages/flux-core/src/utils/renderer-env.ts:52`，hooks 契约 `RendererEnvDecoratorHooks` 同文件 :12）允许在不替换 env 的情况下包装 `fetcher` / `notify` / `navigate` / `stream` / `openSocket`：

```ts
const decorated = decorateRendererEnv(env, {
  fetcher: (next, api, ctx) => {
    console.log('outgoing request', api);
    return next(api, ctx);
  },
});
```

用途：debugger 拦截 / 审计日志 / 错误转换 / A/B 测试。

> **已解决（2026-07-23）**：`RendererEnvDecoratorHooks` 已扩 `stream?` / `openSocket?` hook（随 P-1 实施 `env.stream` / `env.openSocket` 同步落地）。debugger 现可拦截流式调用与 WebSocket 连接，监控盲区已消除。

## 9. 待裁定项

以下能力当前**未**纳入 env，由 INV-2 评审流程处理：

- **本地持久化**（`localStorage` / `IndexedDB` 统一抽象）：当前由 host 经 `xui:imports` 注入 storage adapter（B 档）；机制二：包内注入槽位（word-editor-core `setDocumentStorage(adapter | null)`，宿主 app 接线——PU-01 终选案，2026-12-26 wave-2 落地）；不扩 env
- **文件系统访问**（File System Access API / Node fs）：跨 host 场景暂无强需求
- **蓝牙 / USB / 串口等设备 IO**：暂无需求

如未来 3+ 不相关组件都需要这些能力，按 §4 流程走 C 档评审。

## SSR：显式 non-goal（2026-10-27，plan 778）

- **裁定**：SSR 不是支持目标。全仓零 `renderToString` / `hydrateRoot`；无 SSR 宿主需求记录；3d/map/scada/code-editor 等 DOM 重依赖渲染器族天然不可服务端渲染。
- **保留的设计约束**：本文件既有的 host 抽象条款不变——host 实现继续不假设 DOM（WebSocket 结构化事件、diagnostic 签名、`location` 静态桩等）。新增渲染器不因本裁定放松对 env 抽象的使用。
- **翻转条件**：出现需要 SSR 的宿主需求。届时以分包 `window`/`document` 直接访问清单为起点，起草"破坏点清单 + 冒烟范围"的 successor plan。

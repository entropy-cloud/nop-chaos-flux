# 错误处理

> Flux 错误处理分三层：**编译期**（schema diagnostics）、**运行时 action 错误**（链式恢复 + notify + 宿主回调）、**React 渲染错误**（节点级 + 根级 Error Boundary）。失败后默认行为已较完备，宿主主要通过 `onActionError` prop、`plugins[].onError`、`monitor` prop（error 事件，见 `16-monitor.md`）与 schema 内 `onError` / `onSettled` / `messages` 等点接入。

---

## 三层总览

| 层                | 触发场景                                          | 默认行为                                                                     | 主要接入点                                                                                 |
| ----------------- | ------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **编译期**        | schema 编译产生 error 级 diagnostic               | 收集到 runtime；测试/E2E fail-fast；生产 strict 下渲染期 throw，否则占位降级 | `strictValidation` prop + `__FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__` 开关                       |
| **运行时 action** | action runner throw / HTTP 业务失败 / 子链 throw  | 单次 `env.notify('error', msg)`；调 `onActionError` + 每个 `plugin.onError`  | `<SchemaRenderer onActionError>` / `plugins` / schema `onError` / `onSettled` / `messages` |
| **React 渲染**    | 节点 render throw（含 when/visible 表达式 throw） | 节点级 fallback Alert；未捕获则根级 fallback                                 | 自动 `NodeErrorBoundary` + `SchemaRootErrorBoundary`（均同步 emit monitor）                |

---

## React Error Boundary（自动）

flux 内置两个 boundary，**无需宿主配置**：

### `NodeErrorBoundary`（节点级）

- 实现：`packages/flux-react/src/node-error-boundary.tsx:146-202`
- 包裹**每个节点**（`packages/flux-react/src/node-renderer.tsx:211`）
- 同时包裹 dialog/drawer 的 title/header/body/footer/actions（`packages/flux-react/src/surface-chrome-shell.tsx:23` 的 `SurfaceBodyBoundary`）
- Fallback：红色 Alert（`data-slot="node-error"`）显示 `nodeId: <message>` + retry 按钮（重置自身 state）
- `componentDidCatch`：`console.error` + emit monitor `{ type: 'error', phase: 'render', nodeId }`（`:150-154`）

### `SchemaRootErrorBoundary`（根级）

- 实现：`packages/flux-react/src/node-error-boundary.tsx:102-144`
- 包裹整棵编译后的 schema 树（`packages/flux-react/src/schema-renderer.tsx:582`，位于 `MonitorContext` 内）
- Fallback：红色 Alert（`data-slot="schema-root-error"`）显示 `Schema render failed: <msg>` + retry 按钮（`attemptKey++` 强制 remount 子树）
- `componentDidCatch`：`console.error` + emit monitor `{ type: 'error', phase: 'render' }`（`:109-112`）

### 创建期错误（非 boundary）

- runtime/page/surface 创建失败 → `creation` memo 捕获为 `{ ok:false, error }` → 渲染 `<SchemaRootError>`（`packages/flux-react/src/schema-renderer.tsx:566-567`）；并经 effect emit monitor `{ type:'error', phase:'render', details:{ source:'runtime-creation' } }`（`packages/flux-react/src/schema-renderer.tsx:327-345`）
- schema import 预加载失败 → 渲染 `<SchemaRootError>` + 走 `reportImportFailure`（`packages/flux-core/src/utils/import-failure.ts`）调 `env.notify('error', message)`（每个 error 只报一次，`__fluxImportReported` 标记去重）

> flux **不存在** `FluxErrorBoundary` / `RendererErrorBoundary` / `GlobalErrorBoundary` 命名导出。markdown-editor 渲染器内有私有 `PreviewBoundary`（`packages/flux-renderers-form/src/renderers/markdown-editor-renderer.tsx:203`），不通用。

### 已知行为

- monitor 事件经 `MonitorContext` 送达两个 boundary；emit 是 fire-and-forget——monitor 自身 throw 被吞掉并 `console.warn`（`packages/flux-react/src/monitor-emit.ts`）
- 表达式 `${when}` / `${visible}` / `${hidden}` 求值 throw 会冒泡到 React render，**被 `NodeErrorBoundary` 捕获**（不是吞掉）

---

## Action 错误：默认行为

### 触发链路

```
event → runtime.dispatch（packages/flux-action-core/src/action-dispatcher/action-execution.ts 的 dispatch）
  └─ for each action（runActionWithDebounce → runSingleAction，action-execution-pipeline.ts）:
       ├─ try { runner(...) }
       │     ├─ AbortError → cancelled result（不 notify，不上报）
       │     └─ runner throw → catch
       │           ├─ reportActionError（action-diagnostics.ts）
       │           │     ├─ ctx.onActionError?.(err, ctx)   ← 独立 try/catch；
       │           │     │    回调自身 throw → monitor { type:'error', phase:'action',
       │           │    │      details:{ source:'onActionError-hook' } } 兜底
       │           │     └─ for each plugin: plugin.onError?. ← 独立 try/catch
       │           └─ result = { ok:false, error }（记入 caughtFailureResults WeakSet）
       ├─ onError 分支（失败时；子链内 ${error.message} 可用）
       ├─ onSettled 分支（成功或失败都执行；子链 throw → reportActionError + env.notify，
       │    仅挂 settledError 到主结果）
       ├─ reportUnhandledFailureClass（action-diagnostics.ts）
       │     └─ 未处理（无 onError、非 failureHandled、非合成事件，
       │        且 caught 结果已有诊断通道接收时不重复）→ env.notify('error', msg) ← 单次
       └─ !continueOnError && failure → return（链终止）
```

合成事件名单（`actionError` / `actionSettled` / `actionSettledError`）是具名导出常量 `SYNTHETIC_BRANCH_EVENT_TYPES`（`packages/flux-action-core/src/action-dispatcher/action-diagnostics.ts`，单一事实源）——子链分支事件不再重复 notify。

### HTTP 业务失败的特别处理

`status !== 0` 的 `ApiResponse`：

- 在 `packages/flux-runtime/src/async-data/request-runtime.ts` throw `createApiResponseError`
- 被 `packages/flux-runtime/src/runtime-action-helpers.ts` 的 `isHttpResponseFailure` 命中后转 `{ ok:false, error }`，**不 re-throw**
- 由顶层 dispatcher 经 `reportUnhandledFailureClass` 调用 `env.notify('error', msg)` **正好一次**

错误消息优先级（`createApiResponseError`，`packages/flux-runtime/src/async-data/request-runtime.ts:85-112`）：

1. `response.msg`（top-level ApiResponse 字段）
2. `response.data.message` → `response.data.msg`
3. 兜底 `Request failed (status=X[, code=Y])`

基础设施错误（网络断、adaptor 编译失败等非 HTTP-failure）：**不命中** `isHttpResponseFailure` → re-throw → `runSingleAction` catch → `reportActionError`。

### Form submit loading 总是重置

`executeFormSubmit` 的 `finally` 块（`packages/flux-runtime/src/form-runtime-submit-flow.ts`）无论成功/失败/cancelled 都调 `setIsSubmitting(false)` + `store.setSubmitting(false)`。

### Data source 失败状态

`toErrorDataSourceState`（`packages/flux-runtime/src/async-data/api-data-source-controller-helpers.ts`）：`fetchStatus` 回 `idle`，整体 `status` 视是否已有数据决定（有数据保持原 `status` 且标 `stale`，无数据变 `error`）。

---

## Action 链错误处理（schema 层）

| 字段                      | 作用                                                                                                               | 默认              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------- |
| `onError`                 | 当前 action 失败类结果时递归 dispatch；子链内 `${error.message}` 可用                                              | 失败终止链        |
| `onSettled`               | 成功或失败都执行（除非 skipped/neutral）；子链 throw 会 `reportActionError` + notify，仅挂 `settledError` 到主结果 | 不执行            |
| `continueOnError`         | 失败时是否继续下一个 action                                                                                        | `false`（链终止） |
| `messages.success/failed` | 自动 toast，**与 then/onError 并行独立**                                                                           | 不显示            |
| `confirmText`             | 执行前二次确认文案                                                                                                 | 直接执行          |

```jsonc
{
  "action": "ajax",
  "args": { "url": "/api/save", "method": "post" },
  "messages": { "success": "保存成功", "failed": "保存失败" },
  "onError": {
    "action": "showToast",
    "args": { "level": "error", "message": "${error.message}" },
  },
  "onSettled": { "action": "closeSurface" },
}
```

> 非 Error 的失败载荷（`{ValidationError[]}`、`{message}` 等）经 `describeActionFailure`（`packages/flux-action-core/src/action-dispatcher/action-diagnostics.ts`）转成用户可读文本，避免 toast 显示 `[object Object]`。

### `failureHandled` 去重

`runFailureLifecycleHandler`（`packages/flux-runtime/src/form-runtime-submit-flow.ts:104-135`）：`onSubmitError` / `onValidateError` handler 存在且执行完成（返回结果或抛错被接住）时，失败结果被标记 `failureHandled: true`，`reportUnhandledFailureClass` 见此标记即跳过 `env.notify`。handler 未配置时结果原样返回，仍走默认 notify。ajax 的 `messages.failed` toast（`packages/flux-runtime/src/runtime-action-helpers.ts:179`）同样以 `failureHandled` 抑制 dispatcher 的通用失败 toast。

---

## 编译期 diagnostics

### strict 模式判定（`packages/flux-core/src/strict-mode.ts:63-79` `isStrictValidationEnabled`）

按优先级查找：

1. `<SchemaRenderer strictValidation={...}>` 显式 prop
2. `globalThis.__FLUX_STRICT_VALIDATION__`
3. `process.env.__FLUX_STRICT_VALIDATION__`
4. `window.localStorage.__FLUX_STRICT_VALIDATION__`
5. URL param `?strictValidation=true`
6. `import.meta.env.DEV === true`
7. 默认 `false`

### strict 效果

- **未知属性诊断**（`packages/flux-compiler/src/schema-compiler/shape-validation-node-fields.ts`）：`unknownPropPolicy: 'closed'` 的渲染器，未知属性在 strict 下报 `unknown-property` error（非 strict 按 `unknownBarePropertyPolicy` 报 warning）；未声明 policy / `open` 的渲染器仅在 strict 下报 warning，不升级为 error
- **action selector 校验升级**：`packages/flux-compiler/src/schema-compiler/action-selector-validation.ts`（非 strict → warning，strict → error）
- strict 编译路径走 diagnostics 收集（`continueOnError: true` 不中断降级渲染），诊断经 `env.reportSchemaDiagnostics` 上报（缺省按 severity 落 console：error → `console.error`，warning/info → `console.warn`）

### 让 diagnostic 真正 throw

`__FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__`（`packages/flux-core/src/strict-mode.ts:81-108` `shouldFailOnSchemaDiagnostics`）判定 true 的条件（显式 global/env 开关优先，缺省看环境）：

- `globalThis.__FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__ === true`（可显式置 `false` 关掉）
- `process.env.__FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__ === 'true'`
- 缺省：`process.env.VITEST === 'true'`（`PLAYWRIGHT` 探测已移除（2026-12-22 起）；非 vitest 流程需要 fail-fast 时显式设 `__FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__: 'true'`）

开启后的 fail-fast 分三条路径（gate 均为 `strictMode && shouldFailOnSchemaDiagnostics()`）：

1. **显式编译入口**（不走 React 渲染）：`packages/flux-compiler/src/schema-compiler.ts:53-71` 的 `throwIfSchemaDiagnosticsFailed` 在 `continueOnError: false` 时收集 error 级 diagnostic 并抛 `Error('Schema compile diagnostics failed: ...')`。`<SchemaRenderer>` 的编译路径强制 `continueOnError: true`，该函数在渲染路径不触发。
2. **渲染路径的 schema 编译**：`packages/flux-react/src/render-nodes.tsx:183` 的 `normalizeNodeInput` 收集 error 级诊断，编译完成后在 `finishCompile`（`:218-228`）抛 `Schema compile diagnostics failed: ...`，作为渲染错误被 `SchemaRootErrorBoundary` 捕获为根级 fallback；`<SchemaRenderer>` 根 schema 的编译 memo（`packages/flux-react/src/schema-renderer.tsx:92-129`）同样收集并 throw，失败经 `reportImportFailure` → `env.notify('error', 'Schema compilation failed')` 上报，UI 渲染 **error 样式占位**（`<SchemaRootCompileError>`：`data-slot="schema-root-error"`、`data-mode="error"`，文案 `Schema compile failed: …`；只有 import 预加载中才渲染 loading 态 `schema-root-status` + `Schema is preparing.`），不向调用方抛出。
3. **根级 `error` 编译节点**（降级产物）在渲染尾处理（`packages/flux-react/src/render-nodes.tsx:617-630`）：同一 gate 抛 `Schema compile failed: ...`；否则渲染 `CompileErrorPlaceholder`（`data-flux-compile-error` 锚点 + emit monitor `{ type:'error', phase:'compile' }`）。

契约测试：`packages/flux-react/src/__tests__/render-diagnostics-fail-fast.test.tsx`。

> `<SchemaRootCompileError>` 渲染占位的权威描述（锚点、文案、loading 态）见 `16-monitor.md`「触发时机」节；本节只讲 fail-fast 判定链路。

运行时 API：`setStrictValidationGlobal(enabled)` / `setFailOnSchemaDiagnosticsGlobal(enabled)`（`packages/flux-core/src/strict-mode.ts:110-124`）。Debugger controller 当前只接入了前者（`packages/nop-debugger/src/controller.ts:667` 的 `setStrictMode` 调 `setStrictValidationGlobal`），后者未接入。

---

## 表单校验错误

`ValidationError`（`packages/flux-core/src/types/validation.ts`）：

```ts
interface ValidationError {
  path: string;
  message: string;
  rule: ValidationRule['kind'];
  ruleId?: string;
  ownerPath?: string;
  cause?: unknown;
  sourceKind?:
    | 'field'
    | 'object'
    | 'array'
    | 'row'
    | 'scope-root'
    | 'external'
    | 'runtime-overlay'
    | 'runtime-opaque'
    | 'form'
    | 'runtime-registration';
  relatedPaths?: string[];
}
```

UI 显示路径：

1. **存储**：form store `fieldStates[path].errors: ValidationError[]`
2. **selector**：`useCurrentFormErrors` / `useCurrentFormError` / `useFieldError` / `useOwnedFieldState`
3. **显示判定**：`shouldShowFieldError(behavior, { touched, dirty, visited, submitting, submitAttempted })`（`packages/flux-react/src/field-error-visibility.ts`；调用方 `packages/flux-renderers-form/src/field-utils/field-presentation.tsx` 与 `packages/flux-renderers-form/src/field-utils/field-reading.tsx`）
4. **渲染**：`FieldError`（`packages/flux-renderers-form/src/renderers/shared/error.tsx`）—— `<span data-slot="field-error" role="alert" aria-live="assertive">`
5. **显示时机**：`showErrorOn` 控制（`touched` / `dirty` / `visited` / `submit`，默认 `['touched', 'submit']`）

所有 input 渲染器自动设 `aria-invalid` / `aria-describedby` / `aria-errormessage`。

### 外部（服务端字段）错误

`ApiResponse.errors: Record<string, string>` 由 form owner 通过 `applyExternalErrors` 注入（`packages/flux-core/src/types/runtime.ts`，实现 `packages/flux-runtime/src/form-runtime-owner.ts`）。

---

## 默认行为 vs 可定制项

### Flux 默认提供

- 节点级 + 根级 React Error Boundary（单节点失败不影响整页），且都 emit monitor error 事件
- action 失败的统一 catch + `reportActionError`（调宿主回调 + 每个 plugin；回调自失败有 monitor 兜底）
- HTTP 业务失败自动 `env.notify('error', msg)` **正好一次**
- Form submit 后总是重置 `isSubmitting`；data source 失败后 `fetchStatus` 总是回 `idle`
- 校验错误的 store/selector + `showErrorOn` 判定 + `FieldError` ARIA-friendly fallback
- 编译期 schema diagnostics 收集（strict 模式可升级 severity；fail-fast 环境渲染期 throw）

### 宿主 / Schema 作者可定制

| 定制点                      | 途径                                                                                                              | 默认                                                               |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 全局动作错误监控            | `<SchemaRenderer onActionError={(err, ctx) => ...}>`                                                              | undefined（不调用）                                                |
| 错误监控插件                | `<SchemaRenderer plugins={[{ onError }]}>`                                                                        | 空数组                                                             |
| Toast UI                    | `env.notify(level, message)` 实现                                                                                 | **必填**，宿主自带                                                 |
| 遥测监控（error 事件）      | `<SchemaRenderer monitor={(event) => ...}>`                                                                       | undefined（不记录），见 `16-monitor.md`                            |
| Schema 内 action 错误恢复   | `onError` / `onSettled` / `continueOnError: true`                                                                 | 失败即链终止                                                       |
| 自动 toast 文案             | `messages: { success, failed }`                                                                                   | 不显示                                                             |
| responseAdaptor 错误兜底    | error 响应上 adaptor throw → `console.warn` + adaptorError 挂到 thrown error 的 `cause`，仍用原始 body 组错误消息 | 透明                                                               |
| 字段错误显示时机            | `showErrorOn`（`touched` / `dirty` / `visited` / `submit`）                                                       | `['touched', 'submit']`                                            |
| 校验失败 / 提交失败 handler | form 的 `onValidateError` / `onSubmitError`                                                                       | 未配置 → 默认 notify；配置且执行 → 标 `failureHandled` 不再 notify |
| strictValidation            | prop / globalThis / localStorage / URL param / DEV                                                                | DEV 模式 true，prod false                                          |
| fail-on-diagnostics         | `globalThis.__FLUX_FAIL_ON_SCHEMA_DIAGNOSTICS__ = true`                                                           | 测试/E2E 环境自动 true，prod false                                 |
| Debugger 一键开 strict      | `nop-debugger` controller `setStrictMode(true)`                                                                   | 用户操作                                                           |

---

## 已知缺口

- **Monitor 仅实现 `error` 变体**：动作生命周期（start/end）、API 请求/响应、渲染生命周期等事件族未接入（`packages/flux-core/src/types/monitor.ts` 只定义 `RendererMonitorErrorEvent`；见 `16-monitor.md`）。

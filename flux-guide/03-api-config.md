# API 配置

> **一句话**：Flux 没有组件级 `api` 字段。HTTP 请求一律由 `ajax` 动作（或 `data-source`）发出，API 配置就是它的 `args` 对象（类型 `ApiSchema`）。

> 源码：类型 `packages/flux-core/src/types/schema-base-types.ts`（`ApiSchema` / `OperationControlConfig`）· 请求管线 `packages/flux-runtime/src/async-data/request-runtime.ts`

---

## 1. 写法

```jsonc
// 动作
{ "action": "ajax", "args": { "url": "/api/users" } }

// 带方法、请求体、查询参数
{
  "action": "ajax",
  "args": {
    "url": "/api/users",
    "method": "POST",
    "data": { "name": "${name | TRIM}" },
    "params": { "page": "${page}" },
  },
}

// 数据源用同一结构
{ "type": "data-source", "name": "users", "action": "ajax", "args": { "url": "/api/users" } }
```

`args` 必须是对象且 `url` 必填。写成 `"api": "/x"`、`"args": "/x"`、`"args": "post:/x"` 都是编译错误（`invalid-action-shape`）。`args` 里的字符串值照常支持[表达式](02-expression-syntax.md)。

---

## 2. 字段

| 字段               | 类型                                  | 说明                                                                                                      |
| ------------------ | ------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `url`              | `string`（必填）                      | 接口地址                                                                                                  |
| `method`           | `string`                              | HTTP 方法，缺省为 `GET`                                                                                   |
| `data`             | `any`                                 | 请求体。为对象时与 `includeScope` 抽取的字段合并，`data` 优先                                             |
| `params`           | `object`                              | 追加到 URL 查询串：数组逐项重复（`a=1&a=2`），对象 JSON 序列化，`null` / `undefined` 省略；非对象值被忽略 |
| `headers`          | `Record<string, string>`              | 请求头                                                                                                    |
| `includeScope`     | `'*'` \| `string[]`                   | 从当前作用域取字段并入请求体；`'*'` 取本层作用域自有数据（不含父级）                                      |
| `selection`        | `string`                              | 逗号分隔的字段名，原样随请求透传，由后端按需做字段投影（约定字段）                                        |
| `dataType`         | `'json'` \| `'form-data'` \| `'form'` | 请求体编码，默认 `json`                                                                                   |
| `responseType`     | `'json'` \| `'blob'` \| `'text'`      | 响应体类型，默认 `json`；下载用 `blob`                                                                    |
| `downloadFileName` | `string`                              | `blob` 下载时的文件名                                                                                     |
| `requestAdaptor`   | `string`（表达式）                    | 发送前改写请求配置，见 §4                                                                                 |
| `responseAdaptor`  | `string`（表达式）                    | 转换响应数据，见 §4                                                                                       |

---

## 3. 处理流程与响应信封

```
求值 args 表达式 → includeScope + data 合并为请求体 → params 拼入 URL
→ requestAdaptor → env.fetcher → 校验信封 → responseAdaptor → 作为动作结果的 data
```

`env.fetcher` 必须返回统一信封：

| 字段              | 说明                                                                            |
| ----------------- | ------------------------------------------------------------------------------- |
| `status`          | `0` 成功，其余一律失败。约定：HTTP 非 2xx → HTTP 状态码；网络错误 / 中止 → `-1` |
| `data`            | 业务数据（失败时可为 `null`），仅在 `status === 0` 时读取                       |
| `msg` / `code`    | 人类可读错误信息 / 错误码                                                       |
| `errors`          | 字段级错误：`{ "字段路径": "信息" }`                                            |
| `headers` / `raw` | 可选。响应头（`download` 动作从 `content-disposition` 取文件名）/ 原始响应      |

- 成功：`responseAdaptor` 的结果（未配置则为 `data`）成为动作结果 `{ ok: true, data }`，传给后续 `then`——分支里用 `result.data` 读取。
- 失败（`status !== 0`）：动作结果为 `{ ok: false, error }`，走 `onError`——分支里用 `error` 读取。错误信息的取法：信封顶层 `msg` → `data.message` / `data.msg` → `Request failed (status=…)`（有 `code` 时附 `code=…`）；`error` 上还带 `status`、`code`、`errors`、`responseData`。未处理时由动作系统统一提示错误（见 [04-action-system.md](04-action-system.md)）。`responseAdaptor` 在失败时同样执行，用于整理后端错误信息。

---

## 4. 适配器是表达式，不是 JS 代码

> 源码：`packages/flux-runtime/src/async-data/request-runtime-adaptor.ts`

`requestAdaptor` / `responseAdaptor` 用[表达式语法](02-expression-syntax.md)编写并求值（整个字符串就是一个表达式，不加 `${}`）。开头的 `return ` 与结尾的 `;` 会被剥掉，但**不支持赋值语句、不支持展开运算符**。

### `requestAdaptor` — 改写请求配置

可用变量：`api`（当前请求配置）、`data`（请求体）、`headers`（请求头）、`scope`（作用域，作用域变量**只能经 `scope.xxx` 访问**，裸标识符取不到）。**必须返回对象**，结果浅合并进请求配置。

```jsonc
// 加鉴权头（token 来自作用域）
{ "url": "/api/secure", "requestAdaptor": "{ headers: { Authorization: 'Bearer ' + scope.token } }" }

// 替换请求体（headers 会整体覆盖，需要保留的键请一并写出）
{
  "url": "/api/save",
  "method": "POST",
  "data": { "name": "${name}" },
  "requestAdaptor": "{ data: { name: data.name, savedAt: $Date.now() } }",
}
```

### `responseAdaptor` — 转换响应数据

可用变量：`payload` / `response`（响应的 `data`）、`api`（实际发出的请求）、`status`、`scope`（作用域变量经 `scope.xxx` 访问）。返回值即动作结果的 `data`。

```jsonc
// 后端 { code: 0, result: { list: [...], total: 100 } } → { items, total }
{
  "url": "/api/users",
  "responseAdaptor": "{ items: payload.result.list, total: payload.result.total }",
}

// 只取一层
{ "url": "/api/detail", "responseAdaptor": "payload.data" }
```

---

## 5. 请求控制

> 源码：`packages/flux-runtime/src/runtime-action-helpers.ts`（ajax 处理器）

写在动作的 `control` 里（`timeout` / `retry` / `debounce` 也可直接写在动作顶层）：

```jsonc
{
  "action": "ajax",
  "args": { "url": "/api/save", "method": "POST" },
  "control": {
    "timeout": 10000,
    "retry": { "times": 3, "delay": 1000, "strategy": "exponential", "maxDelay": 8000 },
    "dedup": "cancel-previous",
  },
}
```

| 字段                                              | 说明                                                                                                                                                                 |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `timeout`                                         | 超时（ms）                                                                                                                                                           |
| `retry.times` / `delay` / `strategy` / `maxDelay` | 重试次数、首次间隔（ms）、`fixed` 或 `exponential`（指数退避）、退避上限                                                                                             |
| `debounce` / `throttle`                           | 防抖 / 节流（ms）                                                                                                                                                    |
| `dedup`                                           | 同一请求键（作用域归属 + 动作名 + method + url + data + headers）的去重策略：`cancel-previous`（默认，取消上一个）/ `parallel`（并行）/ `ignore-new`（复用在途请求） |
| `cacheTTL` / `cacheKey`                           | 结果缓存（ms）与缓存键；仅对 `GET` / `HEAD` / `OPTIONS` 生效；走 runtime 内建 apiCache 共享管线（与 schema-fetch 共用，普通 ajax 派发同样生效）                      |

通用控制字段（`when`、`then`、`onError`、`parallel`…）见 [04-action-system.md](04-action-system.md)。

---

## 6. 反馈与确认

```jsonc
// 自动提示：成功 / 失败各弹一次（文案按作用域求值），与 then / onError 互不影响；用户取消（confirmText 拒绝）两者都不弹；
// failed 会取代系统的默认错误提示
{
  "action": "ajax",
  "args": { "url": "/api/save", "method": "POST" },
  "messages": { "success": "保存成功", "failed": "保存失败" },
}

// 执行前二次确认；用户取消则动作以「已取消」结束
{
  "action": "ajax",
  "args": { "url": "/api/remove", "method": "POST" },
  "confirmText": "确认删除该记录？",
}
```

---

## 7. 宿主侧：提供 fetcher

`createDefaultEnv()` 自带的 `fetcher` 是空桩（不发请求，恒返回 `{ status: 0, data: null }`），**宿主必须提供真实实现**并映射成 §3 的信封：

```ts
import type { ApiRequestContext, ExecutableApiRequest } from '@nop-chaos/flux-core';

const fetcher = async <T>(api: ExecutableApiRequest, ctx: ApiRequestContext) => {
  try {
    const response = await fetch(api.url, {
      method: api.method ?? 'GET',
      headers: api.headers,
      body: api.data == null ? undefined : JSON.stringify(api.data),
      signal: ctx.signal,
    });
    if (!response.ok) {
      return { status: response.status, code: 'http-error', data: null as T | null };
    }
    const body = await response.json();
    return { status: 0, data: (body.data ?? body) as T };
  } catch (error) {
    return { status: -1, code: 'network-error', data: null as T | null };
  }
};
```

`dataType: 'form-data'` / `'form'` 与 `responseType: 'blob'` / `'text'` 的编码、解析同样由宿主 fetcher 负责。完整 `RendererEnv` 契约见 [11-host-integration.md](11-host-integration.md)。

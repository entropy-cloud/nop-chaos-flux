# 宿主集成（env 与 SchemaRenderer props）

> Schema 只是 JSON 声明；请求、字典、权限、动态页面、命名空间导入等**能力由宿主提供**。本文列出宿主必须/可选提供的接口。类型源看 `packages/flux-core/src/types/renderer-api.ts` 的 `RendererEnv` 与 `packages/flux-core/src/types/renderer-hooks.ts` 的 `SchemaRendererProps`。

---

## 最快接入：`@nop-chaos/flux` 一站式包

不想逐层组装时，用一站式包 `@nop-chaos/flux`（目录 `packages/flux-bundle`）：一行创建「注册表齐全 + formulaCompiler 内建」的渲染器组件。

```tsx
import { createFluxSchemaRenderer, createDefaultFluxEnv, FLUX_ROOT_CLASS } from '@nop-chaos/flux';
import '@nop-chaos/flux/style.css';
import { initFluxI18n } from '@nop-chaos/flux-i18n';

initFluxI18n(); // i18n 在独立包（见 12-i18n.md），bundle 入口不导出

const env = createDefaultFluxEnv({
  // 默认 fetcher 是空桩（恒返回 { status: 0, data: null }），必须换真实实现
  fetcher: async (api, ctx) => {
    const res = await fetch(api.url, {
      method: api.method ?? 'GET',
      headers: api.headers,
      body: api.data == null ? undefined : JSON.stringify(api.data),
      signal: ctx.signal,
    });
    const body = await res.json();
    return { status: 0, data: body.data ?? body }; // 信封约定见 03-api-config.md §7
  },
  notify: (level, message) => hostToast(level, message),
});

const SchemaRenderer = createFluxSchemaRenderer(); // 每个渲染树实例化一次即可

function App() {
  return (
    <SchemaRenderer schema={schema} schemaUrl="app://users/list" env={env} data={{ tenantId: 1 }} />
  );
}
```

| 导出                                             | 说明                                                                                        |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `createFluxSchemaRenderer()`                     | 创建组件（内部自建注册表 + formulaCompiler），渲染根带 `FLUX_ROOT_CLASS`（`nop-flux-root`） |
| `createFluxSchemaRendererWithRegistry(registry)` | 用外部注册表创建组件（需增删渲染器时用）                                                    |
| `createFluxRendererRegistry()`                   | 创建并注册全部默认渲染器的注册表                                                            |
| `registerDefaultFluxRenderers(registry)`         | 向现有注册表补齐默认渲染器                                                                  |
| `createDefaultFluxEnv(input?)`                   | 默认 env（空桩 fetcher + 空 notify，可用 `Partial<RendererEnv>` 覆盖）                      |
| `FLUX_ROOT_CLASS`                                | 渲染根 class（`'nop-flux-root'`）                                                           |

默认注册的渲染器包：`flux-renderers-basic` / `form` / `form-advanced` / `data` / `content` / `layout` / `mobile` / `scheduling`，外加两个懒加载族——`flux-renderers-3d`（`three-canvas`，three.js 按需 chunk）与 `flux-xlang-debug/definitions`（`xlang-debug-editor`，codemirror 按需 chunk）。**不含** designer / spreadsheet / word-editor 等宿主域渲染器（见 `design-patterns/designer-pages.md`）。

---

## SchemaRenderer props 全量

`createSchemaRenderer()`（`@nop-chaos/flux-react`）返回的组件接收以下 props（必填项加粗；类型源 `packages/flux-core/src/types/renderer-hooks.ts`）：

| prop                        | 类型                            | 说明                                                                                                                                          |
| --------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **`schema`**                | `SchemaInput`                   | 要渲染的 JSON schema                                                                                                                          |
| **`schemaUrl`**             | `string`                        | schema 逻辑地址，用作缓存键 / `xui:imports` 解析基准                                                                                          |
| **`env`**                   | `RendererEnv`                   | 宿主能力集合（见下）                                                                                                                          |
| **`formulaCompiler`**       | `FormulaCompiler`               | 表达式编译器，`createFormulaCompiler()`（`@nop-chaos/flux-formula`）创建                                                                      |
| `schemaRevision`            | `string`                        | schema 版本标识（缓存/诊断用）                                                                                                                |
| `registry`                  | `RendererRegistry`              | 渲染器注册表（不传则用 `createSchemaRenderer(bindings?)` 内建的注册表）                                                                       |
| `data`                      | `Record<string, any>`           | 页面初始数据                                                                                                                                  |
| `plugins`                   | `RendererPlugin[]`              | 编译/动作管线插件（见下）                                                                                                                     |
| `pageStore`                 | `PageStoreApi`                  | 外部提供的 page store 实现（`getState`/`subscribe`/`setData`/`updateData`/`refresh`）                                                         |
| `surfaceRuntime`            | `SurfaceRuntime`                | 外部提供 surface 宿主（弹层挂载点）                                                                                                           |
| `moduleCache`               | `ModuleCache`                   | `xui:imports` 模块缓存，`createModuleCache()`（`@nop-chaos/flux-runtime`）创建                                                                |
| `parentScope`               | `ScopeRef`                      | 挂进既有作用域树（嵌入宿主页面时）                                                                                                            |
| `actionScope`               | `ActionScope`                   | 外部动作作用域                                                                                                                                |
| `componentRegistry`         | `ComponentHandleRegistry`       | 外部组件句柄注册表（`component:<id>` 跨树定位）                                                                                               |
| `strictValidation`          | `boolean`                       | 严格校验模式（未知属性等升级为 error）                                                                                                        |
| `monitor`                   | `RendererMonitor`               | 遥测回调，独立于 env；**当前仅实现 `error` 变体**（compile/render/action/expression/api 五 phase），见 `../docs/architecture/flux-monitor.md` |
| `onRuntimeChange`           | `(runtime \| null) => void`     | 运行时实例变更回调                                                                                                                            |
| `onComponentRegistryChange` | `(registry \| null) => void`    | 组件句柄注册表变更回调                                                                                                                        |
| `onActionScopeChange`       | `(actionScope \| null) => void` | 动作作用域变更回调                                                                                                                            |
| `onActionError`             | `(error, ctx) => void`          | 全局动作错误回调                                                                                                                              |

---

## RendererEnv 契约

`RendererEnv`（extends `ExpressionExecutionEnv`）字段全集：

| 字段                           | 签名                                                               | 说明                                                                                                       |
| ------------------------------ | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `fetcher` **必填**             | `(api, ctx) => Promise<ApiResponse>`                               | 所有 `ajax` action 走这里                                                                                  |
| `notify` **必填**              | `(level: 'info'\|'success'\|'warning'\|'error', message) => void`  | toast 通道（`showToast`、错误提示）                                                                        |
| `confirm?`                     | `(message, title?) => Promise<boolean>`                            | `confirm` action 依赖它                                                                                    |
| `alert?`                       | `(message, title?) => void`                                        | `alert` action 依赖它                                                                                      |
| `navigate?`                    | `(to: string \| number, options?: { replace?: boolean }) => void`  | `navigate` action 依赖它                                                                                   |
| `loadDict?`                    | `(name, signal?) => Promise<DictBean>`                             | 控件 `dict` 字段的字典解析                                                                                 |
| `loadPage?`                    | `(path, signal?) => Promise<SchemaInput>`                          | 动态加载子页面 schema                                                                                      |
| `hasRole?`                     | `(role: string) => boolean`                                        | `xui:roles` 编译期 UI 剪枝（opt-in 插件 `createXuiRolesPlugin`；缺省 allow-all/no-op，非安全 enforcement） |
| `functions?`                   | `Record<string, (...args) => unknown>`                             | `${MYFUNC(...)}` 表达式函数                                                                                |
| `filters?`                     | `Record<string, (input, ...args) => unknown>`                      | `${x \| myFilter}` 过滤器                                                                                  |
| `importLoader?`                | `ImportedLibraryLoader`                                            | 加载 `xui:imports` 命名空间库                                                                              |
| `resolveImportUrl?`            | `(schemaUrl, from, options?) => string`                            | 解析 import 的 from                                                                                        |
| `resolveImportRevision?`       | `(schemaUrl, from, resolvedUrl, options?) => string \| undefined`  | 解析 import 版本                                                                                           |
| `reportSchemaDiagnostics?`     | `(diagnostic: SchemaDiagnostic) => void`                           | strict 模式编译诊断出口（缺省按 severity 路由：error→`console.error`，warning/info→`console.warn`）        |
| `locale?`                      | `string`                                                           | 声明性字段；可作 loadDict/loadPage 缓存键分段（见 12-i18n.md）                                             |
| `stream?`                      | `StreamFetcher`                                                    | 流式响应（SSE/NDJSON/text/raw，自动切分+解析）；用前必须 `if (env.stream)`                                 |
| `openSocket?`                  | `(url, options?, ctx?) => WebSocketConnection`                     | WebSocket 长连接；用前必须 capability check                                                                |
| `print?`                       | `() => void`                                                       | `print` action（缺省返回失败并提示）                                                                       |
| `clipboard?`                   | `{ writeText(text): Promise<void> }`                               | `copy` action（缺省返回失败并提示）                                                                        |
| `location?`                    | `{ getQuery(): Record<string,string>; setQuery(patch, options?) }` | host router 查询串读写（filter↔URL 深链）                                                                  |
| `monitor?`（继承）             | `{ onError?(payload) }`                                            | 表达式错误监控（`ExpressionExecutionEnv`）                                                                 |
| `onUndefinedVariable?`（继承） | `(info: UndefinedVariableInfo) => void`                            | 见文末                                                                                                     |

扩展通道（stream / openSocket / print / clipboard / location）的设计与裁定见 `../docs/architecture/renderer-env.md`。

### fetcher

所有 `ajax` / `submitAction` 请求最终调用 `env.fetcher(api, ctx)`。返回 `ApiResponse`：

```ts
interface ApiResponse<T> {
  status: number; // 0 = 唯一成功值，非 0 = 失败
  data: T | null; // 仅 status === 0 时可读
  msg?: string; // 错误消息
  code?: string; // 错误码
  errors?: Record<string, string>; // 字段级校验错误
  headers?: Record<string, string>;
  raw?: unknown;
}
```

```ts
const env = {
  fetcher: async (api, ctx) => {
    const res = await fetch(api.url, {
      method: api.method ?? 'get',
      headers: api.headers,
      body: api.data ? JSON.stringify(api.data) : undefined,
      signal: ctx.signal,
    });
    const body = await res.json();
    // 必须归一成 { status, data, msg? } 信封；status: 0 是唯一成功值。
    // 后端响应没有 status 字段时必须在这里包装，直接透传会恒判失败。
    return { status: body.status ?? 0, data: body.data ?? body, msg: body.msg };
  },
  notify: (level, message) => toast[level](message),
};
```

> `createDefaultEnv()` / `createDefaultFluxEnv()` 的默认 fetcher 是空桩（恒返回 `{ status: 0, data: null }`，不发请求）——宿主必须提供真实实现并映射成上述信封；参考实现见 `03-api-config.md` §7。
> `api` 的类型是 `ExecutableApiRequest`（已解析好的 `url/method/data/headers`）；`params`/`includeScope`/`responseAdaptor` 等已在运行时消化，不会出现在这里。

---

## loadDict：字典/枚举选项

选项类控件（`select`/`radio-group`/`checkbox-group` 等）除了 `options` 静态选项、`data-source` 远程选项外，还可用 `dict` 字段声明**字典名**，由 `env.loadDict` 解析：

```json
{ "type": "select", "name": "status", "label": "状态", "dict": "order-status" }
```

```ts
const env = {
  // ...
  loadDict: async (name) => {
    const res = await fetch(`/api/dict/${name}`);
    return res.json(); // DictBean
  },
};
```

```ts
interface DictBean {
  name: string;
  options: Array<{ label: string; value: string; code?: string; description?: string }>;
  label?: string;
  locale?: string;
  valueType?: string;
}
```

> 未配置 `env.loadDict` 时，带 `dict` 的控件打印 `console.warn` 并渲染空选项；`loadDict` 存在但加载失败时同样 `console.warn` 并置 errorMessage。

---

## loadPage：动态子页面

`env.loadPage(path)` 由宿主实现「按路径取 schema」（含缓存、URL 解析；角色过滤不在 `loadPage` 契约内，见下方 `xui:roles` 插件）。返回 `SchemaInput`。常配合 `dynamic-renderer`（见 `design-patterns/dynamic-renderer.md`）。

```ts
const pageCache = new Map();
const env = {
  // ...
  loadPage: async (path, signal) => {
    if (pageCache.has(path)) return pageCache.get(path);
    const schema = await fetch(path, { signal }).then((r) => r.json());
    pageCache.set(path, schema);
    return schema;
  },
};
```

---

## xui:roles + hasRole：按角色过滤

任意节点可声明 `xui:roles`，宿主提供 `hasRole` 判定后过滤掉无权限节点。过滤逻辑由一个 `beforeCompile` 插件执行——它**不是默认开启**，需在 `plugins` 中显式挂载。

```json
{ "type": "button", "label": "删除", "xui:roles": ["admin"] }
```

flux-runtime 已内置实现并从包入口公开导出（`createXuiRolesPlugin` / `filterByRoles` / `XuiRolesPluginOptions`）：

```ts
import { createXuiRolesPlugin } from '@nop-chaos/flux-runtime';

<SchemaRenderer plugins={[createXuiRolesPlugin({ hasRole: env.hasRole })]} ... />
```

`xui:roles` 的价值是**编译期整树裁剪**；未提供 `hasRole` 时插件为 allow-all 无操作（opt-in 剪枝未启用，不是安全 capability 授予）。这是可选的编译期 UI 剪枝，不是权限 enforcement，也不在 R3 运行时安全门的适用范围内——裁定见 `docs/architecture/security-design-requirements.md`（R3 × `xui:roles` fail-open adjudication）。

角色语义与边界：

- 节点 `xui:roles` 按 `some` 任一命中即允许；配置 `hasRole` 后全部 false 则整棵节点剪除并剥离 `xui:roles` key；`hasRole` 抛出的异常不被吞、不静默放行，由宿主保证可观察性。
- flux 无内建管理员旁路/层级，管理员旁路等语义由宿主在 `hasRole` 回调内实现。nop-chaos-next `evaluatePermission` 同为 `some` 任一命中、空 `requiredRoles` 允许，但其平台管理员旁路与 `pageTransformers` 注入点是宿主侧模型（`pageTransformers` 是宿主渲染前变换参考，不是 flux 概念/hook）；需要等价行为时由宿主在 `hasRole` 内映射。
- `xui:roles` 隐藏只是 UI 边界，不能替代服务端授权/数据执行权限（R1）；敏感数据不得因 UI 隐藏而下发。

---

## xui:imports：命名空间能力导入

`xui:imports` 声明某子树需要外部命名空间提供者（动作 `ns:method` / 表达式别名 `$ns.fn`）。宿主通过 `env.importLoader` + `env.resolveImportUrl` 提供实际模块。详见 `../docs/architecture/action-scope-and-imports.md`。

```json
{
  "type": "page",
  "xui:imports": [{ "from": "taskflow-designer", "as": "taskflow" }],
  "body": [{ "type": "button", "label": "加节点", "onClick": { "action": "taskflow:addNode" } }]
}
```

```ts
const env = {
  // ...
  resolveImportUrl: (_schemaUrl, from) =>
    from === 'taskflow-designer' ? 'taskflow-designer://' : from,
  importLoader: {
    load(spec, signal) {
      if (spec.from === 'taskflow-designer://') return Promise.resolve(TASKFLOW_LIB_MODULE);
      return Promise.reject(new Error(`Unknown import: ${spec.from}`));
    },
  },
};
```

`importLoader.load` 返回的 `ImportedLibraryModule`：

```ts
interface ImportedLibraryModule {
  createNamespace(ctx): ActionNamespaceProvider | Promise<...>;      // 提供 ns:method 动作
  createExpressionHelpers?(ctx): Record<string, unknown> | Promise<...>; // 提供 $ns.fn 表达式
  getStaticMeta?(): ImportedLibraryStaticMeta | Promise<...>;
}
```

> schema 内含 `xui:imports` 时**必须**提供 `env.importLoader`，否则运行时报错。命名空间是**词法作用域**（lexical）的，不是全局注册——子树可覆盖父树同名命名空间。跨渲染树复用模块时传 `moduleCache`（`createModuleCache()`）。

---

## plugins：编译/动作管线

`RendererPlugin` 在编译与动作各阶段插入钩子：

```ts
interface RendererPlugin {
  name: string;
  priority?: number;
  beforeCompile?(schema): SchemaInput; // 编译前改写 schema（xui:roles 即此类）
  afterCompile?(schema): CompiledSchema; // 编译后改写
  wrapComponent?(definition): definition; // 包裹渲染器定义
  beforeAction?(action, ctx): ActionSchema | Promise; // 动作执行前拦截
  afterAction?(outcome): void; // 动作结算（成功/失败/耗时）
  onActionExecution?(event): void; // 动作执行溯源
  onRender?(span): void; // 渲染 span（resolve/commit/unmount）
  onExpressionEval?(trace): void; // 表达式求值追踪
  onError?(error, payload): void; // 错误监控
}
```

---

## 扩展表达式：functions / filters

在 `env` 上挂 `functions` / `filters` 即可在 `${}` 中调用（大写函数名，见 `02-expression-syntax.md`）：

```ts
const env = {
  // ...
  functions: { GREET: (name) => `Hello ${name}` }, // ${GREET(user.name)}
  filters: { money: (n) => `¥${Number(n).toFixed(2)}` }, // ${price | money}
};
```

> 领域聚合类 helper 更推荐注册到 formula registry 命名空间（`registry.registerNamespace('$Arr', {...})`），见 `apps/playground/src/complex-pages/shared/render-host.tsx`。

注册后即可在任意 `${}` 表达式中调用。典型用法是行项目聚合（数量合计、金额合计）：

```ts
// 宿主注册（build 时一次性），再经 createFormulaCompiler(registry) 传入 SchemaRenderer
import { createFormulaRegistry } from '@nop-chaos/flux-formula';

const formulaRegistry = createFormulaRegistry();
formulaRegistry.registerNamespace('$Arr', {
  sum: (vals: number[]) => vals.reduce((a, b) => a + b, 0),
  sumField: (records: any[], field: string) =>
    records.reduce((a, r) => a + (Number(r?.[field]) || 0), 0),
  sumProducts: (records: any[], fa: string, fb: string) =>
    records.reduce((a, r) => a + (Number(r?.[fa]) || 0) * (Number(r?.[fb]) || 0), 0),
  count: (records: any[]) => records?.length ?? 0,
});
```

```jsonc
// schema 中直接用
[
  { "type": "text", "text": "数量合计：${$Arr.sumField(items, \"qty\")}" },
  { "type": "text", "text": "小计：${$Arr.sumProducts(items, \"qty\", \"price\")} 元" },
  {
    "type": "text",
    "text": "税额：${$Math.round($Arr.sumProducts(items, \"qty\", \"price\") * (taxRate ?? 0) / 100)} 元",
  },
]
```

> 内置命名空间见 `02-expression-syntax.md`（`$Math`/`$Date`/`$JSON`）；`$Arr` 这类领域命名空间由宿主按需注册。完整范例见 `examples/business-document-formula.md`。

---

## onUndefinedVariable：监控未定义变量

`env.onUndefinedVariable` 是一个可选回调，在表达式求值过程中遇到**未定义的作用域变量**时触发。它是 `RendererEnv` 从 `ExpressionExecutionEnv` 继承的成员：

```ts
onUndefinedVariable?: (info: {
  variableName: string;
  expression?: string;
  scopeSnapshot?: Record<string, unknown>;
}) => void;
```

### 触发时机

当 `evaluateIdentifier` 或 `evaluateMemberTarget` 对标识符执行以下判断时触发：

1. `context.resolve(name)` 返回 `undefined`
2. `context.has(name)` 返回 `false`
3. 该标识符不是 `library`（导入库）绑定

`$` 前缀命名空间（如 `$Math`、`$Date`）已在公式注册表中注册，求值时直接返回命名空间对象，**不会**触发回调。

### 典型用法

```ts
const env = {
  fetcher: async (api) => fetch(api.url).then((r) => r.json()),
  notify: (level, msg) => console[level](msg),
  onUndefinedVariable: (info) => {
    console.warn(`[dev] 表达式引用缺失变量: ${info.variableName}`);
  },
};
```

### 应用场景

- **开发警告**：在开发阶段启用，帮助快速发现拼写错误或遗漏的 scope 字段
- **日志审计**：生产环境记录未定义变量引用，配合遥测分析
- **渐进式迁移**：监控旧的字段引用，确保迁移期间无遗漏

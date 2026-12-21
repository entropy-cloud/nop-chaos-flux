# Debugging：三层定位法与调试工具

> 页面问题可能出在三个不同层。调试第一步永远是**确定问题在哪一层**，再选对应的工具。本文件是 flux 侧（前端渲染层）的调试手册，并给出跨层定位的完整方法。

---

## 三层定位法（先定位，再调试）

一个 Nop 页面从配置到屏幕要经过三层，任何一层出错都会表现为「页面不对」：

| 层        | 代码位置                                               | 产物             | 怎么验证                                                                       |
| --------- | ------------------------------------------------------ | ---------------- | ------------------------------------------------------------------------------ |
| 1. 配置层 | `*.view.xml` / `*.orm.xml` / `*.page.yaml`（ERP 仓库） | 页面意图         | 直接读 XML，对照业务需求                                                       |
| 2. 生成层 | nop-entropy `nop-web`：`flux-web.xlib`（xpl 模板）     | 页面 JSON schema | `POST /r/PageProvider__getPage` 抓最终 JSON（见下）                            |
| 3. 渲染层 | nop-chaos-flux 渲染器 + 宿主                           | 浏览器 DOM       | debugger 内核 `__NOP_DEBUGGER_API__` / `scope-debug` 组件 / monitor error 事件 |

**判定规则（顺序执行）：**

1. **先抓生成层 JSON**（一行 curl 或 evaluate），与 view.xml 对照：
   - JSON 缺东西 → 问题在**配置层或生成层**（对照 `web.xlib` 语义，见 nop-entropy 侧文档）
   - JSON 有东西但 DOM 没有 → 问题在**渲染层**（本文件）
2. 渲染层问题再细分：用 debugger 内核事件/快照看运行时状态；仍不明 → 在 nop-chaos-flux 写渲染测试复现（见下）。

## 渲染层调试工具

### 1. Debugger 内核 `__NOP_DEBUGGER_API__`（本仓库首选）

`packages/nop-debugger/` 提供可视化面板 + 页内自动化 API。playground 的接法（`apps/playground/src/App.tsx`）：devtools 开启时 `createNopDebugger({ exposeAutomationApi: true })` 并渲染 `NopDebuggerPanel`；API 挂到 `window.__NOP_DEBUGGER_API__`（也可经 `getNopDebuggerAutomationApi()` 程序化获取）。

常用方法（完整面见 `packages/nop-debugger/src/types.ts` 的 `NopDebuggerAutomationApi`）：

| 方法                                           | 用途                                                                         |
| ---------------------------------------------- | ---------------------------------------------------------------------------- |
| `getSnapshot()`                                | 全量快照（节点树、scope 数据、错误）                                         |
| `getOverview()` / `queryEvents(q?)`            | 运行概览 / 按条件过滤的调试事件（`getLatestEvent` / `getLatestError(s)` 等） |
| `getRecentFailures(opts?)`                     | 累积失败记录（请求/动作失败摘要）                                            |
| `inspectByCid(cid)` / `inspectByElement(el)`   | 组件实例检查（cid、mounted、meta/props 摘要、scope 数据）                    |
| `evaluateNodeExpression({ cid, expression })`  | 在该节点 scope 上求值表达式                                                  |
| `why(cid)`                                     | 「为什么没渲染/被禁用」归因报告（verdict + parts + evidence）                |
| `getNodeDiagnostics` / `getNodeAnomalies`      | 节点诊断与异常汇总                                                           |
| `waitFor(pred)` / `waitForScopePath(pred)`     | 稳定性/scope 路径谓词等待                                                    |
| `getStability()`                               | 稳定性探针（stable / degraded + counters）                                   |
| `dispatch(action, ctx?)`                       | 从调试通道直接派发动作                                                       |
| `reactionSnapshot()`                           | reaction 注册表快照（when/watch/依赖/fireCount）                             |
| `startRecording()` / `stopRecording()`         | 会话录制与确定性回放                                                         |
| `createDiagnosticReport()` / `exportSession()` | 诊断报告 / 会话导出                                                          |

E2E（flux-test）直接复用这层内核：`ft.byCid` / `ft.evalNode` / `ft.expect.why` / `ft.errors()` 都是 `__NOP_DEBUGGER_API__` 的视图（见 `13-testing.md`）。面板开关：`window.__NOP_DEBUGGER__` 配置（`installNopDebuggerWindowFlag`）。

### 2. `__fluxDebug` 环形缓冲（宿主应用侧约定）

部分宿主应用（如 nop-chaos-next 的 `apps/main` 下自行实现的 fluxDebug 模块；**不在本仓库**，路径属宿主应用侧约定）在 flux env 外层包了一层记录器：

- 开关：`window.__FLUX_DEBUG__ = true`（运行时）或 `VITE_FLUX_DEBUG=true`（构建期）
- 记录：flux env 的所有 ajax 请求/响应、错误、notify 消息，追加到 `window.__fluxDebug`（环形缓冲，最多 200 条）
- **注意**：必须在页面加载前开启（flux env 在首次渲染时创建）
- **局限**：只记录 ajax/error/notify 事件，**不记录渲染过程**（某组件没渲染、按钮缺失这类问题没有对应事件——用 debugger 内核的 `why(cid)` / 快照补位）

本仓库内的等价白盒通道：debugger 内核事件 + `ft.errors()`；表达式级错误另有 `ExpressionExecutionEnv.monitor.onError`（`RendererEnv` 可选字段，定义于 `packages/flux-core/src/types/expression-env-types.ts`）。

### 3. `scope-debug` 组件（schema 内可声明的 scope 检查器）

`flux-renderers-basic` 的调试渲染器（`packages/flux-renderers-basic/src/scope-debug.tsx`，注册于 `packages/flux-renderers-basic/src/aux-renderer-definitions.ts`，category `advanced`）。放在 schema 任意位置，展开即实时显示当前节点 scope 数据的 JSON 投影。

```jsonc
{
  "type": "scope-debug",
  "title": "调试面板",
  "defaultExpand": false,
  "dataPaths": ["user", "page.items"],
}
```

Props（`ScopeDebugSchema`，`packages/flux-renderers-basic/src/schemas.ts`）：

| 属性            | 类型       | 默认值        | 说明                                                                                |
| --------------- | ---------- | ------------- | ----------------------------------------------------------------------------------- |
| `title`         | `string`   | i18n 默认标题 | 面板标题（通用 `title` prop 的组件内语义）                                          |
| `defaultExpand` | `boolean`  | `false`       | 初始是否展开                                                                        |
| `dataPaths`     | `string[]` | —             | 只订阅/只投影这些 scope 路径（点分路径，经 `getIn` 取值）；不传则投影整个可见 scope |

行为要点：

- **展开才订阅**（`useScopeSelector` 传 `enabled: expanded`）：收起状态零订阅开销，不会把整页 scope 快照字符串化。
- 值清洗：`undefined` 在对象中省略、数组中置 `null`；function/symbol/bigint/Error（转 `{name,message,stack}`）/循环引用（`@circular`）都有安全占位，JSON.stringify 永不抛。
- DOM 锚点：根类 `nop-scope-debug` + `data-slot="scope-debug-header/-kind/-title/-toggle/-body/-json"`，`testid` 走通用 meta。
- 仅调试用：生产页面不应保留该节点（无权限过滤，scope 数据全量可见）。

### 4. monitor 遥测（error 事件）

`<SchemaRenderer monitor={onEvent}>` 独立 prop，当前只发 error 变体（render/compile/action phase），事件类型与宿主接法详见 `16-monitor.md`。

## 直读生成层 schema

浏览器里直接拿渲染用的最终 JSON（不依赖抓包工具）：

```ts
// 1. 从站点地图取菜单项的 pagePath（schemaPath）
const sm = await ft.evaluate(`
  fetch('/r/SiteMapApi__getSiteMap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ siteId: 'main' }),
  }).then((r) => r.json())
`);
// 菜单项字段：url = "/erp/md/pages/ErpMdPartner/main.page.yaml"（即 schemaPath）

// 2. 抓页面 schema
const schema = await ft.evaluate(`
  fetch('/r/PageProvider__getPage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: '/erp/md/pages/ErpMdPartner/main.page.yaml' }),
  }).then((r) => r.json())
`);
```

`PageProvider__getPage` 的参数名是 **`path`**（page.yaml 的 VFS 路径），不是 bizObjName/pageId。返回的 `data.page` 即前端实际渲染的 JSON schema。

## 怀疑渲染器本身有问题 → 补测试（强制）

渲染器代码在 nop-chaos-flux。**不要只靠浏览器观察下结论**：先写一个最小渲染测试复现，再修代码。测试先例（Vitest + React Testing Library）：

- `packages/flux-renderers-data/src/__tests__/data-crud-rendering.test.tsx`（CRUD 渲染）
- `packages/flux-renderers-data/src/__tests__/crud-selection-and-features.test.tsx`（CRUD 交互）
- `packages/flux-runtime/src/__tests__/runtime-actions-monitor.test.ts`（运行时动作/重试）

标准做法见 `13-testing.md`。复现步骤：构造最小 schema → 渲染 → 断言 DOM。schema 从真实后端 JSON 里裁剪（保持最小），避免凭记忆构造。

## 实战案例：CRUD 工具栏缺少「新增」按钮

现象：flux 渲染的 CRUD 页面有批量按钮，但工具栏没有「新增」按钮；AMIS 渲染同页面正常。

三层定位过程：

1. **生成层 JSON 抓取**（`PageProvider__getPage`）→ **add-button 完整存在**：

   ```text
   "toolbar":[{"type":"button","id":"add-button","label":"新增","onClick":{...}},
              {"type":"button","id":"batch-active-button","batch":true,...}]
   ```

   → 排除配置层/生成层，问题在**渲染层**。

2. 渲染层：flux CRUD 的操作按钮是**两个独立槽** `toolbar` / `listActions`（`packages/flux-renderers-data/src/crud-schema.ts` 的 `CrudSchema`，经 `packages/flux-renderers-data/src/crud-renderer-delegate.ts` 的 `resolveCrudSlotContent` 解析）。AMIS 语义把全部按钮混在单一 `toolbar` 数组里；flux 端非批量操作按钮约定放 `listActions` 槽，而后端只生成了 `toolbar` → add-button 无处渲染。
3. **下一步（按本文件规范）**：在 `flux-renderers-data` 写最小渲染测试复现（schema 仅含 `toolbar`、无 `listActions` → 断言按钮可见性），确认后修渲染器兼容或补后端 `listActions` 字段。

教训：**DOM 缺东西 ≠ 配置缺东西**。先抓生成层 JSON 定层，再动手；跨渲染器迁移（AMIS → flux）的语义差异本身就是一类「生成层有、渲染层丢」的缺陷源。

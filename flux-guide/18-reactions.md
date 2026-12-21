# 联动与响应式

> Flux 的数据联动：表达式自动重求值、`reaction` 节点触发动作、`dependsOn` 驱动数据源重跑。依赖追踪架构细节见 `docs/architecture/dependency-tracking.md`。

---

## 联动的三种形态

| 形态                   | 声明位置                                                               | 适用场景                   |
| ---------------------- | ---------------------------------------------------------------------- | -------------------------- |
| 表达式字段 (`${expr}`) | 任意 Schema 字段                                                       | 动态值、条件显隐、样式绑定 |
| `<reaction>` 节点      | 结构节点 `type: "reaction"`                                            | 监听值变化 → 触发动作      |
| `dependsOn`            | `data-source` / 字段级 `kind: 'reaction'`（crud/form 的 `loadAction`） | 依赖变化 → 重跑请求        |

## 1. 表达式字段 — 最基础的联动

Schema 中任何 `${expr}` 都是响应式的：编译器静态追踪表达式引用的 scope 变量，运行时只在这些变量变化时重新求值，无需额外声明。

```jsonc
[
  { "type": "input-number", "name": "price", "label": "单价" },
  { "type": "input-number", "name": "quantity", "label": "数量" },
  { "type": "text", "text": "${price * quantity}" },
]
```

条件字段速查：`when`（所有节点通用激活）、`visible` / `hidden`（视觉控件的显隐）、`disabled`（禁用交互）、`readOnly`（表单只读）。当前实现里 `when=false` 与 `visible=false` 都是节点不挂载；非视觉节点用 `when`，视觉控件两者皆可。**注意**：两者对表单校验的影响不同（`when: false` 不通知表单，`visible: false` 受 `hiddenFieldPolicy` 控制）——必填字段的条件显隐务必先读 `02-expression-syntax.md` §8 与 `06-form-validation.md` §5。写法与示例见 `design-patterns/conditional.md`。

## 2. `<reaction>` 节点 — 响应式动作触发

> 源码：`packages/flux-renderers-basic/src/reaction.tsx` · 运行时：`packages/flux-runtime/src/async-data/reaction-runtime.ts`

不可见结构节点（渲染 null），监听 scope 值变化并派发动作。

### 字段

| 字段        | 类型                             | 默认值  | 说明                                                                                                   |
| ----------- | -------------------------------- | ------- | ------------------------------------------------------------------------------------------------------ |
| `watch`     | `SchemaValue \| SchemaValue[]`   | 必填    | 监听的表达式；挂载时先求值一次作为初值。数组写法任一路径变化即触发，watch 值为各路径逐项求值的数组     |
| `when`      | `string`                         | 无      | 裸表达式守卫（整段 `${...}` 包裹亦可），可引用 `value` / `prev` / `changed` / `changedPaths` / `scope` |
| `actions`   | `ActionSchema \| ActionSchema[]` | 必填    | 触发时派发的动作                                                                                       |
| `dependsOn` | `string[]`                       | 无      | 显式声明依赖的 scope 根路径（覆盖从 watch 自动收集的依赖）                                             |
| `immediate` | `boolean`                        | `false` | 挂载时立即强制触发一次                                                                                 |
| `debounce`  | `number`                         | 无      | 防抖延迟（ms），窗口内的连续变更合并为一次                                                             |
| `once`      | `boolean`                        | `false` | 成功触发一次后自动销毁                                                                                 |

### 触发流程

watch 依赖命中 scope 变更后（同一 tick 的多次变更合并）：

1. 重新求值 `watch`；与上次值 `Object.is` 相同则跳过
2. `when` 存在且求值为假则跳过（守卫收到 `{ value, prev, changed, changedPaths, scope }`）
3. 派发 `actions`——动作参数可读 `${value}` / `${prev}` / `${changed}` / `${changedPaths}`，事件 `type: 'reaction'`
4. 动作失败不重试；`once` 在成功触发后销毁

```jsonc
{
  "type": "reaction",
  "watch": "${selectedUser}",
  "when": "${changed && value !== null}",
  "actions": {
    "action": "ajax",
    "args": { "url": "/api/user/detail", "data": { "id": "${value.id}" } },
  },
}
```

`watch` 传数组时任一路径变化即走触发流程（watch 值为逐项求值的数组，经 `Object.is` 与上次比较决定是否派发）。若只需监听单个表达式但依赖多个 scope 根，可显式声明 `dependsOn`（任一根变更即触发，再经 watch 值 `Object.is` 比较决定是否派发）：

```jsonc
{
  "type": "reaction",
  "watch": "${filters.category}",
  "dependsOn": ["filters"],
  "actions": { "action": "refreshSource", "targetId": "myTable" },
}
```

多路径数组监听示例：

```jsonc
{
  "type": "reaction",
  "watch": ["${filters.category}", "${filters.keyword}"],
  "actions": { "action": "refreshSource", "targetId": "myTable" },
}
```

## 3. `data-source` 联动 — 依赖驱动的数据加载

> 源码：注册与订阅 `packages/flux-runtime/src/async-data/source-registry.ts` · 请求循环 `packages/flux-runtime/src/async-data/api-data-source-controller-runtime.ts`

`data-source` 挂载即自动请求一次（`initFetch` 默认 `true`）；`dependsOn` 声明的 scope 根路径变化时自动重跑。

```jsonc
{
  "type": "data-source",
  "name": "cityList",
  "dependsOn": ["provinceId"],
  "sendOn": "provinceId",
  "action": "ajax",
  "args": { "url": "/api/cities", "data": { "provinceId": "${provinceId}" } },
}
```

| 字段        | 作用                     | 说明                                                                                 |
| ----------- | ------------------------ | ------------------------------------------------------------------------------------ |
| `dependsOn` | 声明监听的 scope 根路径  | **覆盖**自动收集：声明后只有列出的根变化才重跑；不声明则从请求模板自动收集引用的变量 |
| `sendOn`    | 裸布尔表达式（无 `${}`） | 初始请求与每次重跑前都要求值为真，假则跳过；求值抛错按假处理                         |
| `initFetch` | `boolean`                | 默认 `true`；`false` 时挂载不请求，只等 `component:refresh` / 依赖触发               |

源写入自身名字（`targetPath`）与 `statusPath` 不会自触发（自写抑制）。`data-source` 的完整字段与模式见 `design-patterns/data-source.md`。

### 挂载即触发一次（mount-marker）

挂载首载由 `initFetch`（默认 `true`）完成，与 `dependsOn` 无关。若请求模板引用了 `${someVar}`，运行时会自动把 `someVar` 收集为依赖、后续写入即重跑；想「只在挂载时拉一次、之后不被任何写入触发」，用显式 `dependsOn` 塞一个永不被写入的私有标记覆盖自动收集：

```jsonc
{
  "type": "data-source",
  "name": "initialData",
  "dependsOn": ["__init_load__"],
  "action": "ajax",
  "args": { "url": "/api/bootstrap?tenant=${tenant}" },
}
```

`__init_load__` 永远不会被写入，依赖永不命中，重跑只来自 `component:refresh` 等显式通道。

### 字段级 `kind: 'reaction'`（crud / form 的 loadAction）

> 源码：`packages/flux-runtime/src/renderer-reaction-handle.ts` · 代理：`packages/flux-react/src/reaction-handle-proxy.ts`

渲染器字段上的响应式动作（如 crud `loadAction`）与 `<reaction>` 节点共用同一 runtime，但契约不同：

| 差异点                            | `<reaction>` 节点    | 字段级 reaction（`ReactiveActionSchema`）                        |
| --------------------------------- | -------------------- | ---------------------------------------------------------------- |
| `dependsOn`                       | 可选（缺省自动收集） | **必填**（缺省/为空 fail-closed：不触发）                        |
| `ignoreWritesTo`                  | 无                   | 可选；声明的根路径写入不重触发（防「拉取 → 写状态 → 再拉取」环） |
| `immediate` / `debounce` / `once` | 支持                 | v1 不支持（首载时机由渲染器自己门控）                            |
| `when` / `control`                | 支持                 | v1 不支持（**静默丢弃**，移植带 `when` 的守卫逻辑时注意）        |

```jsonc
{
  "type": "crud",
  "loadAction": {
    "action": "ajax",
    "dependsOn": ["query", "pagination"],
    "ignoreWritesTo": ["rows"],
    "args": { "url": "/api/list", "data": { "keyword": "${query.keyword}" } },
  },
}
```

---

## 4. 内部机制 — 依赖如何追踪

两层依赖模型：

```
第一层：显式声明（dependsOn）→ 存在时优先使用
第二层：运行时收集          → 未声明时由表达式求值经 Proxy 自动收集
```

追踪单位是**词法根**而非深层路径：`user.name` 折叠为根 `user`（深层路径写 `dependsOn` 编译期告警，运行时归一到根）。变更匹配：变更路径归一化到根后与依赖集求交，命中才触发。

```
变更路径: user.name → 归一化: user
依赖集:   [user, filters]
命中?     user ∈ [user, filters] → 触发重新求值
```

## 5. 内部机制 — 变更传播

- **Scope 树**：子 scope 继承父 scope 数据；写入沿树向下传播到订阅者。
- **微任务批量**：同一 tick 的多次 scope 变更合并为一次 reaction 触发（`Promise.resolve().then` 调度 + pending 变更路径合并）；reaction 运行中到达的变更排队，运行结束后补跑一次。
- **级联深度限制**：单个 reaction 级联深度上限 100（超限报错并销毁该 reaction）；全局级联深度上限 200。防 A → B → A 无限环。

## 6. 内部机制 — React 集成

- **NodeRenderer 订阅**：每个节点渲染时收集依赖、按依赖集选择性订阅 scope 变更；变更命中才重新解析 props/meta。静态节点零订阅零开销；通配符访问保守失效（任何变更都触发）。
- **`<reaction>` 节点**：渲染 null，`useLayoutEffect` 中注册 reaction（订阅 scope + watch），卸载时 dispose。
- **字段级 reaction**：经 `ReactionHandleProxy` 包装——缓冲激活前的触发、StrictMode 安全重挂载；渲染器可注入 `bindingsProvider`（把分页/查询等内部状态并进动作的求值绑定）与 `ignoreWritesTo`。

## 7. 常见模式

### 表单联动（级联选择）

```jsonc
{
  "type": "page",
  "body": [
    { "type": "select", "name": "country", "label": "国家", "options": "${countryList}" },
    {
      "type": "data-source",
      "name": "cityList",
      "dependsOn": ["country"],
      "sendOn": "country",
      "action": "ajax",
      "args": { "url": "/api/cities", "data": { "country": "${country}" } },
    },
    {
      "type": "select",
      "name": "city",
      "label": "城市",
      "options": "${cityList}",
      "visible": "${country !== ''}",
    },
  ],
}
```

### 条件提示

```jsonc
{
  "type": "reaction",
  "watch": "${form.stock}",
  "when": "${value < 10 && changed}",
  "actions": { "action": "showToast", "args": { "level": "warning", "message": "库存不足 10 件" } },
}
```

### 自动计算回写

```jsonc
{
  "type": "reaction",
  "watch": "${price * quantity}",
  "when": "${changed}",
  "actions": { "action": "setValue", "args": { "path": "subtotal", "value": "${value}" } },
}
```

## 8. 性能特征

| 优化           | 说明                                                                     |
| -------------- | ------------------------------------------------------------------------ |
| 静态快速路径   | 无表达式的节点零订阅、零开销                                             |
| 根级追踪       | 只追踪词法根，依赖集小、匹配快                                           |
| 选择性失效     | NodeRenderer 只在变更命中依赖集时重解析                                  |
| 微任务批量     | 同 tick 多次变更合并为一次触发                                           |
| 显式 dependsOn | 跳过运行时 Proxy 收集，也避免「依赖未收集到 → 任何变更都触发」的保守回退 |

## 9. 已知限制

1. **未声明依赖时的保守行为**：运行时收集结果缺失（`undefined`）时任何变更都触发；显式声明 `dependsOn` 可避免。
2. **字段级 reaction 的 v1 限制**：`immediate` / `debounce` / `once` 仅独立 `<reaction>` 节点支持。
3. **表单验证独立成系统**：验证依赖在编译期显式提取，与 scope 依赖追踪互不影响。
4. **集合行级粒度**：依赖追踪以节点/scope 为单位；一行数据变更会让依赖同一集合根的其他行表达式一起重求值。

---

## 深入阅读

- 依赖追踪架构：`docs/architecture/dependency-tracking.md`
- 数据源联动模式：`design-patterns/data-source.md` · 级联选择：`design-patterns/cascading-select.md`
- 条件显隐：`design-patterns/conditional.md`；结构节点本体：`07-structural-nodes.md`
- 表单验证：`docs/architecture/form-validation.md`

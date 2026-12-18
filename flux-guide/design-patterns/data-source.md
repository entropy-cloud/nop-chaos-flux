# 命名数据源与轮询（`data-source`）

> 非视觉数据节点（自身不渲染）：声明式取数（`action` 请求或 `formula` 派生），结果发布到 scope 的 `name` 路径，由**兄弟节点**以 `${name.xxx}` 消费。作用域链、依赖追踪、刷新时机等概念见 `../05-data-flow.md`，联动机制见 `../18-reactions.md`，本页只讲组件用法与配方。

> 源码：`packages/flux-renderers-data/src/data-source-renderer.tsx` · 契约：`packages/flux-renderers-data/src/definitions/data-source.ts`

## 最小示例

```jsonc
[
  { "type": "data-source", "name": "users", "action": "ajax", "args": { "url": "/api/users" } },
  { "type": "text", "text": "用户数: ${users.length}" },
]
```

- `action` 是动作名字符串（如 `"ajax"`），`args` 同级（ajax 时为 ApiSchema：`url` / `method` / `data` / `headers`…，见 `../03-api-config.md`）。
- `formula` 与 `action` 互斥：写 `formula` 即公式派生数据源，不发请求，依赖变化自动重算（`interval` / `sendOn` 等请求行为仅请求形态有效）。
- 结果写入 `name` 路径（缺省回落节点 `id`）。内容组件不要放进 data-source 的 body。

## Props

通用属性见 `../README.md#5-跨组件共性`。下表为 data-source 专有字段（`onSuccess` / `onError` 是数据源生命周期动作，编译进 data-source artifact，不是渲染器事件）：

| 属性            | 类型                                                        | 默认值      | 说明                                                                                                                                                                                                                     |
| --------------- | ----------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `name`          | string                                                      |             | 发布路径：结果写入 `scope.<name>`；缺省回落节点 `id`                                                                                                                                                                     |
| `action`        | string                                                      |             | 取数动作名（如 `"ajax"`）；与 `formula` 二选一                                                                                                                                                                           |
| `args`          | object                                                      |             | 动作参数（ajax 时为 ApiSchema，见 `../03-api-config.md`）                                                                                                                                                                |
| `formula`       | SchemaValue                                                 |             | 公式派生数据；与 `action` 互斥                                                                                                                                                                                           |
| `dependsOn`     | string[]                                                    |             | 显式声明依赖的 scope 根路径（缺省自动收集），任一变化即重跑；见 `../18-reactions.md`                                                                                                                                     |
| `sendOn`        | string（裸表达式，不带 `${}`）                              |             | 发送门（仅请求形态）：求值假**或求值抛错**都跳过本次请求（用于等上游有值再取的级联）                                                                                                                                     |
| `initFetch`     | boolean \| string                                           | `true`      | 挂载/启动时是否自动取一次；`false` 时仍注册，等 `refresh()` / `component:refresh` 手动触发；`${}` 字符串为动态门                                                                                                         |
| `interval`      | number \| `{ base, jitter? }`                               |             | 轮询间隔 ms；对象形态带随机抖动（±jitter）；≤0 不轮询。仅请求形态                                                                                                                                                        |
| `stopWhen`      | string（`"${expr}"`）                                       |             | 轮询停止条件，求值真即停；仅在设置了 `interval` 时生效                                                                                                                                                                   |
| `silent`        | boolean                                                     | `false`     | 安静模式：请求失败按 `info` 级上报而非 `error`（见 `../05-data-flow.md`）                                                                                                                                                |
| `initialData`   | SchemaValue                                                 |             | 启动即先发布的初始数据（未请求前 `hasData` 为真）                                                                                                                                                                        |
| `resultMapping` | Record<string, SchemaValue>                                 |             | 响应映射：在 `{ payload, result, response }`（均为原始响应）子 scope 中求值，结果替代原始数据发布                                                                                                                        |
| `mergeToScope`  | boolean                                                     | `false`     | 响应为对象时逐键合并进 scope 根（而不是只写 `name` 路径）                                                                                                                                                                |
| `mergeStrategy` | `'replace' \| 'append' \| 'prepend' \| 'merge' \| 'upsert'` | `'replace'` | 写入 `name` 路径的合并策略，详见 `../05-data-flow.md`                                                                                                                                                                    |
| `mergeKey`      | string                                                      |             | `upsert` 按此键字段更新或插入                                                                                                                                                                                            |
| `statusPath`    | string                                                      |             | 运行状态发布路径，字段清单见 `../05-data-flow.md` §3（`started` / `loading` / `ready` / `stale` / `hasData` / `hasError` / `isInitialLoading` / `isRefreshing` / `inFlightCount` / `failureCount` / `error.message` 等） |
| `control`       | object                                                      |             | 请求编排：`{ dedup?, retry?, throttle?, cacheTTL?, cacheKey? }`（data-source 仅消费这 5 个子字段）                                                                                                                       |
| `retry`         | `{ times, delay?, strategy?, maxDelay? }`                   |             | 顶层重试；`control.retry` 未写时生效，形状同 `control.retry`；`strategy`: `'fixed'` \| `'exponential'`                                                                                                                   |
| `onSuccess`     | ActionSchema \| ActionSchema[]                              |             | 取数成功后派发（仅请求形态），payload `{ data, dataUpdatedAt }`                                                                                                                                                          |
| `onError`       | ActionSchema \| ActionSchema[]                              |             | 取数失败后派发（仅请求形态），payload `{ error, failureCount }`                                                                                                                                                          |

## 轮询配方

```jsonc
{
  "type": "data-source",
  "name": "taskStatus",
  "action": "ajax",
  "args": { "url": "/api/task/status" },
  "interval": { "base": 3000, "jitter": 500 }, // 抖动轮询，避免齐峰
  "stopWhen": "${taskStatus.complete}", // 轮询到完成即自动停
}
```

公式派生（无请求）：

```jsonc
{
  "type": "data-source",
  "name": "summary",
  "formula": "${{ total: users.length, active: users.filter(u => u.active).length }}",
}
```

级联取数（`dependsOn` 管"何时重跑"，`sendOn` 管"是否真正发请求"）：

```jsonc
{
  "type": "data-source",
  "name": "orderDetail",
  "dependsOn": ["mdFilter"],
  "sendOn": "mdFilter?.orderId", // 直到有 orderId 才发请求
  "action": "ajax",
  "args": { "url": "/api/orders/get", "method": "get", "data": { "id": "${mdFilter?.orderId}" } },
}
```

## 生命周期动作（onSuccess / onError）

`onSuccess` / `onError` 编译进 data-source artifact，由控制器在取数成功/失败后派发（不是渲染器事件槽）；payload 进入 action 求值绑定，args 里直接写 `${data}` / `${dataUpdatedAt}` / `${error}` / `${failureCount}`。因校验器未把它们声明为 slot，此处用 text 块示意：

```text
{
  "type": "data-source",
  "name": "logs",
  "action": "ajax",
  "args": { "url": "/api/logs" },
  "onSuccess": [
    { "action": "setValue", "args": { "path": "logsLoadedAt", "value": "${dataUpdatedAt}" } }
  ],
  "onError": { "action": "showToast", "args": { "level": "error", "message": "加载失败：${error?.message ?? '未知'}" } }
}
```

## 组件方法

| `component:<id>` | 参数 | 返回          | 说明                                                                |
| ---------------- | ---- | ------------- | ------------------------------------------------------------------- |
| `refresh`        | —    | `{ skipped }` | 手动刷新；`skipped: true` 表示被 `sendOn` 门拦下                    |
| `cancel`         | —    | —             | 取消在途请求并停止控制器；无在途请求时为 no-op                      |
| `start`          | —    | —             | 启动（或恢复）控制器；幂等。crud `polling.enabled` 用它恢复上游轮询 |

```jsonc
{ "action": "component:refresh", "componentId": "usersSrc" }
```

## 刷新上游数据源的正确姿势

按名称刷新用 `refreshSource`，目标是 data-source 的 **name**，写在动作顶层 `targetId`（不是 `args`）：

```jsonc
{ "action": "refreshSource", "targetId": "users" }
```

解析规则（`packages/flux-runtime/src/async-data/source-registry.ts` 的 `refreshDataSource`）：按 scope 链**最近优先**（本 scope 桶 → 父链逐级上行 → 全局 nameIndex 兜底），因此 form 内按钮刷新页面级 data-source 可用；同名 source 就近遮蔽。`isolate` 边界（如 isolate dialog/drawer）截断解析：隔离上下文不能刷新其不可见链路上的 source，且跳过全局 nameIndex 兜底。

按组件句柄刷新（不依赖 scope 链，显式定位单个实例）：

```jsonc
{ "action": "component:refresh", "componentId": "userTable" }
```

## 进阶

- **挂载即取一次**：无天然依赖时给 `dependsOn` 塞一个永不被写入的私有标记（如 `"__budget_load__"`），首次求值视为已变化触发一次，之后无人写入不再重跑；详见 `../18-reactions.md#挂载即触发一次mount-marker`。
- **`initFetch: false`**：注册但不自动取，适合等用户点查询再拉的首屏空态场景；`refresh()` 仍可触发。
- **静默预取**：左侧导航树等次要数据用 `silent: true`，失败不弹 error 级告警。
- **`mergeStrategy: 'append'`** 常用于"加载更多"累积列表；`'upsert'` + `mergeKey` 用于按 id 去重合并（新值优先浅合并进旧项）。
- **结构性共享**：`replace`（默认）策略下新旧数据浅比较相同则不触发发布，避免多余重渲染；非 replace 策略跳过共享。

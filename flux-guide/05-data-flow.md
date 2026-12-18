# 数据流与作用域

> **一句话**：数据住在**作用域（Scope）**里，子节点默认继承父作用域；异步数据由 `data-source` 节点取回并按 `name` 发布；组件之间只通过作用域路径、状态发布路径和动作通信。

---

## 1. 作用域模型

```
child scope = 父作用域的词法可见性 + 自有数据（同名字段遮蔽父级）
```

| 规则              | 说明                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------- |
| 默认继承          | 读取沿父链逐级查找，深度不限；祖先数据变化会通知后代重新求值                             |
| 同名遮蔽          | 自有数据覆盖父级同名字段                                                                 |
| `data`            | 节点自有作用域的**初始数据**：创建时基于父作用域求值一次，之后不再随父级同步             |
| `isolate: true`   | 只读自有数据、不订阅父级（`dialog` / `drawer` / `fragment` 支持）                        |
| 写入              | 表单字段写自己的 `name`；`setValue` / `setValues` 写当前作用域（可用 `path` 指定子路径） |
| 无 `$parentScope` | 隔离后需要父级数据，用 `data` 显式带入                                                   |

| 节点                | 作用域                                              | 子树里可读到                                                                                                                                 |
| ------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `page`              | 根作用域                                            | `SchemaRenderer` 的 `data` 与 `page.data`                                                                                                    |
| `form`              | 自有作用域 = 表单值                                 | 字段值、`$form`                                                                                                                              |
| `dialog` / `drawer` | 默认继承打开它的位置；`isolate: true` 后只读 `data` | —                                                                                                                                            |
| `table` 行          | 默认隔离                                            | 插槽参数 `$slot.record` / `$slot.index`（见 [design-patterns/table.md](design-patterns/table.md)）                                           |
| `loop` 项           | 继承父级                                            | `item` / `index` / `key`（可用 `itemName` / `indexName` / `keyName` 改名）与 `itemData`，见 [07-structural-nodes.md](07-structural-nodes.md) |

---

## 2. 数据从哪里来

| 方式                        | 写在哪                                                          | 说明                                           |
| --------------------------- | --------------------------------------------------------------- | ---------------------------------------------- |
| `data`                      | `SchemaRenderer` 的 prop、`page` / `form` / `dialog` / `drawer` | 初始数据                                       |
| `data-source` 节点          | 任意位置的兄弟节点                                              | 异步请求、轮询、公式派生（**推荐的取数方式**） |
| `initAction` / `loadAction` | `form`                                                          | 表单初始化（结果成为表单值）                   |
| `source` / `loadAction`     | `table` / `crud`                                                | 表格数据                                       |
| `options` / `source`        | 选项类控件                                                      | 静态选项 / 字典，见对应控件页                  |

组件**没有** `api` 字段，请求配置统一见 [03-api-config.md](03-api-config.md)。

---

## 3. 只读发布：状态、值快照与注入变量

运行时对象不直接暴露，而是把**只读摘要**发布到作用域路径，供子树外的表达式读取：

| 发布物     | 配置                     | 内容                                                                                                               |
| ---------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| 表单状态   | `form.statusPath`        | `submitting` `validating` `dirty` `touched` `visited` `valid` `invalid` `hasErrors` `errorCount`                   |
| 表单值快照 | `form.valuesPath`        | 当前表单值的只读快照                                                                                               |
| 数据源状态 | `data-source.statusPath` | `started` `loading` `ready` `stale` `hasData` `hasError` `isInitialLoading` `isRefreshing` `inFlightCount` `error` |
| 页面状态   | `page.statusPath`        | 页面刷新等状态                                                                                                     |

另有三个**注入变量**，只在对应组件子树内可用：`$form`（表单状态摘要）、`$crud`（`loading` `refreshing` `itemCount` `total` `hasSelection` `selectionCount` `selectedRowKeys` `query` `pagination` `sort` `filters`）、`$page`。

---

## 4. `data-source`：命名数据源

非渲染节点。结果写入 `name` 对应的作用域路径（未写 `name` 时用节点 `id`），兄弟节点用表达式读取。

```jsonc
[
  {
    "type": "data-source",
    "name": "users",
    "action": "ajax",
    "args": { "url": "/api/users", "params": { "keyword": "${keyword | TRIM}" } },
    "statusPath": "usersStatus",
  },
  { "type": "table", "source": "${users}", "columns": [] },
  {
    "type": "button",
    "label": "刷新",
    "onClick": { "action": "refreshSource", "targetId": "users" },
  },
]
```

### 两种形态（互斥）

| 形态 | 写法                                     | 结果                                       |
| ---- | ---------------------------------------- | ------------------------------------------ |
| 请求 | `"action": "ajax", "args": { "url": … }` | 响应 `data`（经 `responseAdaptor`）        |
| 公式 | `"formula": "${…}"`                      | 表达式结果；依赖的作用域数据变化时自动重算 |

### 字段

| 字段                         | 说明                                                                                                                             |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `name`                       | 发布路径（作用域中的键名）；也是 `refreshSource` 的 `targetId`                                                                   |
| `action` / `args`            | 请求形态：动作名 + [API 配置](03-api-config.md)                                                                                  |
| `formula`                    | 公式形态                                                                                                                         |
| `sendOn`                     | **裸表达式**门控（不带 `${}`）：结果为假时跳过本次请求，`statusPath` 保持上次状态                                                |
| `initFetch`                  | 是否挂载后自动请求，默认 `true`；为 `false` 时需 `refreshSource` / `component:refresh` 触发                                      |
| `dependsOn`                  | 显式声明触发刷新的作用域根路径；不写则自动追踪 `args` 里表达式引用的路径                                                         |
| `interval`                   | 轮询间隔（ms）                                                                                                                   |
| `stopWhen`                   | `"${…}"`，为 `true` 时停止轮询                                                                                                   |
| `initialData`                | 首次结果返回前发布的初始值                                                                                                       |
| `resultMapping`              | 结果整形对象，如 `{ "items": "${payload.list}", "total": "${payload.total}" }`；`payload` / `result` / `response` 均指向原始结果 |
| `mergeToScope`               | `true` 时把结果对象的各键直接并入作用域，而不是挂在一个名字下                                                                    |
| `mergeStrategy` / `mergeKey` | 写入 `name` 路径时与旧值的合并方式，见下表                                                                                       |
| `statusPath`                 | 发布状态摘要的作用域路径                                                                                                         |
| `silent`                     | `true` 时请求失败按 `info` 级提示而非 `error`                                                                                    |
| `control`                    | `{ dedup, retry, throttle, cacheTTL, cacheKey }`，见 [03-api-config.md](03-api-config.md) §5                                     |
| `onSuccess`                  | 请求成功后执行的动作，payload `{ data, dataUpdatedAt }`                                                                          |
| `onError`                    | 请求失败后执行的动作，payload `{ error, failureCount }`                                                                          |

| `mergeStrategy`      | 行为                                     |
| -------------------- | ---------------------------------------- |
| `replace`（默认）    | 覆盖旧值                                 |
| `append` / `prepend` | 数组：新数据接在末尾 / 开头              |
| `merge`              | 对象：浅合并，新值优先                   |
| `upsert`             | 数组：按 `mergeKey` 合并同键项，新项追加 |

### 方法与刷新

| 入口                                                       | 说明                                               |
| ---------------------------------------------------------- | -------------------------------------------------- |
| `{ "action": "refreshSource", "targetId": "<name>" }`      | 按 `name` 刷新数据源；被 `sendOn` 跳过时仍返回成功 |
| `{ "action": "component:refresh", "componentId": "<id>" }` | 同一控制器的组件方法入口                           |
| `component:cancel` / `component:start`                     | 停止（并取消在途请求）/ 恢复控制器                 |

---

## 5. 组件间通信的四种方式

| 需求                | 做法                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------- |
| A 的数据给 B 用     | A 把数据发布到作用域（`data-source` 的 `name`、`statusPath`、`valuesPath`），B 用表达式读取 |
| A 变化后 B 重新取数 | B 的 `data-source` 的 `args` 引用 A 的字段（自动依赖），或显式写 `dependsOn`                |
| A 触发 B 的行为     | 动作：`refreshSource`、`component:<方法>`（各组件页「组件方法」表）                         |
| 字段变化触发副作用  | `reaction` 节点或字段级联动，见 [18-reactions.md](18-reactions.md)                          |

更多配方见 [design-patterns/data-source.md](design-patterns/data-source.md)。

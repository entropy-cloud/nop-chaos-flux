# 事件与动作 (Action Algebra)

> 任意组件的事件字段（`onClick`、`onChange`、渲染器特有事件）与生命周期字段（`onMount` / `onUnmount`）的值都是动作（`ActionSchema` 或 `ActionSchema[]`）。表达式语法见 `02-expression-syntax.md`；ajax 信封与 `responseAdaptor` 见 `03-api-config.md`；`xui:imports` 宿主配置见 `11-host-integration.md`。
>
> 源码：分发 `packages/flux-action-core/src/action-dispatcher/built-in-actions.ts` · 内置动作实现 `packages/flux-runtime/src/action-adapter.ts`

## 最小示例

```jsonc
{
  "type": "button",
  "label": "删除",
  "onClick": {
    "action": "ajax",
    "args": { "url": "/api/delete/1", "method": "delete" },
    "confirmText": "确认删除？",
    "messages": { "success": "已删除", "failed": "删除失败" },
    "then": { "action": "refreshNearest" },
    "onError": { "action": "showToast", "args": { "level": "error", "message": "删除失败" } },
  },
}
```

## 动作形状（ActionShapeFields）

动作对象 = `action` 选择器 + `args` 参数 + 顶层控制/目标字段。

**参数位置**：内置动作的参数统一放 `args` 对象里（`ajax` / `copy` / `download` 缺 `args` 直接编译报错，其余动作缺 `args` 在运行时拿不到参数）。目标定位字段（`targetId` / `componentId` / `dialogId` / `surfaceId` / `_targetCid`）与控制字段写在动作对象顶层，不进 `args`。

### 控制字段

| 字段              | 类型                                      | 默认           | 说明                                                                                                                                            |
| ----------------- | ----------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `when`            | `boolean \| string`                       | 无（总是执行） | 执行前守卫；表达式求值为假时本步跳过（`{ ok: true, skipped: true }`，中性结果：本步 `then` / `onError` / `onSettled` 均不执行，序列继续下一步） |
| `then`            | `ActionSchema \| ActionSchema[]`          | 无             | 本步成功后执行；分支内可用 `result` / `prevResult` / `error` 绑定（见「事件数据流」）                                                           |
| `onError`         | `ActionSchema \| ActionSchema[]`          | 无             | 本步失败后执行；执行后若分支仍失败，原始失败继续向上传播（`onErrorError` 携带分支错误）                                                         |
| `onSettled`       | `ActionSchema \| ActionSchema[]`          | 无             | 成功或失败后都执行；分支失败记入 `settledError`，不改变主结果的成功/失败分类                                                                    |
| `parallel`        | `ActionSchema[]`                          | 无             | 并行执行子动作；聚合结果 `ok = 全部成功`，`data` / `results` 为各分支结果数组，兄弟分支互不取消                                                 |
| `continueOnError` | `boolean`                                 | `false`        | 本步失败后是否继续执行数组中的下一步（默认失败即中断整个序列）                                                                                  |
| `timeout`         | `number`                                  | 无             | 单步超时（ms）；超时返回 `{ ok: false, cancelled: true, timedOut: true }`                                                                       |
| `retry`           | `{ times, delay?, strategy?, maxDelay? }` | 无             | 失败重试；`strategy`: `'fixed'`（默认）\| `'exponential'`；ajax/submit 的重试走请求层（结果带 `attempts` / `failureCount`）                     |
| `debounce`        | `number`                                  | 无             | 防抖（ms）；同 key（`owner:action:target`，owner 依次取模板节点 id / form id / scope id）的待执行派发被后到者取代                               |
| `control`         | `OperationControlConfig`                  | 无             | 请求型动作的扩展控制：`dedup` / `cacheTTL` / `cacheKey` / `throttle` 等（见 `03-api-config.md`）                                                |
| `messages`        | `{ success?, failed? }`                   | 无             | 仅 ajax：请求成功/失败后的自动 toast 文案；独立于 `then`/`onError`，`failed` 提示后抑制默认错误 toast                                           |
| `confirmText`     | `string`                                  | 无             | 仅 ajax：请求前弹确认（走 `env.confirm`）；取消则动作以 `cancelled` 结束，宿主未配 `env.confirm` 时动作失败                                     |
| `preventDefault`  | `boolean \| string`                       | 无（不阻止）   | 命中时在派发前调用 DOM 事件的 `preventDefault()`（支持表达式）                                                                                  |
| `stopPropagation` | `boolean \| string`                       | 无（不阻止）   | 命中时在派发前调用 DOM 事件的 `stopPropagation()`                                                                                               |

要点：

- `then` / `onError` / `onSettled` 接对象或数组；数组内顺序执行，同样受 `continueOnError` 控制。
- `then` 只在成功分支执行，`onError` 只在失败类结果（`ok:false`、`cancelled`、`timedOut`）执行，`onSettled` 两者都执行。
- `when` / `preventDefault` / `stopPropagation` 支持 `${}` 表达式；`preventDefault` / `stopPropagation` 表达式里可读 `event`。

### 目标字段

| 字段          | 类型     | 适用动作                                       | 说明                                                       |
| ------------- | -------- | ---------------------------------------------- | ---------------------------------------------------------- |
| `componentId` | `string` | `component:<method>`、`submitForm`（回落）     | 目标组件句柄 id（先按 handle.id、再按 handle.name 解析）   |
| `_targetCid`  | `number` | `component:<method>`                           | 按编译期分配的节点 cid 精确命中（模板/循环实例）           |
| `targetId`    | `string` | `refreshSource`                                | 目标 data-source 的 `name`（必填，缺失动作失败）           |
| `dialogId`    | `string` | `closeDialog` / `closeDrawer` / `closeSurface` | 目标 surface id；缺省时关当前所在 surface，再缺省关栈顶    |
| `surfaceId`   | `string` | `closeDialog` / `closeDrawer` / `closeSurface` | 同 `dialogId`（三者执行同一 close 语义，只是名字表意不同） |

> `componentName` 目标定位已移除，写了会编译报错；统一用 `componentId`（组件方法返回值里的 `componentName` 元数据与该定位字段无关）。

## 内置动作总表

内置动作共 20 个（注册表 `BUILT_IN_ACTION_REGISTRY`，`packages/flux-core/src/constants.ts`）；导出的 `BUILT_IN_ACTION_NAMES` 在此之上多一个兼容别名 `submit`（= `submitForm`，编译期报 `builtin-action-alias` 诊断，strict 模式升为 error），统一写 `submitForm`：

| 动作                                           | 一句话                                         | 需要宿主能力                   |
| ---------------------------------------------- | ---------------------------------------------- | ------------------------------ |
| `ajax`                                         | 发 HTTP 请求（信封见 `03-api-config.md`）      | `env.fetcher`                  |
| `submitForm`                                   | 提交当前/目标表单                              | —                              |
| `setValue`                                     | 写单个 scope 路径                              | —                              |
| `setValues`                                    | 批量写 scope 路径                              | —                              |
| `openDialog`                                   | 打开对话框（动作式 surface）                   | surface runtime                |
| `openDrawer`                                   | 打开抽屉（动作式 surface）                     | surface runtime                |
| `closeDialog` / `closeDrawer` / `closeSurface` | 关闭 surface（同语义不同表意）                 | surface runtime                |
| `refreshTable`                                 | page 级 refreshTick 自增（见下文说明）         | —                              |
| `refreshSource`                                | 按名字刷新指定 data-source                     | —                              |
| `refreshNearest`                               | 沿 scope 链向上找最近可刷新目标并刷新          | —                              |
| `showToast`                                    | 轻提示                                         | `env.notify`                   |
| `confirm`                                      | 确认框，返回 `{ confirmed }`                   | `env.confirm`                  |
| `alert`                                        | 警告框（无 `env.alert` 时降级为 info toast）   | `env.alert`（可选）            |
| `navigate`                                     | 路由跳转 / 后退                                | `env.navigate`                 |
| `print`                                        | 页面打印                                       | `env.print`                    |
| `copy`                                         | 写剪贴板                                       | `env.clipboard`                |
| `download`                                     | 下载文件（blob 请求 / data: URL / 端点取 url） | `env.fetcher`（blob/端点请求） |
| `pick`                                         | picker 弹层内容回传选中值                      | 宿主 picker                    |
| `component:<method>`                           | 调用组件实例方法（见「组件方法」）             | —                              |
| `<namespace>:<method>`                         | 调用命名空间动作（见「命名空间动作」）         | `env.importLoader`             |

### ajax

发起 HTTP 请求；`args` 即 ApiSchema（`url` 必填；完整字段见 `03-api-config.md`）。返回 `{ ok, data }`，`data` 为信封数据。

```jsonc
{
  "action": "ajax",
  "args": { "url": "/api/users", "method": "post", "data": { "name": "${name}" } },
  "then": { "action": "showToast", "args": { "level": "success", "message": "已保存" } },
}
```

### submitForm

提交表单：优先当前上下文的 form；不在表单上下文时（如 dialog footer 按钮）按 `componentId` 从组件注册表解析 `type: 'form'` 句柄调 `submit`；两者都不可得则动作失败。无参数。

```jsonc
{ "type": "button", "label": "提交", "onClick": { "action": "submitForm" } }
```

### setValue / setValues

写当前 scope。`setValue`：`path`（缺省写根）、`value`（必填，缺失动作失败）。`setValues`：`values`（必填，键为路径）、`path`（可选，作为各键的前缀）；上下文有 form 时走 `form.setValues`，否则逐键 `scope.update`。

```jsonc
[
  { "action": "setValue", "args": { "path": "filters.status", "value": "active" } },
  {
    "action": "setValues",
    "args": { "path": "filters", "values": { "status": "active", "page": 1 } },
  },
]
```

### openDialog / openDrawer

打开动作式 surface；`args`：

| 参数              | 类型                             | 默认    | 说明                                                                                               |
| ----------------- | -------------------------------- | ------- | -------------------------------------------------------------------------------------------------- |
| `title`           | `string`                         | 无      | 标题                                                                                               |
| `body`            | `Schema`                         | 无      | 内容 schema（子作用域继承打开者 scope + `data`）                                                   |
| `actions`         | `Schema[]`                       | 无      | 底部按钮区 schema                                                                                  |
| `data`            | `object`                         | 无      | 注入 surface scope 的初始数据（表单初始值）                                                        |
| `isolate`         | `boolean`                        | `false` | 隔离 surface scope（不继承父 scope 数据）                                                          |
| `closeOnSubmit`   | `boolean`                        | `false` | body 内 `submitScope: 'surface'` 表单提交成功后自动关闭（先跑 `onSubmitSuccess` 再关闭；失败不关） |
| `onClose`         | `ActionSchema \| ActionSchema[]` | 无      | surface 关闭后（任意路径）在 owner 上下文执行                                                      |
| `onSubmitSuccess` | `ActionSchema \| ActionSchema[]` | 无      | surface 表单提交成功后执行（`$formData` / `$result` 可用）                                         |
| `onSubmitError`   | `ActionSchema \| ActionSchema[]` | 无      | surface 表单提交失败后执行（`$formData` / `$result`=error）；不替代默认错误 toast                  |

另接受 `className` / `testid` 直通到 surface 根节点。返回 `{ ok: true, data: { dialogId | drawerId } }`；surface scope 内写入 `dialogId`（drawer 另写 `drawerId`）。lifecycle callback 的触发顺序与 owner 上下文规则见 `docs/architecture/surface-lifecycle-callbacks.md`；完整配方见 `design-patterns/page-dialog-drawer.md`。

```jsonc
{
  "action": "openDialog",
  "args": {
    "title": "新建用户",
    "data": { "role": "viewer" },
    "closeOnSubmit": true,
    "onSubmitSuccess": { "action": "refreshNearest" },
    "body": [
      {
        "type": "form",
        "submitScope": "surface",
        "body": [
          { "type": "input-text", "name": "name", "label": "姓名", "required": true },
          { "type": "button", "label": "保存", "onClick": { "action": "submitForm" } },
        ],
      },
    ],
  },
}
```

### closeDialog / closeDrawer / closeSurface

关闭 surface。目标解析顺序：`surfaceId`（或 `dialogId`）→ 当前 `ctx.dialogId`（按钮所在的 surface）→ 关闭栈顶。无参数。

```jsonc
[{ "action": "closeDialog", "dialogId": "editor-1" }, { "action": "closeSurface" }]
```

### refreshTable

page 级 `refreshTick` 自增（出现在 page status summary 里）。**不会**重新请求任何表格数据；刷新表格用 `refreshNearest`、`refreshSource` 或 `component:refresh`。

```jsonc
{ "action": "refreshTable" }
```

### refreshSource

按 `targetId`（顶层字段，必填，= data-source 的 `name`）刷新对应 data-source；找不到返回 `{ ok: false, error }`。

```jsonc
{ "action": "refreshSource", "targetId": "cityList" }
```

### refreshNearest

从当前 scope 沿父链向上找最近的「可刷新目标」并刷新。`args`：

| 参数         | 类型                                                    | 默认       | 说明                                                                                            |
| ------------ | ------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------- |
| `targetType` | `'auto' \| 'crud' \| 'tree' \| 'form' \| 'data-source'` | `'auto'`   | 限定目标类型；`'auto'` 在每层先查组件（crud/tree/form）再查 data-source，取第一个命中           |
| `notFound`   | `'silent' \| 'error'`                                   | `'silent'` | `'silent'`：返回 `{ ok: true, data: { found: false } }`；`'error'`：返回 `{ ok: false, error }` |

命中组件（crud/tree/form）走其 `refresh` 能力；命中 data-source 走 `refreshDataSource`。适用于 dialog 提交后刷新外层列表（不知道外层 id/name）。

```jsonc
{ "action": "refreshNearest", "args": { "targetType": "crud" } }
```

### showToast

| 参数      | 类型                                          | 默认                              | 说明                      |
| --------- | --------------------------------------------- | --------------------------------- | ------------------------- |
| `level`   | `'info' \| 'success' \| 'warning' \| 'error'` | `'info'`                          | 级别；非法值回落 `'info'` |
| `message` | `string`                                      | `'flux.action.completed'`（i18n） | 文案（过 i18n `t()`）     |

```jsonc
{ "action": "showToast", "args": { "level": "success", "message": "已保存" } }
```

### confirm / alert

| 参数      | 类型     | 默认                                                             | 说明 |
| --------- | -------- | ---------------------------------------------------------------- | ---- |
| `message` | `string` | confirm 缺省走 i18n `flux.action.confirmPrompt`；alert 缺省 `''` | 正文 |
| `title`   | `string` | 无                                                               | 标题 |

`confirm` 返回 `{ ok: true, data: { confirmed } }`（用户取消也是 ok，看 `confirmed`）；宿主未配 `env.confirm` 时动作失败。`alert` 无 `env.alert` 时降级为 info toast。

```jsonc
{
  "action": "confirm",
  "args": { "title": "删除", "message": "确认删除这条记录？" },
  "then": { "action": "ajax", "args": { "url": "/api/delete/1", "method": "delete" } },
}
```

### navigate

| 参数      | 类型      | 默认    | 说明                                                                 |
| --------- | --------- | ------- | -------------------------------------------------------------------- |
| `url`     | `string`  | 无      | 目标地址；与 `back` 至少给一个，否则动作失败；非安全 scheme 会被拒绝 |
| `back`    | `boolean` | `false` | `true` 时历史后退（忽略 `url`）                                      |
| `replace` | `boolean` | `false` | `true` 时 `history.replace` 语义                                     |

```jsonc
{ "action": "navigate", "args": { "url": "/orders" } }
```

### print / copy / download

宿主通道动作：

- `print`：调 `env.print`；通道缺失 → warning toast + 动作失败。无参数。
- `copy`：`content`（必填非空字符串）写入 `env.clipboard`；`successMessage`（可选）覆盖默认成功文案「已复制」；通道缺失/写入失败明确报错。
- `download`：`api`（对象，走 blob 请求管线）或 `url`（`data:` URL 直接保存；普通端点则请求并读响应里的 `data.url`，再按 data:/http(s) 保存）二选一；`filename`（可选）覆盖文件名。失败走 `flux.action.downloadFailed` 错误 toast。

```jsonc
[
  {
    "action": "copy",
    "args": { "content": "https://demo.example/x/${id}", "successMessage": "链接已复制" },
  },
  { "action": "download", "args": { "url": "/api/export", "filename": "users.csv" } },
  { "action": "print" },
]
```

### pick

picker 弹层内容的无 id 选择触发：`args.value` / `args.rows` 交给外层宿主 picker 处理（跨 scope 回写表单字段、关弹层都由 picker 的 Confirm 完成）。仅在有 picker 上下文（`ctx.picker`）时可用。

```jsonc
{
  "type": "button",
  "label": "选这个",
  "onClick": { "action": "pick", "args": { "value": "${item.id}", "rows": "${item}" } },
}
```

## 组件方法（`component:<method>`）

`action: "component:<method>"` 调用目标组件实例暴露的方法。目标用顶层 `componentId`（或循环/模板实例的 `_targetCid`），参数放 `args`。方法名与参数以各组件页「组件方法」表为准（编译期拿到目标绑定元数据时可静态校验方法与 args，否则给 `unvalidated-component-target` 警告；写错在运行时返回 `{ ok: false }`）；返回值带 `componentId` / `componentName` / `componentType` 元数据。

```jsonc
[
  { "type": "form", "id": "myForm", "body": [] },
  {
    "type": "button",
    "label": "提交",
    "onClick": { "action": "component:submit", "componentId": "myForm" },
  },
]
```

常用例子：form 的 `submit` / `reset` / `validate` / `setValue` / `setValues` / `getValues` / `refresh`；crud 的 `refresh` / `querySubmit` / `queryReset` / `getSelection` / `clearSelection`；tabs 的 `setValue` / `getValue` / `addTab` / `removeTab` / `renameTab` / `moveTab`；data-source 的 `refresh` / `cancel` / `start`。全量清单见各 `design-patterns/<组件>.md`。

## 命名空间动作（`<namespace>:<method>` 与命名动作）

- **导入命名空间**：子树声明 `xui:imports` 后即可调 `<as>:<method>`（宿主配置与 `ImportedLibraryModule` 契约见 `11-host-integration.md`）。
- **命名动作（`xui:actions`）**：节点上的 `"xui:actions": { "<名>": <ActionSchema> }` 定义词法命名动作（名字不含冒号、不得与内置动作重名）；同树可用裸名直接调用（`{ "action": "<名>" }`），payload 键会合并进分支的求值绑定。

```jsonc
{
  "type": "page",
  "xui:actions": {
    "reloadList": { "action": "refreshSource", "targetId": "userList" },
  },
  "body": [{ "type": "button", "label": "刷新", "onClick": { "action": "reloadList" } }],
}
```

## 事件数据流

动作参数里的表达式按以下绑定求值（`args` 内可用 `${}` 引用）：

| 绑定                     | 可用场景                                                                       | 内容                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `${event.*}`             | 渲染器把 payload 放进 `evaluationBindings` 时（多数数据/图表类组件的特有事件） | 事件 payload 对象（必有字符串 `type`；DOM 事件为归一化副本，自定义 payload 缺 `type` 时合成 `'custom'`）    |
| `${result}` / `${error}` | `then` / `onError` / `onSettled` 分支                                          | 上一步 `ActionResult`（`ok` / `data` / `error` / `cancelled` / `attempts` 等）；失败分支 `error` 为错误对象 |
| `${prevResult}`          | 链式分支                                                                       | 上一步之前的最近结果                                                                                        |
| reaction 触发            | `type: 'reaction'` 节点的 `actions`                                            | `value` / `prev` / `changed` / `changedPaths`（见 `18-reactions.md`）                                       |

> 纯 DOM 事件（如 button `onClick`）的 payload 在 `ctx.event` 上；`preventDefault` / `stopPropagation` 表达式与部分组件的特有事件可读 `${event.*}`，是否注入以该组件页的事件表说明为准。

`confirm` 的结果形态 `{ confirmed }` 在 `then` 分支经 `${result.data.confirmed}` 读取；dialog 提交结果经 lifecycle callback 的 `$result` 读取。

# 表单提交与校验

> `form` 是表单容器：负责初始化（`initAction`/`loadAction`）、提交管线（`submitAction` + 成功/失败回调）、布局与状态发布。字段级与跨字段校验规则统一见 [`../06-form-validation.md`](../06-form-validation.md)；动作写法见 [`../04-action-system.md`](../04-action-system.md)。

> 源码：`packages/flux-renderers-form/src/renderers/form.tsx` · 契约：`packages/flux-renderers-form/src/renderers/form-definition.ts`（slots 见 `packages/flux-renderers-form/src/renderers/form-definition-parts/`）

## 最小示例

```json
{
  "type": "form",
  "id": "userForm",
  "submitAction": { "action": "ajax", "args": { "url": "/api/users", "method": "post" } },
  "onSubmitSuccess": {
    "action": "showToast",
    "args": { "level": "success", "message": "保存成功" }
  },
  "onSubmitError": {
    "action": "showToast",
    "args": { "level": "error", "message": "${error.message}" }
  },
  "body": [
    { "type": "input-text", "name": "name", "label": "姓名", "required": true },
    { "type": "input-email", "name": "email", "label": "邮箱", "required": true },
    {
      "type": "button",
      "label": "提交",
      "variant": "default",
      "onClick": { "action": "submitForm" }
    }
  ]
}
```

> 按钮在 form body / actions 内时，`submitForm` 直接取当前 form 上下文，无需 `componentId`。按钮在 dialog / drawer 内、form 之外（如弹层 footer）时，若该弹层内的 form 声明了 `submitScope: 'surface'`，`submitForm` 自动解析到它；其它位置（如 page footer）不在表单上下文也不是弹层，必须用顶层 `componentId` 指定 form。

## Props

| 属性                 | 类型                                                               | 默认值   | 说明                                                                                                                                                                                                                             |
| -------------------- | ------------------------------------------------------------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data`               | `object`                                                           | -        | 挂载时的初始表单值。dialog/drawer 内的 form 未写 `data` 时，继承 surface 打开时的数据作为初始值（AMIS 对齐，剔除 `dialogId`/`drawerId`）。                                                                                       |
| `autoInit`           | `boolean`                                                          | `true`   | 为 true 时挂载后自动执行一次 `initAction`（按激活键去重）。                                                                                                                                                                      |
| `autoLoad`           | `boolean`                                                          | `true`   | 为 true 时挂载后自动执行 `loadAction`，其结果作为表单值。                                                                                                                                                                        |
| `valuesPath`         | `string`                                                           | -        | 把当前表单值快照发布到父 scope 的命名路径（见下方「子作用域分区」）。                                                                                                                                                            |
| `statusPath`         | `string`                                                           | -        | 把表单状态摘要（校验/触碰状态）发布到父 scope 的命名路径。                                                                                                                                                                       |
| `mode`               | `"normal"` \| `"horizontal"` \| `"inline"`                         | `normal` | 布局模式；`inline` 下 `columnCount` 网格不生效。                                                                                                                                                                                 |
| `labelAlign`         | `"top"` \| `"left"` \| `"right"`                                   | -        | 下发给字段默认的标签对齐（horizontal 布局下生效）。                                                                                                                                                                              |
| `labelWidth`         | `string` \| `number`                                               | -        | 标签列宽（如 `"120px"` 或栅格比例数）；仅 horizontal 布局。                                                                                                                                                                      |
| `gap`                | `number` \| `string`                                               | -        | body 字段间距（`stack-*`/`hstack-*` 别名或原始长度）。                                                                                                                                                                           |
| `columnCount`        | `number`                                                           | -        | body 以 CSS grid 渲染为指定列数；小于 1 时收敛为 1。                                                                                                                                                                             |
| `bodyClassName`      | `string`                                                           | -        | 附加到 body 区域的 className。                                                                                                                                                                                                   |
| `actionsClassName`   | `string`                                                           | -        | 附加到 actions 区域的 className。                                                                                                                                                                                                |
| `submitScope`        | `"local"` \| `"surface"`                                           | `local`  | `surface` 时提交成功/失败还触发外层 surface 的 `onSubmitSuccess`/`onSubmitError` 回调，并把本 form 注册为弹层的可提交表单（footer 按钮 `submitForm` 的解析目标）。                                                               |
| `submitOnChange`     | `boolean`                                                          | `false`  | 需已配置 `submitAction` 或 `target`；值变化后 300ms 防抖自动提交，挂载时的初始快照不触发。                                                                                                                                       |
| `target`             | `string`                                                           | -        | AMIS 对齐：提交成功后把表单值投递给指定组件（组件注册表按 `id`/`name` 解析，典型为 crud；目标的 `querySubmit` 能力收到 `{ values }`）。                                                                                          |
| `preventEnterSubmit` | `boolean`                                                          | `false`  | 为 true 时 Enter 不触发提交。默认（配置了 `submitAction` 时）Enter 提交。                                                                                                                                                        |
| `autoFocus`          | `boolean`                                                          | `false`  | 挂载后聚焦 body 内第一个可聚焦控件。                                                                                                                                                                                             |
| `scrollToFirstError` | `boolean`                                                          | `false`  | 校验失败聚焦第一个错误控件时，额外 `scrollIntoView` 平滑滚动居中。                                                                                                                                                               |
| `static`             | `boolean` \| `string`                                              | `false`  | 为真值时向所有子字段下发只读呈现快照；actions 区域不隐藏。                                                                                                                                                                       |
| `rules`              | `FormCrossFieldRule[]`                                             | -        | 表单级跨字段校验规则，每条 `{ rule, field, target, message? }`；`rule` 仅支持 `equalsField`/`notEqualsField`，`field` 是规则落在其上的字段、`target` 是比较对象字段。见 [`../06-form-validation.md`](../06-form-validation.md)。 |
| `hiddenFieldPolicy`  | `{ validateWhenHidden?: boolean; clearValueWhenHidden?: boolean }` | -        | 控制隐藏字段是否参与校验、隐藏时是否清值。                                                                                                                                                                                       |

其余通用属性（`id`/`label`/`className`/`visible`/`disabled`…）见 [`../README.md#5-跨组件共性`](../README.md#5-跨组件共性)。

## 事件

| 事件              | payload                | 说明                                                                           |
| ----------------- | ---------------------- | ------------------------------------------------------------------------------ |
| `initAction`      | -                      | form 运行时创建后执行（`autoInit` 门控）；动作 ctx 提供 `form`。               |
| `loadAction`      | -                      | 挂载后拉取初始值写入表单（`autoLoad` 门控）；也是 `component:refresh` 的后端。 |
| `submitAction`    | -                      | 主提交管线。执行前先整表校验；动作 ctx 提供 `form`。                           |
| `onSubmitSuccess` | `${result}`            | 提交成功后执行，模板可用 `${result}` 读提交结果。                              |
| `onSubmitError`   | `${result}` `${error}` | 提交失败后执行，模板可用 `${result}`/`${error}`。                              |
| `onValidateError` | `${result}` `${error}` | 校验未通过、提交被拦截时执行（不执行 `submitAction`）。                        |

## 插槽

| 插槽      | 作用域参数（`$slot.xxx`） | 说明                                  |
| --------- | ------------------------- | ------------------------------------- |
| `body`    | -                         | 表单字段区域（schema 键 `body`）。    |
| `actions` | -                         | 表单按钮区域（schema 键 `actions`）。 |

## 组件方法

| `component:<id>` | 参数              | 返回              | 说明                                                |
| ---------------- | ----------------- | ----------------- | --------------------------------------------------- |
| `submit`         | -                 | -                 | 提交当前表单（等价内置 `submitForm` 指到该 form）。 |
| `refresh`        | -                 | -                 | 重跑 `loadAction`。                                 |
| `validate`       | -                 | `{ ok, errors? }` | 校验当前表单并返回结果。                            |
| `reset`          | `{ values? }`     | -                 | 重置表单值，可带新初始值。                          |
| `setValue`       | `{ name, value }` | -                 | 设置单个字段值。                                    |
| `setValues`      | `{ values }`      | -                 | 合并多个字段值。                                    |
| `getValues`      | -                 | `object`          | 读取当前表单值快照。                                |

## 注入局部变量

form 作用域内（含 body 字段与生命周期动作）可用 `$form`：

| 字段                                                                     | 说明                             |
| ------------------------------------------------------------------------ | -------------------------------- |
| `$form.id` / `$form.name`                                                | 表单标识（可选）。               |
| `$form.submitting` / `$form.validating`                                  | 提交中 / 校验中。                |
| `$form.dirty` / `$form.touched` / `$form.visited`                        | 值改动 / 字段触碰 / 字段访问过。 |
| `$form.valid` / `$form.invalid` / `$form.hasErrors` / `$form.errorCount` | 校验状态摘要。                   |

## 进阶

- **提交管线顺序**：整表校验（`validateOn: submit` 档）→ 通过才执行 `submitAction` → `onSubmitSuccess`/`onSubmitError`；校验不过走 `onValidateError`，且失败后自动聚焦第一个错误控件（`scrollToFirstError` 追加滚动）。
- **Enter 提交**：配置了 `submitAction` 时 Enter 触发提交；`textarea`、按钮/链接、`role="button|checkbox|switch|radio"` 控件与 IME 组合输入不触发；`preventEnterSubmit: true` 全局禁用。
- **target-only 表单**：只配 `target` 不配 `submitAction` 时，配合 `submitOnChange` 即「筛选表单 → crud 查询」模式（值变化直接 `querySubmit` 投递，不走提交管线）。
- **加载状态投影**：form 根元素带 `data-load-state="idle|loading|loaded|error"`，e2e 可等待 `loaded`/`error` 而非盲等网络空闲。
- form 是 owner 渲染器（`scopePolicy: form`），内部字段通过 `FormContext` 拿到 form 运行时；`componentRegistryPolicy: new`，form 内组件注册表独立命名空间。

## 嵌套表单 (Fieldset)

> 源码：`packages/flux-renderers-form/src/renderers/fieldset.tsx`（契约同文件内 `fieldsetRendererDefinition`）

`fieldset` 是 form 内的分组容器（非独立表单，字段仍落在同一个 form 的数据里）：

```json
{
  "type": "form",
  "id": "orderForm",
  "body": [
    {
      "type": "fieldset",
      "title": "基本信息",
      "body": [
        { "type": "input-text", "name": "orderNo", "label": "订单号", "required": true },
        { "type": "input-date", "name": "orderDate", "label": "订单日期" }
      ]
    },
    {
      "type": "fieldset",
      "title": "收货信息",
      "collapsible": true,
      "body": [
        { "type": "input-text", "name": "receiver", "label": "收货人", "required": true },
        { "type": "textarea", "name": "address", "label": "地址" }
      ]
    },
    {
      "type": "button",
      "label": "提交订单",
      "variant": "default",
      "onClick": { "action": "submitForm" }
    }
  ]
}
```

| 属性                               | 类型                 | 默认值 | 说明                                               |
| ---------------------------------- | -------------------- | ------ | -------------------------------------------------- |
| `title`                            | `string`             | -      | legend 文本。                                      |
| `collapsible`                      | `boolean`            | -      | 为 true 时点击标题可折叠 body。                    |
| `collapsed`                        | `boolean`            | -      | 初始折叠态（仅 `collapsible: true` 时生效）。      |
| `columnCount`                      | `number`             | -      | body 以 CSS grid 渲染为指定列数；小于 1 收敛为 1。 |
| `gap`                              | `number` \| `string` | -      | body 字段间距。                                    |
| `bodyClassName` / `titleClassName` | `string`             | -      | 附加到 body / 标题的 className。                   |

折叠体内部出现校验错误（`aria-invalid`）时会自动展开，避免提交阻断被 `display:none` 藏住。

## 弹窗表单（提交后刷新上游数据）

> 提交成功后刷新数据源用 `refreshSource` + 顶层 `targetId`；或刷新 CRUD 用 `component:refresh` + `componentId`。

```json
{
  "type": "button",
  "label": "编辑",
  "onClick": {
    "action": "openDialog",
    "args": {
      "title": "编辑用户",
      "data": { "id": "${id}", "name": "${name}" },
      "body": {
        "type": "form",
        "id": "editForm",
        "submitAction": {
          "action": "ajax",
          "args": { "url": "/api/users/${id}", "method": "put" }
        },
        "onSubmitSuccess": {
          "action": "closeSurface",
          "then": { "action": "refreshSource", "targetId": "pagedUsers" }
        },
        "body": [
          { "type": "input-text", "name": "name", "label": "姓名", "required": true },
          { "type": "input-email", "name": "email", "label": "邮箱" },
          { "type": "button", "label": "保存", "onClick": { "action": "submitForm" } }
        ]
      }
    }
  }
}
```

**关键点**：弹层内的按钮用 `submitForm` 触发提交（在 form body 内可直接取到表单上下文），提交逻辑（校验 → ajax → 成功/失败分支）全部由表单节点自己掌管；`onSubmitSuccess` 里 `then` 串联「关弹层 → 刷数据源」。

## 子作用域分区 (valuesPath)

`valuesPath` 把本表单的数据**发布到 scope 的一个命名子路径**下，而不是平铺到父 scope。常用于：

- 把一组筛选字段收拢成一个对象（供 `data-source` 的 `dependsOn` 监听）；
- wizard 里每步表单各占一个子路径，最后 `onComplete` 汇总；
- 主从联动里把"当前选中"写成一个过滤对象。

```jsonc
{
  "type": "form",
  "id": "treeFilterForm",
  "valuesPath": "treeFilter", // 表单值 → scope.treeFilter
  "bodyClassName": "p-0",
  "body": [
    {
      "type": "input-tree",
      "name": "deptId",
      "treeMode": "radio",
      "options": "${deptTree?.items}",
    },
  ],
}
```

兄弟节点即可监听该路径：

```jsonc
{
  "type": "data-source",
  "name": "usersDS",
  "dependsOn": ["treeFilter"], // treeFilter 变化即重跑
  "sendOn": "treeFilter?.deptId", // 有值才发请求
  "action": "ajax",
  "args": {
    "url": "/api/users",
    "method": "get",
    "data": { "deptId": "${treeFilter?.deptId ?? \"\"}" },
  },
}
```

**关键点**：

- `valuesPath` 写的是 scope 相对路径（如 `treeFilter`、`wizardData.step1`、`mdFilter`）；表单值快照会写到该路径下，父 scope 通过 `${treeFilter.deptId}` 读取。
- 多个表单用不同 `valuesPath` 即可把数据分区隔离，互不覆盖。
- 与 `valueStatePath`（状态所有权三档中的 `scope` 档，见 [`../08-tabs-state.md`](../08-tabs-state.md)）不同：`valuesPath` 管的是**表单数据落点**，`valueStatePath` 管的是**控件受控状态落点**。

> 完整真实范例：树过滤 `apps/playground/src/complex-pages/page-schemas/tree-crud.json`、wizard 分步 `form-wizard.json`、主从联动 `master-detail.json`。组合示例见 [`examples/master-detail.md`](../examples/master-detail.md) 与 [`examples/wizard-values-path.md`](../examples/wizard-values-path.md)。

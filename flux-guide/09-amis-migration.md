# 与 AMIS 的主要差异

| 特性     | AMIS                                                                 | Flux                                                                                                                                                                                                                                                            |
| -------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 动作系统 | `actionType` + `onEvent`                                             | Action Algebra (`onClick` + `action`，内置动作 20 个 + `component:<method>` + 命名空间动作)                                                                                                                                                                     |
| 数据源   | 组件级 `api`/`source`；`service` 组合容器 + `schemaApi` 动态页面加载 | `data-source` 负责请求取数 + action 链编排；`dynamic-renderer` 替代 `schemaApi` 动态加载页面 schema。**Flux 无 `service` 组件**——其"基于数据态切换 body/empty/error/loading 渲染"的能力可由 `data-source formula` + `container`/`dynamic-renderer` 组合等价替代 |
| 表单提交 | `api` 直接配置                                                       | `submitAction` + `onSubmitSuccess/onSubmitError`                                                                                                                                                                                                                |
| 弹窗     | `actionType:'dialog'`                                                | `openDialog` action                                                                                                                                                                                                                                             |
| 类型系统 | `type` 字段                                                          | `type` 字段 + 编译期校验（未知 type / 未知属性可报错）                                                                                                                                                                                                          |
| 样式     | className + CSS                                                      | Tailwind + `cn()` + `data-slot`                                                                                                                                                                                                                                 |
| 移动端   | 无专门支持                                                           | `flux-renderers-mobile` 包                                                                                                                                                                                                                                      |
| 表达式   | `${expr}`                                                            | `${expr}` (编译期预编译)                                                                                                                                                                                                                                        |
| 状态管理 | MobX store                                                           | Zustand + ScopeRef                                                                                                                                                                                                                                              |
| 校验     | 组件级 `validations`                                                 | 字段级属性（`required`/`minLength`/`maxLength`/`min`/`max`/`pattern`/`format`/`validate`）+ 表单级 `rules`                                                                                                                                                      |
| 结构节点 | 无                                                                   | fragment / loop / recurse / reaction                                                                                                                                                                                                                            |

---

## 属性映射总览

从 AMIS 迁移时，属性在转换层（`flux-web.xlib`）处理。以下按组件类别列出映射；右列所有 Flux 属性/动作名均以当前源码为准。

### 全局属性（所有组件适用）

| AMIS 属性        | Flux 属性        | 说明                                                                         |
| ---------------- | ---------------- | ---------------------------------------------------------------------------- |
| `visibleOn`      | `visible`        | 条件显示表达式（Flux 中 `when`/`visible`/`hidden` 均为表达式字段，效果等价） |
| `hiddenOn`       | `hidden`         | 条件隐藏表达式                                                               |
| `disabledOn`     | `disabled`       | 条件禁用表达式                                                               |
| `className`      | `className`      | 直接对应                                                                     |
| `labelClassName` | `labelClassName` | 表单字段级属性（`BoundFieldSchemaBase`），非表单字段无此属性                 |

### Button / DropdownButton

| AMIS 属性                 | Flux 属性  | 说明                                             |
| ------------------------- | ---------- | ------------------------------------------------ |
| `level`                   | `variant`  | 取值映射见下文「button.variant 取值」            |
| `icon`                    | `icon`     | 直接对应                                         |
| `label`                   | `label`    | 直接对应                                         |
| `disabled`                | `disabled` | 直接对应                                         |
| `tooltip`                 | `tooltip`  | 直接对应                                         |
| `iconOnly`                | （删除）   | 无对应属性；图标按钮用 `size: "icon"` 族         |
| `visibleOn`               | `visible`  | 条件显示表达式                                   |
| `level`（dropdown-group） | `variant`  | 同 button（dropdown-button 另有 `items` 菜单项） |

### actionType → action 转换

AMIS 的 `actionType` + `api`/`dialog`/`drawer` 组合在 Flux 中被转换为具体的 action 类型：

| AMIS actionType      | Flux action                                                                 | 说明                                       |
| -------------------- | --------------------------------------------------------------------------- | ------------------------------------------ |
| `ajax`（或有 `api`） | `{action: 'ajax', args: {url, method, data, ...}}`                          | API 调用                                   |
| `dialog`             | `{action: 'openDialog', args: {...}}`                                       | 打开弹窗                                   |
| `drawer`             | `{action: 'openDrawer', args: {...}}`                                       | 打开抽屉                                   |
| `reload`             | `{action: 'refreshNearest'}`                                                | 刷新最近数据源                             |
| `close` / `cancel`   | `{action: 'closeSurface'}`（弹窗/抽屉内也可 `closeDialog` / `closeDrawer`） | 关闭弹层                                   |
| `copy`               | `{action: 'copy', args: {content}}`                                         | 复制到剪贴板（需宿主提供 `env.clipboard`） |
| `toast`              | `{action: 'showToast', args: {message, level}}`                             | 显示通知                                   |
| `link`               | `{action: 'navigate', args: {url}}`                                         | 页面跳转                                   |
| `url`                | `{action: 'navigate', args: {url, replace}}`                                | URL 跳转                                   |
| `submit`             | `{action: 'submitForm'}`（别名 `submit`）                                   | 提交表单                                   |
| `custom`             | （保留 `onClick`）                                                          | 自定义动作                                 |

### AMIS action 中被删除的属性

以下 AMIS action 属性在 Flux 中不存在或换形：

| AMIS 属性     | 说明                                                     |
| ------------- | -------------------------------------------------------- |
| `actionType`  | 转换为 `action` 类型                                     |
| `type`        | 重复的类型标识                                           |
| `actions`     | 子动作列表（Flux 用 `parallel`）                         |
| `api`         | 转换为 `ajax` action 的 `args`（url/method/data）        |
| `dialog`      | 转换为 `openDialog` action                               |
| `drawer`      | 转换为 `openDrawer` action                               |
| `feedback`    | Flux 无此概念                                            |
| `confirmText` | 保留为 action 顶层字段 `confirmText`（ajax 等通用）      |
| `messages`    | 保留为 action 顶层字段 `messages`（`{success, failed}`） |
| `initApi`     | Flux 无此概念                                            |
| `onEvent`     | Flux 用 reaction 系统                                    |
| `content`     | 转换为 action args                                       |
| `link`        | 转换为 `navigate` action                                 |
| `url`         | 转换为 `navigate` action                                 |
| `blank`       | 转换为 `navigate` action 的 `replace` 参数               |
| `copyFormat`  | Flux `copy` action 无格式参数                            |
| `target`      | Flux 用 `targetId` / `componentId`                       |
| `batch`       | Flux 无此概念（批量操作用 checkbox selection）           |
| `source`      | 转换为容器/表格类的 `loadAction`                         |

### Grid Column

| AMIS 属性         | Flux 属性       | 说明                                                |
| ----------------- | --------------- | --------------------------------------------------- |
| `name`            | `name`          | 列字段名                                            |
| `label`           | `label`         | 列标题（支持 i18n）                                 |
| `width`           | `width`         | 直接对应                                            |
| `sortable`        | `sortable`      | 直接对应                                            |
| `align`           | `align`         | 直接对应                                            |
| `fixed`           | `fixed`         | 直接对应（`'left' \| 'right'`）                     |
| `toggled`         | `toggled`       | 列是否默认显示                                      |
| `visibleOn`       | `visible`       | 条件显示表达式                                      |
| `disabledOn`      | `disabled`      | 条件禁用表达式                                      |
| `className`       | `className`     | 直接对应                                            |
| `classNameExpr`   | `classNameExpr` | Flux 列级原生支持单元格条件 className 表达式        |
| `headerAlign`     | `headerAlign`   | 直接对应                                            |
| `vAlign`          | `vAlign`        | 直接对应                                            |
| `minWidth`        | `minWidth`      | 直接对应                                            |
| `maxWidth`        | `maxWidth`      | 直接对应                                            |
| `resizable`       | `resizable`     | 直接对应                                            |
| `copyable`        | `copyable`      | 直接对应                                            |
| `searchable`      | `searchable`    | 直接对应                                            |
| `filterable`      | `filterable`    | 直接对应                                            |
| `quickEdit`       | `quickEdit`     | 直接对应                                            |
| `editable`        | `editable`      | 直接对应（单元格级原地编辑，优先于 quickEdit）      |
| `popOver`         | `popOver`       | 直接对应                                            |
| `labelClassName`  | （无列级对应）  | Flux 表格列不声明 labelClassName                    |
| `breakpoint`      | （删除）        | AMIS 响应式列配置，Flux 不支持                      |
| `backgroundScale` | （删除）        | AMIS 特有，Flux 不支持                              |
| `groupName`       | （删除）        | AMIS 分组列配置，Flux 不支持（列分组用 `children`） |

### Picker

AMIS picker 弹出一个 CRUD 表格页面供用户选择。`pickerSchema` 定义了弹出页面的 CRUD schema。

Flux picker 的结构：

```jsonc
{
  "type": "picker",
  "pickerPopup": { "type": "dialog", "size": "lg", "title": "选择..." }, // 弹出层配置（替代 pickerDialog）
  "pickerSchema": {
    // 弹窗内容（任意 BaseSchema）
    "type": "crud",
    "loadAction": { "action": "ajax", "args": { "url": "/api/users" }, "dependsOn": ["query"] },
    "columns": [{ "name": "name", "label": "姓名" }],
    "selection": { "type": "checkbox", "keepOnPageChange": true }, // 多选由 CRUD 原生支持
    "selectionOwnership": "scope",
    "selectionStatePath": "$_picker.selection", // 发布指向 picker 固定名（转换器/作者接线）
    "dataStatePath": "$_picker.rows",
  },
  "valueField": "id", // 值字段
  "labelField": "name", // 标签字段
  "multiple": true,
  "delimiter": ",",
}
```

**转换规则**：

| AMIS 属性            | Flux 属性                 | 说明                                                                   |
| -------------------- | ------------------------- | ---------------------------------------------------------------------- |
| `valueField`         | `valueField`              | 直接对应（**改名**：原 Flux `valueKey` → `valueField`）                |
| `labelField`         | `labelField`              | 直接对应（**改名**：原 Flux `labelKey` → `labelField`）                |
| `labelTpl`           | `labelTpl`                | 复合模板显示已选标签                                                   |
| `pickerSchema`       | `pickerSchema`            | 直接对应（任意 BaseSchema）                                            |
| `modalMode`          | `pickerPopup.type`        | 直接对应（`dialog` / `drawer` / `popover`）                            |
| `modalSize`          | `pickerPopup.size`        | 直接对应（`xs` / `sm` / `default` / `lg` / `xl` / `full`）             |
| `modalTitle`         | `pickerPopup.title`       | 直接对应                                                               |
| `pickerDialog`       | `pickerPopup`             | 重命名（`pickerDialog` → `pickerPopup`）                               |
| `delimiter`          | `delimiter`               | 多选分隔符（默认 `,`）                                                 |
| `overflowConfig`     | `overflowConfig`          | 多选标签溢出（`maxTagCount` + `overflowTagPopover`）                   |
| `itemClearable`      | `itemClearable`           | 单标签可清除                                                           |
| `clearable`          | `clearable`               | 整体可清除                                                             |
| `onEvent.itemClick`  | `onItemClick`             | 点击已选标签动作                                                       |
| `resetValue`         | `resetValue`              | 清除重置值                                                             |
| `embed`              | `embed`                   | 内嵌模式                                                               |
| `options` / `source` | `pickerSchema` 内对应字段 | 移入 `pickerSchema`（CRUD→`loadAction`；list→`items`），不保留顶层简写 |
| `multiple`           | `multiple`                | 直接对应                                                               |
| `placeholder`        | `placeholder`             | 直接对应                                                               |

**选择提交机制（scope 发布 + builtin pick action）**：

1. **scope 发布通道**：内容控件（CRUD 等）通过**自己的** `selectionStatePath` / `dataStatePath` 配置发布到弹层固定名 `$_picker.selection` / `$_picker.rows`（转换器 `grid_crud.xpl` / `flux-control.xlib` 或作者负责指向）
2. **`pick` builtin action 通道**：内容元素以 `{ action: 'pick', args: { value, rows } }` 触发提交，adapter 经 ambient `ctx.picker` 回调到达 picker
3. picker Confirm 只读固定变量：single 即提交 / multiple 累积后 Confirm 一次性提交；值经 `valueField`/`labelField` 映射写回表单字段并关窗；空 Confirm 不清值

**已移除字段**（破坏性变更）：`valueKey` / `labelKey` / `pickerDialog` / 顶层 `options` / 顶层 `loadAction` / 顶层 `columns` / 顶层 `searchable` / 顶层 `source`。调用方需迁移至 v3 schema。

### Select

| AMIS 属性     | Flux 属性     | 说明                                                                                        |
| ------------- | ------------- | ------------------------------------------------------------------------------------------- |
| `options`     | `options`     | 直接对应（选项需归一化为 `{label, value}`，也接受 Source）                                  |
| `valueField`  | （删除）      | Flux 选项必须已归一化为 `{label, value}`，字段改名由转换层完成                              |
| `labelField`  | （删除）      | 同上                                                                                        |
| `source`      | `dict`        | 字典名走 `env.loadDict`；远程搜索用 `searchSource`（`{action}`，作用域含 `${searchQuery}`） |
| `multiple`    | `multiple`    | 直接对应                                                                                    |
| `searchable`  | `searchable`  | 直接对应                                                                                    |
| `clearable`   | `clearable`   | 直接对应                                                                                    |
| `placeholder` | `placeholder` | 直接对应                                                                                    |

### Form Field（输入框、选择框等）

AMIS 的 `validations` 对象会被展平为 Flux 的字段级属性：

**AMIS 写法**：

```text
{
  "type": "input-text",
  "validations": {
    "isRequired": true,
    "maxLength": 10,
    "isEmail": true
  }
}
```

**Flux 写法**：

```jsonc
{
  "type": "input-text",
  "required": true,
  "maxLength": 10,
  "format": "email",
}
```

**转换规则**：

| AMIS 属性                | Flux 属性           | 说明                            |
| ------------------------ | ------------------- | ------------------------------- |
| `validations.isRequired` | `required`          | 必填                            |
| `validations.maxLength`  | `maxLength`         | 最大长度                        |
| `validations.minLength`  | `minLength`         | 最小长度                        |
| `validations.minimum`    | `min`               | 最小值（input-number）          |
| `validations.maximum`    | `max`               | 最大值（input-number）          |
| `validations.pattern`    | `pattern`           | 正则表达式                      |
| `validations.isEmail`    | `format: "email"`   | 邮箱格式                        |
| `validations.isUrl`      | `format: "url"`     | URL 格式                        |
| `validations.isInt`      | `format: "integer"` | 整数格式                        |
| `validations`（转换后）  | （删除）            | 转换后删除整个 validations 对象 |
| `validationErrors`       | （删除）            | 运行时错误，非 schema 属性      |
| `readOnly`               | `readOnly`          | 直接对应                        |
| `placeholder`            | `placeholder`       | 直接对应                        |
| `disabled`               | `disabled`          | 直接对应                        |
| `required`               | `required`          | 直接对应                        |
| `label`                  | `label`             | 直接对应                        |
| `name`                   | `name`              | 直接对应                        |
| `submitOnChange`         | （删除）            | 表单级属性，不需要在字段上      |
| `step`                   | `step`              | input-number 直接对应           |

### Form Container

| AMIS 属性          | Flux 属性          | 说明       |
| ------------------ | ------------------ | ---------- |
| `api`              | `submitAction`     | 提交 API   |
| `initApi`          | `initAction`       | 初始化 API |
| `source`           | `loadAction`       | 数据加载   |
| `submitOnChange`   | `submitOnChange`   | 直接对应   |
| `bodyClassName`    | `bodyClassName`    | 直接对应   |
| `actionsClassName` | `actionsClassName` | 直接对应   |

---

## 校验系统详解

### 字段级校验属性

Flux 支持以下字段级校验属性（直接在字段上声明）：

| Flux 属性   | 类型                               | 说明                        |
| ----------- | ---------------------------------- | --------------------------- |
| `required`  | `boolean \| string`                | 必填                        |
| `format`    | `'email' \| 'url' \| 'integer'`    | 值格式校验                  |
| `minLength` | `number`                           | 最小长度（字符串）          |
| `maxLength` | `number`                           | 最大长度（字符串）          |
| `min`       | `number`                           | 最小值（input-number）      |
| `max`       | `number`                           | 最大值（input-number）      |
| `pattern`   | `string`                           | 正则表达式                  |
| `validate`  | `{ action?, debounce?, message? }` | 异步校验（action 失焦触发） |

字段间校验（`equalsField` / `notEqualsField` / `requiredWhen` / `requiredUnless`）在 select 等字段上以同名属性声明，形态见 `06-form-validation.md`。

### 表单级校验规则

Flux 表单支持 `rules` 属性定义跨字段校验规则（`FormCrossFieldRule`：`{ rule, field, target, message? }`）：

```jsonc
{
  "type": "form",
  "body": [
    { "type": "input-password", "name": "password", "label": "密码" },
    { "type": "input-password", "name": "passwordConfirm", "label": "确认密码" },
  ],
  "rules": [
    {
      "rule": "equalsField",
      "field": "password",
      "target": "passwordConfirm",
      "message": "两次密码不一致",
    },
    {
      "rule": "notEqualsField",
      "field": "newPassword",
      "target": "oldPassword",
      "message": "新密码不能与旧密码相同",
    },
  ],
}
```

### 可用的 ValidationRule 类型

下表是内部 `ValidationRule.kind` 全集（由字段级/数组级校验声明引入）；**表单级 `rules` 仅支持 `equalsField` / `notEqualsField`** 两种（见 `06-form-validation.md`），`requiredWhen`/`uniqueBy` 等其余 kind 不经表单 `rules`：

| kind               | 说明         |
| ------------------ | ------------ |
| `required`         | 必填         |
| `requiredRange`    | 范围必填     |
| `minLength`        | 最小长度     |
| `maxLength`        | 最大长度     |
| `minItems`         | 最少项数     |
| `maxItems`         | 最多项数     |
| `atLeastOneFilled` | 至少一个有值 |
| `allOrNone`        | 全部或全空   |
| `uniqueBy`         | 唯一性校验   |
| `atLeastOneOf`     | 至少一个有值 |
| `pattern`          | 正则表达式   |
| `email`            | 邮箱格式     |
| `url`              | URL 格式     |
| `integer`          | 整数格式     |
| `format`           | 自定义格式   |
| `equalsField`      | 字段相等     |
| `notEqualsField`   | 字段不等     |
| `requiredWhen`     | 条件必填     |
| `requiredUnless`   | 反向条件必填 |
| `async`            | 异步校验     |

---

## button.variant 取值

Flux `button.variant` 的真实取值为 `'default' | 'primary' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link'`（`packages/flux-renderers-basic/src/schemas.ts`）。AMIS `level` 与 Flux `variant` 的对应关系：

| AMIS level  | Flux variant   | 说明                         |
| ----------- | -------------- | ---------------------------- |
| `primary`   | `primary`      | 直接对应                     |
| `secondary` | `secondary`    | 直接对应                     |
| `danger`    | `destructive`  | 改名                         |
| `default`   | `default`      | 直接对应                     |
| `link`      | `link`         | 直接对应                     |
| `info`      | （无直接对应） | 选近似 `primary`/`secondary` |
| `success`   | （无直接对应） | 选近似 `default`/`outline`   |
| `warning`   | （无直接对应） | 选近似 `outline`/`secondary` |
| `light`     | `ghost`        | 近似浅色/透明                |
| `dark`      | `secondary`    | 近似深色填充                 |

`dropdown-button.variant` 取值为 `'default' | 'outline' | 'secondary' | 'ghost' | 'destructive' | 'link'`（无 `primary`）。

---

## 转换层实现位置

所有转换在 `nop-frontend-support/nop-web/src/main/resources/_vfs/nop/web/xlib/flux-web.xlib` 中实现：

| 转换函数            | 职责                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| `GenFormSimpleCell` | 表单字段属性转换（level→variant, visibleOn→visible, validations→字段属性）                                    |
| `GenGridCol`        | 表格列属性转换（visibleOn→visible, disabledOn→disabled）                                                      |
| `NormalizeAction`   | 动作属性转换（actionType→action, api→ajax, dialog→openDialog 等）                                             |
| `page_picker.xpl`   | Picker 页面结构（valueField/labelField 转换）                                                                 |
| `grid_crud.xpl`     | CRUD/Picker 表格结构（picker 模式输出 pickerPopup + pickerSchema CRUD 子树，selection 发布指向 `$_picker.*`） |

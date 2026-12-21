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
| 校验     | 组件级 `validations`                                                 | 字段级属性（`required`/`minLength`/`maxLength`/`pattern`/`format`/`validate` 等）+ 表单级 `rules`                                                                                                                                                               |
| 结构节点 | 无                                                                   | fragment / loop / recurse / reaction（另有 keyboard / scope-debug / dynamic-renderer / resizable，见 `07-structural-nodes.md`）                                                                                                                                 |

---

## 属性映射总览

从 AMIS 迁移时，属性转换在外部仓库的转换层（`flux-web.xlib`，见文末「转换层实现位置」）完成。以下按组件类别列出映射；右列所有 Flux 属性/动作名均以当前源码为准。

### 全局属性（所有组件适用）

| AMIS 属性                                                    | Flux 属性   | 说明                                                                         |
| ------------------------------------------------------------ | ----------- | ---------------------------------------------------------------------------- |
| `visibleOn`                                                  | `visible`   | 条件显示表达式（Flux 中 `when`/`visible`/`hidden` 均为表达式字段，效果等价） |
| `hiddenOn`                                                   | `hidden`    | 条件隐藏表达式                                                               |
| `disabledOn`                                                 | `disabled`  | 条件禁用表达式                                                               |
| `className`                                                  | `className` | 直接对应                                                                     |
| `labelClassName` / `inputClassName` / `descriptionClassName` | 同名        | 表单字段级 className 属性（`BoundFieldSchemaBase`），非表单字段无此属性      |

### Button / DropdownButton

| AMIS 属性            | Flux 属性 | 说明                                                                     |
| -------------------- | --------- | ------------------------------------------------------------------------ |
| `level`              | `variant` | 取值映射见下文「button.variant 取值」（dropdown-button 取值略少）        |
| `icon`               | `icon`    | Flux 用 Lucide 图标名，AMIS 图标字体名需替换                             |
| `label` / `disabled` | 同名      | 直接对应                                                                 |
| `tooltip`            | `tooltip` | 直接对应；禁用态文案另支持 `disabledTip`（优先于 `tooltip`）             |
| `loadingOn`          | `loading` | Flux `loading` 接受表达式字符串，覆盖 loadingOn 语义；为 true 时强制禁用 |
| `iconOnly`           | （删除）  | 图标按钮用 `size: "icon"` 族（`icon`/`icon-xs`/`icon-sm`/`icon-lg`）     |
| `visibleOn`          | `visible` | 条件显示表达式                                                           |

### actionType → action 转换

AMIS 的 `actionType` + `api`/`dialog`/`drawer` 组合在 Flux 中被转换为具体的 action 类型：

| AMIS actionType      | Flux action                                                                 | 说明                                       |
| -------------------- | --------------------------------------------------------------------------- | ------------------------------------------ |
| `ajax`（或有 `api`） | `{action: 'ajax', args: {url, method, data, params}}`                       | API 调用（`args.url` 必填）                |
| `dialog`             | `{action: 'openDialog', args: {...}}`                                       | 打开弹窗                                   |
| `drawer`             | `{action: 'openDrawer', args: {...}}`                                       | 打开抽屉                                   |
| `reload`             | `{action: 'refreshNearest'}`                                                | 刷新最近数据源                             |
| `close` / `cancel`   | `{action: 'closeSurface'}`（弹窗/抽屉内也可 `closeDialog` / `closeDrawer`） | 关闭弹层                                   |
| `copy`               | `{action: 'copy', args: {content}}`                                         | 复制到剪贴板（需宿主提供 `env.clipboard`） |
| `toast`              | `{action: 'showToast', args: {message, level}}`                             | 显示通知                                   |
| `link` / `url`       | `{action: 'navigate', args: {url, back?, replace?}}`                        | 页面/URL 跳转                              |
| `confirm`            | `{action: 'confirm', args: {message, title}}`                               | 确认框                                     |
| `alert`              | `{action: 'alert', args: {message, title}}`                                 | 警告框                                     |
| `submit`             | `{action: 'submitForm'}`（别名 `submit`）                                   | 提交表单                                   |
| `custom`             | （保留 `onClick`）                                                          | 自定义动作                                 |

Flux 还有内置动作没有 AMIS `actionType` 对应，迁移时需自行挂到事件上：`setValue` / `setValues`（写值）、`pick`（picker 选择）、`refreshSource` / `refreshTable`（定点刷新数据源/表格）、`download` / `print`（需宿主 `env.print`）。完整词表见 `04-action-system.md`。

### AMIS action 中被删除的属性

以下 AMIS action 属性在 Flux 中不存在或换形：

| AMIS 属性           | 说明                                                        |
| ------------------- | ----------------------------------------------------------- |
| `actionType`        | 转换为 `action` 类型                                        |
| `type`              | 重复的类型标识                                              |
| `actions`           | 子动作列表（Flux 用 action 顶层 `parallel` 字段）           |
| `api`               | 转换为 `ajax` action 的 `args`（url/method/data/params）    |
| `dialog` / `drawer` | 转换为 `openDialog` / `openDrawer` action                   |
| `feedback`          | Flux 无此概念；提交后反馈用 `onSubmitSuccess` action        |
| `confirmText`       | 保留为 action 顶层字段 `confirmText`（ajax 等通用）         |
| `messages`          | 保留为 action 顶层字段 `messages`（`{success, failed}`）    |
| `onEvent`           | Flux 用 reaction 系统                                       |
| `content`           | copy 文本 → `copy` action 的 `args.content`                 |
| `link` / `url`      | 转换为 `navigate` action                                    |
| `blank`             | Flux `navigate` 无新开窗口参数（仅 `url`/`back`/`replace`） |
| `copyFormat`        | Flux `copy` action 无格式参数（另有 `successMessage`）      |
| `target`            | Flux 用 `targetId` / `componentId`                          |
| `batch`             | Flux 无此概念（批量操作用 checkbox selection）              |
| `source`            | 转换为容器/表格类的 `loadAction`                            |

### Grid Column

> 源码：`packages/flux-renderers-data/src/schemas.ts`（`TableColumnSchema`）

| AMIS 属性                                                                                                                                                    | Flux 属性       | 说明                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- | ---------------------------------------------------------------- |
| `name`                                                                                                                                                       | `name`          | 列字段名                                                         |
| `label`                                                                                                                                                      | `label`         | 列标题（支持 i18n）                                              |
| `width`                                                                                                                                                      | `width`         | 直接对应                                                         |
| `fixed`                                                                                                                                                      | `fixed`         | 直接对应（`'left' \| 'right'`）                                  |
| `toggled`                                                                                                                                                    | `toggled`       | 列是否默认显示                                                   |
| `className`                                                                                                                                                  | `className`     | 直接对应                                                         |
| `classNameExpr`                                                                                                                                              | `classNameExpr` | 单元格条件 className；Flux 为裸表达式（不包 `${}`）              |
| `editable`                                                                                                                                                   | `editable`      | 直接对应（单元格级原地编辑，优先于 quickEdit）                   |
| `sortable` / `align` / `headerAlign` / `vAlign` / `minWidth` / `maxWidth` / `resizable` / `copyable` / `searchable` / `filterable` / `quickEdit` / `popOver` | 同名            | 直接对应                                                         |
| `labelClassName`                                                                                                                                             | （无列级对应）  | Flux 表格列不声明 labelClassName                                 |
| `groupName`                                                                                                                                                  | `children`      | 列分组用 `children` 嵌套子列，分组标题写在父列 `label`           |
| `breakpoint`                                                                                                                                                 | （无列级对应）  | 表格级响应式用 `responsive`（`mode`/`breakpoint`，移动端转卡片） |
| `backgroundScale`                                                                                                                                            | （删除）        | 可用 `classNameExpr` 条件 className 近似                         |

列级显隐只有静态 `hidden`（boolean）与 `toggled`，无 `visibleOn` 式表达式；列级亦无 `disabledOn`。

### Picker

AMIS picker 弹出一个 CRUD 表格页面供用户选择。`pickerSchema` 定义了弹出页面的 CRUD schema。

> 源码：`packages/flux-renderers-form-advanced/src/picker-renderer.tsx` · `packages/flux-renderers-form-advanced/src/picker-state.ts`（`$_picker.*` 固定名）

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

| AMIS 属性                   | Flux 属性                 | 说明                                                                            |
| --------------------------- | ------------------------- | ------------------------------------------------------------------------------- |
| `valueField` / `labelField` | 同名                      | 直接对应（**改名**：原 Flux `valueKey`/`labelKey` → `valueField`/`labelField`） |
| `labelTpl`                  | `labelTpl`                | 复合模板显示已选标签                                                            |
| `pickerSchema`              | `pickerSchema`            | 直接对应（任意 BaseSchema，声明为 region）                                      |
| `modalMode`                 | `pickerPopup.type`        | 直接对应（`dialog` / `drawer` / `popover`）                                     |
| `modalSize`                 | `pickerPopup.size`        | 直接对应（`xs` / `sm` / `default` / `lg` / `xl` / `full`）                      |
| `modalTitle`                | `pickerPopup.title`       | 直接对应                                                                        |
| `pickerDialog`              | `pickerPopup`             | 重命名（`pickerDialog` → `pickerPopup`）                                        |
| `delimiter`                 | `delimiter`               | 多选分隔符（默认 `,`）                                                          |
| `overflowConfig`            | `overflowConfig`          | 多选标签溢出（`maxTagCount`，超出折叠为 +N）                                    |
| `itemClearable`             | `itemClearable`           | 单标签可清除（默认 true）                                                       |
| `clearable`                 | —（Flux 无对应）          | AMIS 属性，Flux picker 不支持（`transfer` / `input-tree` 有 `clearable`）       |
| `joinValues`                | `joinValues`              | 直接对应（true 时多选值以 `delimiter` 连接为字符串，默认 false）                |
| `extractValue`              | `extractValue`            | 直接对应（默认 true：只提交值字段；false 提交整行）                             |
| `onEvent.itemClick`         | `onItemClick`             | 点击已选标签动作                                                                |
| `resetValue`                | `resetValue`              | 清除重置值                                                                      |
| `embed`                     | `embed`                   | 内嵌模式                                                                        |
| `options` / `source`        | `pickerSchema` 内对应字段 | 移入 `pickerSchema`（CRUD→`loadAction`；list→`items`），不保留顶层简写          |
| `multiple` / `placeholder`  | 同名                      | 直接对应                                                                        |
| —                           | `onPick`                  | pick 成功后派发的动作                                                           |
| —                           | `labelResolveAction`      | 值 → 标签解析动作（回显用）                                                     |
| —                           | `autoFill`                | 选中后回填兄弟字段                                                              |

**选择提交机制（scope 发布 + builtin pick action）**：

1. **scope 发布通道**：内容控件（CRUD 等）通过**自己的** `selectionStatePath` / `dataStatePath` 配置发布到弹层固定名 `$_picker.selection` / `$_picker.rows`（转换器 `grid_crud.xpl` / `flux-control.xlib` 或作者负责指向）
2. **`pick` builtin action 通道**：内容元素以 `{ action: 'pick', args: { value, rows } }` 触发提交，adapter 经 ambient `ctx.picker` 回调到达 picker
3. picker Confirm 只读固定变量：single 即提交 / multiple 累积后 Confirm 一次性提交；值经 `valueField`/`labelField` 映射写回表单字段并关窗；空 Confirm 不清值

**已移除字段**（破坏性变更）：`valueKey` / `labelKey` / `pickerDialog` / 顶层 `options` / 顶层 `loadAction` / 顶层 `columns` / 顶层 `searchable` / 顶层 `source`。调用方需迁移至 v3 schema。

### Select

| AMIS 属性                   | Flux 属性     | 说明                                                                                        |
| --------------------------- | ------------- | ------------------------------------------------------------------------------------------- |
| `options`                   | `options`     | 直接对应（选项需归一化为 `{label, value}`，也接受 Source）                                  |
| `valueField` / `labelField` | （删除）      | Flux 选项必须已归一化为 `{label, value}`，字段改名由转换层完成                              |
| `source`                    | `dict`        | 字典名走 `env.loadDict`；远程搜索用 `searchSource`（`{action}`，作用域含 `${searchQuery}`） |
| `multiple`                  | `multiple`    | 直接对应                                                                                    |
| `searchable`                | `searchable`  | 直接对应                                                                                    |
| `clearable`                 | `clearable`   | 直接对应                                                                                    |
| `placeholder`               | `placeholder` | 直接对应                                                                                    |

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

| AMIS 属性                                                               | Flux 属性            | 说明                                                            |
| ----------------------------------------------------------------------- | -------------------- | --------------------------------------------------------------- |
| `validations.isRequired`                                                | `required`           | 必填                                                            |
| `validations.maxLength`                                                 | `maxLength`          | 最大长度                                                        |
| `validations.minLength`                                                 | `minLength`          | 最小长度                                                        |
| `validations.minimum`                                                   | `min`                | input-number 取值下界（钳制，非校验报错）                       |
| `validations.maximum`                                                   | `max`                | input-number 取值上界（钳制，非校验报错）                       |
| `validations.pattern`                                                   | `pattern`            | 正则表达式                                                      |
| `validations.isEmail`                                                   | `format: "email"`    | 邮箱格式                                                        |
| `validations.isUrl`                                                     | `format: "url"`      | URL 格式                                                        |
| `validations.isInt`                                                     | `format: "integer"`  | 整数格式                                                        |
| `validations`（转换后）                                                 | （删除）             | 转换后删除整个 validations 对象                                 |
| `validationErrors`                                                      | 各规则自带 `message` | 如 `patternMessage`、`requiredWhen.message`、`validate.message` |
| `readOnly` / `placeholder` / `disabled` / `required` / `label` / `name` | 同名                 | 直接对应                                                        |
| `submitOnChange`                                                        | （删除）             | 表单级属性，不需要在字段上                                      |
| `step`                                                                  | `step`               | input-number 直接对应                                           |

### Form Container

| AMIS 属性          | Flux 属性          | 说明                                                                         |
| ------------------ | ------------------ | ---------------------------------------------------------------------------- |
| `api`              | `submitAction`     | 提交动作                                                                     |
| `initApi`          | `loadAction`       | 挂载后拉取初始值（`autoLoad` 门控）；`initAction` 是运行时创建后的初始化动作 |
| `submitOnChange`   | `submitOnChange`   | 直接对应（默认 false；变更后 300ms 防抖自动提交）                            |
| `bodyClassName`    | `bodyClassName`    | 直接对应                                                                     |
| `actionsClassName` | `actionsClassName` | 直接对应                                                                     |

---

## 校验系统详解

### 字段级校验属性

Flux 支持以下字段级校验属性（直接在字段上声明）：

> 源码：`packages/flux-compiler/src/validation-lowering.ts`（props → rules 降级）

| Flux 属性   | 类型                               | 说明                                           |
| ----------- | ---------------------------------- | ---------------------------------------------- |
| `required`  | `boolean \| string`                | 必填                                           |
| `format`    | `'email' \| 'url' \| 'integer'`    | 值格式校验                                     |
| `minLength` | `number`                           | 最小长度（字符串）                             |
| `maxLength` | `number`                           | 最大长度（字符串）                             |
| `pattern`   | `string`                           | 正则表达式（另有 `patternMessage` 自定义文案） |
| `validate`  | `{ action?, debounce?, message? }` | 异步校验（action 失焦触发）                    |

`min`/`max`（input-number）是取值钳制（越界直接收敛到边界），不产生校验错误。

字段间校验以同名属性在表单字段上声明：`equalsField` / `notEqualsField`（string，兄弟字段名）、`requiredWhen` / `requiredUnless`（`{path, equals, message?}`）。形态见 `06-form-validation.md`。

### 表单级校验规则

Flux 表单支持 `rules` 属性定义跨字段校验规则（`FormCrossFieldRule`：`{ rule, field, target, message? }`，规则挂在 `field` 上、与 `target` 比对）：

```jsonc
{
  "type": "form",
  "body": [
    { "type": "input-password", "name": "newPassword", "label": "新密码" },
    { "type": "input-password", "name": "newPasswordConfirm", "label": "确认新密码" },
    { "type": "input-password", "name": "oldPassword", "label": "旧密码" },
  ],
  "rules": [
    {
      "rule": "equalsField",
      "field": "newPassword",
      "target": "newPasswordConfirm",
      "message": "两次输入的新密码不一致",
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

> 源码：`packages/flux-core/src/types/validation.ts`（`ValidationRule`）· `packages/flux-runtime/src/validation/validators.ts`

| kind               | 说明                                      |
| ------------------ | ----------------------------------------- |
| `required`         | 必填                                      |
| `requiredRange`    | 范围必填（区间字段部分填写即失败）        |
| `minLength`        | 最小长度                                  |
| `maxLength`        | 最大长度                                  |
| `minItems`         | 最少项数（数组）                          |
| `maxItems`         | 最多项数（数组）                          |
| `atLeastOneFilled` | 数组至少一项有值（可按 `itemPath` 判定）  |
| `allOrNone`        | 指定字段全部有值或全空                    |
| `uniqueBy`         | 数组按 `itemPath` 唯一                    |
| `atLeastOneOf`     | 指定 paths 至少一个有值                   |
| `pattern`          | 正则表达式（编译期预编译 + 回溯安全检查） |
| `email`            | 邮箱格式                                  |
| `url`              | URL 格式                                  |
| `integer`          | 整数格式                                  |
| `format`           | 自定义格式                                |
| `equalsField`      | 字段相等                                  |
| `notEqualsField`   | 字段不等                                  |
| `requiredWhen`     | 条件必填                                  |
| `requiredUnless`   | 反向条件必填                              |
| `async`            | 异步校验                                  |

---

## button.variant 取值

Flux `button.variant` 全集为 `'default' | 'primary' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link' | 'info' | 'success' | 'warning' | 'danger' | 'light' | 'dark'`（默认 `default`）。

> 源码：`packages/flux-renderers-basic/src/definitions/actions.ts`（slot union）· `packages/ui/src/components/ui/button.tsx`（`ButtonVariant` 与各 variant 皮肤）

AMIS `level` 与 Flux `variant` 的对应关系：

| AMIS level                                                                                                       | Flux variant        | 说明                                |
| ---------------------------------------------------------------------------------------------------------------- | ------------------- | ----------------------------------- |
| `default` / `primary` / `secondary` / `link` / `info` / `success` / `warning` / `danger` / `light` / `dark` 全部 | 同名                | 直接对应                            |
| （无）                                                                                                           | `destructive`       | 浅底危险色（`danger` 为实底危险色） |
| （无）                                                                                                           | `outline` / `ghost` | Flux 额外提供的弱化样式             |

`dropdown-button.variant` 取值为 `'default' | 'outline' | 'secondary' | 'ghost' | 'destructive' | 'link'`（无 `primary`，默认 `default`）。

---

## 转换层实现位置

AMIS → Flux 的 schema 转换层**不在本仓库内**，由外部仓库 nop-frontend-support（nop-entropy 后端）的 `nop-web` 模块承担，XLib/XPL 模板位于该仓库的以下路径：

```text
nop-frontend-support/nop-web/src/main/resources/_vfs/nop/web/xlib/flux-web.xlib
```

本仓库内没有对应的转换层代码。主要转换单元：

| 转换单元          | 职责                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------- |
| `flux-web.xlib`   | AMIS 风格页面定义 → Flux JSON schema 的主模板库                                                               |
| `NormalizeAction` | 动作属性转换（actionType→action, api→ajax args, dialog→openDialog 等）                                        |
| `page_picker.xpl` | Picker 页面结构（valueField/labelField 转换）                                                                 |
| `grid_crud.xpl`   | CRUD/Picker 表格结构（picker 模式输出 pickerPopup + pickerSchema CRUD 子树，selection 发布指向 `$_picker.*`） |

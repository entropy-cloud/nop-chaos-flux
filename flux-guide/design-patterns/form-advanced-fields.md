# 表单高级字段

> 常用表单高级字段：`tag-list`、`key-value`、`array-editor`、`input-tree`、`tree-select`、`condition-builder`、`icon-picker`。对象/多态/详情类复合字段见 `composite-fields.md`；可编辑集合（对象数组）见 `combo-input-table.md`；富文本/代码编辑器见 `editors.md`。
>
> 类型定义见 `flux-guide/flux-types/schema.d.ts`（树形/标签/键值/数组字段 schema 在 `packages/flux-renderers-form/src/schemas.ts`，条件/图标字段 schema 在组件实现文件内）。

通用表单项属性见 `../README.md#5-跨组件共性`；动作写法见 `../04-action-system.md`。

---

## 1. TagList：标签选择

轻量字符串标签多选：点击标签切换选中/取消，值是候选标签的子集。

> 源码：`packages/flux-renderers-form-advanced/src/tag-list.tsx`（注册契约同文件）

```jsonc
{
  "type": "tag-list",
  "name": "tags",
  "label": "标签",
  "tags": ["前端", "后端", "移动端", "DevOps", "AI"],
}
```

### Props

| 属性   | 类型       | 默认值 | 说明                           |
| ------ | ---------- | ------ | ------------------------------ |
| `tags` | `string[]` | `[]`   | 候选标签（值只能是其中的子集） |

### 进阶

- 值结构 `string[]`（选中标签按点击顺序追加）；`required: true` 时选中集为空报必填错。
- 无事件/插槽/组件方法；`readOnly`/`disabled` 下标签整体禁用。

---

## 2. KeyValue：键值对编辑

编辑 HTTP Headers、配置项等键值对列表，每行 key/value 两个输入框 + 上移/下移/删除。

> 源码：`packages/flux-renderers-form-advanced/src/key-value.tsx`（注册契约同文件）

```jsonc
{
  "type": "key-value",
  "name": "headers",
  "label": "HTTP Headers",
  "addLabel": "添加 Header",
  "uniqueKeys": true,
  "minItems": 1,
  "maxItems": 20,
}
```

### Props

| 属性         | 类型                              | 默认值  | 说明                                                          |
| ------------ | --------------------------------- | ------- | ------------------------------------------------------------- |
| `addLabel`   | `string`                          | i18n    | 「添加」按钮文字                                              |
| `uniqueKeys` | `boolean \| { message?: string }` | `false` | key 唯一性校验（`uniqueBy` 规则）；对象形式自定义错误消息     |
| `minItems`   | `number`                          | `1`     | 下限；剩余行数 ≤ 下限时移除按钮禁用；也是 `minItems` 校验规则 |
| `maxItems`   | `number`                          | -       | 上限；到达后「添加」禁用；也是校验规则                        |

### 组件方法

| `component:<id>` | 参数                           | 返回   | 说明                         |
| ---------------- | ------------------------------ | ------ | ---------------------------- |
| `addItem`        | `{ value?: unknown }`          | `void` | 追加一行（默认空 key/value） |
| `removeItem`     | `{ index: number }`            | `void` | 移除指定行                   |
| `moveItem`       | `{ from: number, to: number }` | `void` | 行移动                       |

### 进阶

- 值结构 `Array<{ id: string, key: string, value: string }>`（`id` 为行身份，缺省时由运行时补配；读取兼容无 `id` 数据）。
- 行内校验：key 与 value 各自「非整行全空即必填」——某行只填了一半会在对应输入框报必填；整行全空跳过。
- 上述专有属性均为注册表已声明 slots；`unknownPropPolicy` 未声明，slots 之外的属性 strict 模式报 warning。

---

## 3. ArrayEditor：简单数组编辑

一维字符串列表编辑器，每项一个文本输入框 + 上移/下移/删除，适合评审人、邮箱列表等。

> 源码：`packages/flux-renderers-form-advanced/src/array-editor.tsx`（注册契约同文件）

```jsonc
{
  "type": "array-editor",
  "name": "reviewers",
  "label": "评审人",
  "itemLabel": "评审人",
  "minItems": 1,
  "maxItems": 10,
}
```

### Props

| 属性        | 类型     | 默认值 | 说明                                          |
| ----------- | -------- | ------ | --------------------------------------------- |
| `itemLabel` | `string` | i18n   | 项占位/无障碍标签前缀（显示为 `itemLabel N`） |
| `minItems`  | `number` | `1`    | 下限（移除按钮禁用阈值）+ `minItems` 校验规则 |
| `maxItems`  | `number` | -      | 上限（「添加」禁用 + 校验规则）               |

### 组件方法

| `component:<id>` | 参数                           | 返回   | 说明       |
| ---------------- | ------------------------------ | ------ | ---------- |
| `addItem`        | `{ value?: unknown }`          | `void` | 追加空项   |
| `removeItem`     | `{ index: number }`            | `void` | 移除指定项 |
| `moveItem`       | `{ from: number, to: number }` | `void` | 项移动     |

### 进阶

- 值结构 `Array<{ id: string, value: string }>`（`id` 为行身份；读取兼容纯 `string[]`）。
- 项级必填：空值项在对应输入框报 required（消息含 `itemLabel N`，未配 `itemLabel` 时为 `Item N`）。
- 与 `array-field`（`itemKind: 'scalar'`，自定义项控件）的选型见文末「与其他字段的选型」。

---

## 4. InputTree：树形选择

表单内直接展开的树形选择控件（非弹层），单选（`normal`/`radio`）或多选（`checkbox`）。

> 源码：`packages/flux-renderers-form-advanced/src/tree-controls.tsx` · 数据管线：`packages/flux-renderers-form-advanced/src/tree-control-pipeline.tsx`

```jsonc
{
  "type": "input-tree",
  "name": "category",
  "label": "分类",
  "treeMode": "checkbox",
  "cascade": true,
  "searchable": true,
  "options": [
    {
      "label": "电子产品",
      "value": "electronics",
      "children": [
        { "label": "手机", "value": "phone" },
        { "label": "电脑", "value": "computer" },
      ],
    },
    {
      "label": "图书",
      "value": "books",
      "children": [{ "label": "技术", "value": "tech" }],
    },
  ],
}
```

### Props（与 TreeSelect 共有）

| 属性                 | 类型                                                                  | 默认值     | 说明                                                                                                                                                |
| -------------------- | --------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `options`            | 树形选项数组，支持 `${scopeVar}` 表达式或 `{ "type": "source" }` 绑定 | `[]`       | 节点字段：`label`/`value`/`children`（字段名可改，见下）；`deferChildren: true` 声明懒加载节点                                                      |
| `optionsSourceState` | -                                                                     | -          | `options` 走 source 加载时的瞬态通道（`loading`/`error`）：加载中禁用交互并显示 loading，错误显示在控件下方；一般无需手写                           |
| `childrenKey`        | `string`                                                              | `children` | 子节点字段名                                                                                                                                        |
| `labelField`         | `string`                                                              | `label`    | 标签字段名。**历史冻结例外**：仅 `input-tree`/`tree-select`/`picker` 等既有控件保留，新控件禁止扩散（见 `docs/references/widget-vocabulary.md` §6） |
| `valueField`         | `string`                                                              | `value`    | 值字段名。同上，历史冻结例外，不向新控件扩散                                                                                                        |
| `treeMode`           | `'normal' \| 'radio' \| 'checkbox'`                                   | `normal`   | `checkbox` 为多选（值为数组），其余单选                                                                                                             |
| `cascade`            | `boolean`                                                             | `false`    | 多选级联：勾选父节点联动子节点                                                                                                                      |
| `onlyLeaf`           | `boolean`                                                             | `false`    | 仅叶子节点可选                                                                                                                                      |
| `searchable`         | `boolean`                                                             | `false`    | 显示搜索框；声明 `searchSource` 时走远程搜索，否则本地子串过滤                                                                                      |
| `clearable`          | `boolean`                                                             | `false`    | 已选中时显示清除按钮（单选清为 `undefined`，多选清为 `[]`；`tree-select` 触发按钮清除与 `component:clear` 一致，写 `undefined`）                    |
| `showPathLabel`      | `boolean`                                                             | `false`    | 选项显示完整路径标签（`父/子`）                                                                                                                     |
| `enableNodePath`     | `boolean`                                                             | `false`    | 值写为节点路径（`父值/子值`）而非叶子值                                                                                                             |
| `pathSeparator`      | `string`                                                              | `'/'`      | 路径分隔符（配合 `showPathLabel`/`enableNodePath`）                                                                                                 |
| `virtualThreshold`   | `number`                                                              | `100`      | 展开节点数达到该值（`>=`）即切换虚拟滚动；`0` 关闭                                                                                                  |
| `placeholder`        | `string`                                                              | -          | 占位文字（仅 `tree-select`）                                                                                                                        |
| `childrenSource`     | ActionSchema                                                          | -          | 懒加载子节点动作；`args` 可引用 `${expandedNodeValue}`（展开节点 value）                                                                            |
| `searchSource`       | ActionSchema                                                          | -          | 远程搜索动作（需 `searchable: true`）；`args` 可引用 `${searchQuery}`（防抖后的关键词），结果整体替换 `options`                                     |

### 组件方法

| `component:<id>` | 参数 | 返回   | 说明                                        |
| ---------------- | ---- | ------ | ------------------------------------------- |
| `clear`          | -    | `void` | 清空选择（多选 → `[]`，单选 → `undefined`） |
| `focus`          | -    | `void` | 聚焦树控件                                  |

### 进阶

- `deferChildren: true` 且未声明 `childrenSource` 的节点告警并退化为无子节点；懒加载成功后子节点合并进父节点、标记清除。
- 多选值结构为已选 value 数组；`cascade: true` 时勾选父节点联动勾选全部子节点。

## TreeSelect：树形下拉选择

与 `input-tree` 共用同一套选项/搜索/懒加载管线（上表 Props 全部适用），区别在交互形态：触发按钮 + **popover 弹层**（移动端自动切换为底部 Sheet + 确认按钮）。

> 源码：`packages/flux-renderers-form-advanced/src/tree-controls.tsx` · 数据管线：`packages/flux-renderers-form-advanced/src/tree-control-pipeline.tsx`

```jsonc
{
  "type": "tree-select",
  "name": "org",
  "label": "组织",
  "treeMode": "radio",
  "onlyLeaf": true,
  "clearable": true,
  "placeholder": "选择部门",
  "options": "${orgTree}",
}
```

```jsonc
{
  "type": "tree-select",
  "name": "region",
  "label": "地区",
  "treeMode": "radio",
  "searchable": true,
  "searchSource": {
    "action": "ajax",
    "args": { "url": "/api/regions?q=${searchQuery}" },
  },
}
```

组件方法同 `input-tree`（`clear` / `focus`）。多选值结构 `unknown[]`（数组），单选为单个值（`enableNodePath` 时为路径字符串）。

---

## 5. ConditionBuilder：条件表达式编辑

规则表达式编辑器：条件组（AND/OR、可选 NOT/IF）嵌套条件项（字段-操作符-值三元组），值整体作为一个对象写入字段。

> 源码：`packages/flux-renderers-form-advanced/src/condition-builder/condition-builder.tsx`（注册契约同文件） · 类型：`packages/flux-renderers-form-advanced/src/condition-builder/types.ts`

```jsonc
{
  "type": "condition-builder",
  "name": "filter",
  "label": "筛选条件",
  "builderMode": "full",
  "fields": [
    { "label": "用户名", "type": "text", "name": "username" },
    { "label": "年龄", "type": "number", "name": "age" },
    {
      "label": "状态",
      "type": "select",
      "name": "status",
      "options": [
        { "label": "启用", "value": "active" },
        { "label": "禁用", "value": "inactive" },
      ],
    },
  ],
}
```

### 值结构

```jsonc
{
  "id": "root",
  "conjunction": "and", // 组级逻辑：'and' | 'or'
  "not": false, // 组级取反（showNot 开启后可编辑）
  "children": [
    {
      "id": "item1",
      "left": { "type": "field", "field": "username" },
      "op": "like",
      "right": "admin",
    },
    { "id": "item2", "left": { "type": "field", "field": "age" }, "op": "greater", "right": 18 },
  ],
}
```

读取兼容 AMIS 形态：`{ combinator, rules }` / `{ conjunction, children }` 均可，加载时归一化。

### Props

| 属性                                                                                | 类型                                              | 默认值  | 说明                                                                      |
| ----------------------------------------------------------------------------------- | ------------------------------------------------- | ------- | ------------------------------------------------------------------------- |
| `fields`                                                                            | `ConditionField[]`                                | `[]`    | 可选字段定义，见下                                                        |
| `builderMode`                                                                       | `'full' \| 'simple'`                              | `full`  | `simple` 禁止嵌套条件组                                                   |
| `embed`                                                                             | `boolean`                                         | `true`  | `false` 时渲染为触发按钮 + popover 弹层编辑（占位用 `placeholder`）       |
| `showAndOr`                                                                         | `boolean`                                         | `true`  | 显示 AND/OR 切换                                                          |
| `showNot`                                                                           | `boolean`                                         | `false` | 显示组级 NOT 开关                                                         |
| `showIf`                                                                            | `boolean`                                         | `false` | 显示组级 IF 表达式输入                                                    |
| `draggable`                                                                         | `boolean`                                         | `false` | 条件项可拖拽排序                                                          |
| `uniqueFields`                                                                      | `boolean`                                         | `false` | 限制同一字段在一组内只出现一次                                            |
| `maxDepth`                                                                          | `number`                                          | -       | 嵌套组最大深度                                                            |
| `maxItemsPerGroup`                                                                  | `number`                                          | -       | 每组条件项上限（到达后同时隐藏「加条件/加组」）                           |
| `operators`                                                                         | `{ labels?, operatorsByType?, defaultOpByType? }` | -       | 运算符覆盖：显示名、按类型的运算符白名单、按类型默认运算符                |
| `formulas`                                                                          | `{ enabled?, formula?, source? }`                 | -       | 值公式：`formula` 表达式求值作为右侧值；`source` 先取数据源再在结果上求值 |
| `formulaForIf`                                                                      | `{ enabled?, formula?, source? }`                 | -       | 同上，作用于组级 IF 值                                                    |
| `placeholder`                                                                       | `string`                                          | i18n    | popover 模式触发按钮占位文字                                              |
| `addConditionLabel` / `addGroupLabel` / `removeConditionLabel` / `removeGroupLabel` | `string`                                          | i18n    | 按钮文字自定义                                                            |

`fields` 条目（`type`: `text`/`number`/`date`/`time`/`datetime`/`select`/`boolean`/`custom`/`group`）：

| 字段                     | 说明                                                                          |
| ------------------------ | ----------------------------------------------------------------------------- |
| `name`/`label`           | 字段标识与显示名（必填）                                                      |
| `operators`              | 该字段可用运算符列表（`string` 或 `{ label, value, values? }` 自定义运算符）  |
| `defaultOp`              | 该字段默认运算符（优先级高于 `operators.defaultOpByType` 与内置默认）         |
| `placeholder`            | 该字段值编辑器的占位文字                                                      |
| `options`/`multiple`     | 仅 `select`：选项与多选                                                       |
| `trueLabel`/`falseLabel` | 仅 `boolean`                                                                  |
| `value`                  | 仅 `custom`：自定义值编辑器 schema（在投影 scope 中渲染，`value` 绑定右侧值） |
| `children`               | 仅 `group`：字段分组（下拉分组展示）                                          |

内置运算符 vocabulary：`equal`、`not_equal`、`less`、`less_or_equal`、`greater`、`greater_or_equal`、`between`、`not_between`、`is_empty`、`is_not_empty`、`like`、`not_like`、`starts_with`、`ends_with`、`select_equals`、`select_not_equals`、`select_any_in`、`select_not_any_in`。自定义运算符的 `value` 应与同一 vocabulary 风格一致（见 `docs/components/condition-builder/design.md` §4）。

### 进阶

- `disabled` / `readOnly` / 表单静态只读统一冻结全部编辑入口（单一 umbrella 开关）。
- 值作为整体对象写回字段（`validation.kind: 'field'`）；`required: true` 时值缺失报必填。
- 自定义值编辑器（`type: 'custom'`）运行在投影 scope：编辑器内裸字段名绑定到该条件项的 `right` 值。

---

## 6. IconPicker：图标选择

弹层图标选择字段：基于 Lucide 图标集（kebab-case 名），弹层内搜索过滤 + 分页加载，触发按钮显示已选图标。

> 源码：`packages/flux-renderers-form-advanced/src/icon-picker.tsx`（注册契约同文件）

```jsonc
{
  "type": "icon-picker",
  "name": "menuIcon",
  "label": "菜单图标",
  "placeholder": "选择图标",
  "searchable": true,
  "clearable": true,
  "defaultValue": "settings",
}
```

### Props

| 属性           | 类型      | 默认值        | 说明                                         |
| -------------- | --------- | ------------- | -------------------------------------------- |
| `placeholder`  | `string`  | i18n 选择图标 | 未选中时触发按钮文字                         |
| `searchable`   | `boolean` | `true`        | 弹层内显示搜索框（按图标名子串过滤）         |
| `clearable`    | `boolean` | `true`        | 已选中时显示清除按钮（写回 `undefined`）     |
| `defaultValue` | `string`  | -             | 初始值推送（`value` 属性同义，优先 `value`） |

### 进阶

- 值结构 `string`（Lucide kebab-case 名，如 `"settings"`、`"check-circle"`）。
- 值经 `normalizeIconName()` 归一：兼容 `ant-design:*` 前缀名（映射到 Lucide 等价图标），未识别名回退占位图标（不报错）。
- 弹层每批渲染 200 个图标，「加载更多」分页；键盘方向键在图标网格内移动焦点。
- `required`/`disabled`/`readOnly` 走通用表单项通道。

---

## 与其他字段的选型

| 场景                 | 推荐字段                                                        |
| -------------------- | --------------------------------------------------------------- |
| 字符串标签选择       | `tag-list`                                                      |
| 键值对配置           | `key-value`                                                     |
| 简单字符串列表       | `array-editor`                                                  |
| 对象数组子表单       | `array-field`（见 `composite-fields.md`）                       |
| 表格化对象数组       | `input-table`（见 `combo-input-table.md`）                      |
| 卡片式重复表单组     | `combo`（见 `combo-input-table.md`）                            |
| 树形层级内联选择     | `input-tree`                                                    |
| 树形层级弹层选择     | `tree-select`                                                   |
| 复杂规则表达式       | `condition-builder`                                             |
| 图标选择             | `icon-picker`                                                   |
| 结构化对象子表单     | `object-field`（见 `composite-fields.md`）                      |
| 多态值切换           | `variant-field`（见 `composite-fields.md`）                     |
| 弹窗编辑详情         | `detail-field` / `detail-view`（见 `composite-fields.md`）      |
| 富文本/Markdown/代码 | `editor` / `markdown-editor` / `code-editor`（见 `editors.md`） |

> **易混淆区分**：
>
> - `array-editor` = 编辑**标量数组**（读取兼容 `string[]`），每项一个固定文本输入框。
> - `array-field`（`itemKind: 'scalar'`）= 标量数组但项控件可自选（如数字/日期输入）；`itemKind: 'object'` = 对象数组子表单（见 `composite-fields.md`）。
> - `markdown-editor`（表单字段，`flux-renderers-form`）= 表单里编辑 markdown 源文本并写回字段值；不要与展示型 `markdown`（只读渲染，`flux-renderers-content`，见 `content-display-components.md`）或 `code-editor`（`flux-code-editor`，代码/SQL/表达式）混淆。

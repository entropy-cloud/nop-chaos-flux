# Picker 选择控件

> 本文件覆盖 `picker`（弹层选择字段）与 `transfer`（双栏穿梭字段）。picker：点开弹层（dialog/drawer/popover）渲染任意 schema 内容完成选择，适合从远程大集合中选一条或多条记录；少量固定选项用 `select`/`checkbox-group`（见 `form-basic-fields.md`）。transfer：候选集 ↔ 已选集双栏穿梭，适合候选可见全量的一次性多选。AMIS 属性映射见 `../09-amis-migration.md#picker`。

## Picker（`picker`）

> 源码：`packages/flux-renderers-form-advanced/src/picker-renderer.tsx` · 契约：`packages/flux-renderers-form-advanced/src/picker-renderer-definition.ts`

弹层选择字段：触发按钮 + 弹层（`pickerPopup`）+ 弹层内容（`pickerSchema`，任意 schema：crud/list/tree/form/自定义容器）。picker 不关心内容是什么，只通过固定 scope 变量与 builtin `pick` action 两条通用通道接收选择（见下文「选择提交机制」）。

### 最小示例

```jsonc
{
  "type": "picker",
  "name": "ownerId",
  "label": "负责人",
  "valueField": "id",
  "labelField": "userName",
  "pickerPopup": { "type": "dialog", "title": "选择负责人" },
  "pickerSchema": {
    "type": "crud",
    // CRUD loadAction 是 reaction 槽：必须带非空 dependsOn（约定根路径 __init_load__）
    "loadAction": {
      "action": "ajax",
      "dependsOn": ["__init_load__"],
      "args": {
        "url": "@query:NopAuthUser__findPage",
        "selection": "total,page,items{id,userName,displayName}",
      },
    },
    "columns": [
      { "name": "userName", "label": "用户名" },
      { "name": "displayName", "label": "显示名" },
    ],
    "selection": {
      // radio 单选；checkbox 多选（多选场景配 keepOnPageChange 跨页保留）
      "type": "radio",
      "toggleOnRowClick": true,
    },
  },
}
```

### Props

`name`/`readOnly`/`required` 等表单通用属性见 `../README.md#5-跨组件共性`；校验值类型为 array。

| 属性                 | 类型                             | 默认值                      | 说明                                                                                                                                                                                 |
| -------------------- | -------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pickerSchema`       | region（任意 BaseSchema）        | —                           | 弹层内容，唯一内容定义；弹层打开或 `embed` 时渲染。空内容且未配 `pickerPopup` 时点击触发按钮仅告警                                                                                   |
| `pickerPopup`        | `PickerPopupConfig \| boolean`   | —                           | 弹层配置；`false`/缺省视为未配置。子键见下表                                                                                                                                         |
| `valueField`         | `string`                         | `'value'`（映射回退）       | 选中行上作为字段值的字段                                                                                                                                                             |
| `labelField`         | `string`                         | —                           | 选中行上作为显示标签的字段；缺省显示值字符串（字段值为对象数组时回退取 `name` 字段）                                                                                                 |
| `multiple`           | `boolean`                        | `false`                     | 多选模式                                                                                                                                                                             |
| `labelTpl`           | `string \| object`               | —                           | 已选标签复合模板；在 `{ row }` 作用域求值，写 `${row.xxx}`                                                                                                                           |
| `joinValues`         | `boolean`                        | `false`                     | 多选值拼接为分隔符字符串                                                                                                                                                             |
| `delimiter`          | `string`                         | `','`                       | `joinValues` 分隔符                                                                                                                                                                  |
| `extractValue`       | `boolean`                        | `true`                      | `false` 时写回整行对象（单选一个对象，多选对象数组）                                                                                                                                 |
| `itemClearable`      | `boolean`                        | `true`                      | 单个已选标签可移除                                                                                                                                                                   |
| `clearable`          | `boolean`                        | —                           | 已声明；当前实现未消费（整体清除按钮恒显示，无选中时禁用）                                                                                                                           |
| `embed`              | `boolean`                        | `false`                     | 内嵌模式：`pickerSchema` 直接内联渲染，无触发按钮与弹层                                                                                                                              |
| `overflowConfig`     | `OverflowConfig`                 | —                           | 多选标签溢出。`maxTagCount`（number，≥0 生效；缺省不限制）限制可见标签数，超出显示 `+N`；`overflowTagPopover` 已声明未消费                                                           |
| `autoFill`           | `Record<string, string>`         | —                           | 选中后回填其它表单字段；在 `{ row }` 作用域求值，值写模板如 `"${row.code}"`                                                                                                          |
| `labelResolveAction` | `ActionSchema \| ActionSchema[]` | —                           | 已存值的 label 解析动作；以 `value`（多选为数组）/`values` 注入，响应行数据从 `data` / `data.items` / `data.rows` / `data.records` / `data.list` 提取，`labelField` 取标签，结果缓存 |
| `resetValue`         | unknown                          | 多选 `[]`，单选 `undefined` | 清除时写入的值                                                                                                                                                                       |

**`pickerPopup` 子键**（来源 `PickerPopupConfig`，`composite-schemas.ts`）：

| 子键                                                             | 类型                                                  | 默认值                                | 说明                                      |
| ---------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------- | ----------------------------------------- |
| `type`                                                           | `'dialog' \| 'drawer' \| 'popover'`                   | `'dialog'`                            | 弹层类型                                  |
| `title`                                                          | `string`                                              | `Select`（i18n `flux.picker.select`） | 弹层标题                                  |
| `size`                                                           | `'xs' \| 'sm' \| 'default' \| 'lg' \| 'xl' \| 'full'` | `'default'`                           | dialog 尺寸；`full` 为全屏 dialog         |
| `placement`                                                      | `'left' \| 'right' \| 'top' \| 'bottom'`              | drawer `'right'`，popover `'bottom'`  | drawer 方向 / popover 朝向                |
| `width`                                                          | `string \| number`                                    | —                                     | drawer/popover 自定义宽度（number 按 px） |
| `height`                                                         | `string \| number`                                    | —                                     | 已声明；当前弹层实现未消费                |
| `confirmText` / `cancelText`                                     | `string`                                              | `Confirm` / `Cancel`                  | 弹层底部按钮文本                          |
| `showMask` / `closeOnEsc` / `closeOnOutside` / `showCloseButton` | `boolean`                                             | —                                     | 已声明；当前弹层实现未消费                |

### 事件

| 事件          | payload | 说明                                 |
| ------------- | ------- | ------------------------------------ |
| `onPick`      | 无      | 确认提交、清除或单选 pick 提交后派发 |
| `onItemClick` | 无      | 点击已选标签后派发                   |

### 插槽

| 插槽           | 作用域参数     | 说明                                                                                                    |
| -------------- | -------------- | ------------------------------------------------------------------------------------------------------- |
| `pickerSchema` | 内容自身作用域 | 弹层内容 region；嵌套 schema 不在 picker 作用域预编译，`${item.*}` 等在内容渲染器自己的 item 作用域求值 |

### 组件方法

| `component:<id>` | 参数 | 返回   | 说明                                           |
| ---------------- | ---- | ------ | ---------------------------------------------- |
| `open`           | —    | `void` | 打开弹层                                       |
| `clear`          | —    | `void` | 清除已提交值（写 `resetValue`，派发 `onPick`） |

### 选择提交机制

picker 与弹层内容之间的绑定通道有且仅有两条，均为通用机制：零组件 id、零类型嗅探。

**通道 1：scope 发布通道**（CRUD 等自发布选择的内容）。内容控件通过**自己的**配置（CRUD 的 `selectionStatePath` / `dataStatePath`，见 `crud.md`）把选中键与行数据发布到弹层局域 scope 的固定名：

- `$_picker.selection` — 选中行键数组
- `$_picker.rows` — 行数据（数组，或 `{items}` / `{rows}` / `{records}` / `{list}` 包裹）

实例隔离由弹层局域 scope 提供，固定名不随实例变化。弹层打开时 picker 会把字段当前值种入 `$_picker.selection`，发布型内容据此初始化选中态；作者/转换器负责把内容配置指向这两个固定名。CRUD 的 `selection.type`（`'radio'`/`'checkbox'`）、`keepOnPageChange`、`toggleOnRowClick`、`selectAllMode` 等都是 CRUD 自身契约（见 `crud.md`），picker 不重复实现，仅在确认时读取固定名。

**通道 2：builtin `pick` action**（按钮驱动内容，如 list/tree/表单）。内容元素以 `{action: 'pick', args: {value, rows}}` 提交；`rows` 为选中行记录（对象或数组），供标签显示与 `extractValue: false` 写整行使用。单选即时提交；多选累积（重复 pick 同一值取消选中），点弹层「确认」一次性提交。

**确认语义**：确认时合并两条通道的值，经 `valueField`/`labelField` 映射写回表单字段并关窗。单选无选择时确认按钮禁用（即使触发也只关窗不写值，不会静默清空）；多选空确认写空（`joinValues` 时为 `''`，否则 `[]`）。`extractValue: false` 时写整行对象；`autoFill` 在提交时用第一条选中行回填；提交后派发 `onPick`。

```jsonc
// 通道 2 示例：pickerSchema = list，item 内按钮触发 pick
{
  "type": "picker",
  "name": "status",
  "label": "状态",
  "valueField": "value",
  "labelField": "label",
  "pickerPopup": { "type": "popover", "placement": "bottom" },
  "pickerSchema": {
    "type": "list",
    "items": [
      { "label": "草稿", "value": "draft" },
      { "label": "已提交", "value": "submitted" },
    ],
    "item": {
      "type": "button",
      "block": true,
      "variant": "ghost",
      "label": "${item.label}",
      "onClick": { "action": "pick", "args": { "value": "${item.value}", "rows": "${item}" } },
    },
  },
}
```

### 多选标签与多选提交

```jsonc
{
  "type": "picker",
  "name": "orderIds",
  "label": "关联订单",
  "multiple": true,
  "valueField": "id",
  "labelField": "orderNo",
  "joinValues": true,
  "delimiter": ",",
  "overflowConfig": {
    // 超过 5 个折叠，收纳位显示 +N
    "maxTagCount": 5,
  },
  "pickerPopup": { "type": "drawer", "placement": "right", "size": "lg", "title": "选择订单" },
  "pickerSchema": {
    "type": "crud",
    "loadAction": {
      "action": "ajax",
      "dependsOn": ["__init_load__"],
      "args": {
        "url": "@query:ErpSalOrder__findPage",
        "selection": "total,page,items{id,orderNo}",
      },
    },
    "columns": [{ "name": "orderNo", "label": "订单号" }],
    "selection": {
      "type": "checkbox",
      "keepOnPageChange": true,
      "toggleOnRowClick": true,
    },
  },
}
```

多选下每个已选值渲染为标签：标签点击派发 `onItemClick`，标签上的 X（`itemClearable`）从字段值中移除该值并同步 `$_picker.selection`；`joinValues: true` 时字段值为分隔符拼接字符串，移除标签后按同格式重写。

### autoFill 回填

```jsonc
{
  "type": "picker",
  "name": "customerId",
  "label": "客户",
  "valueField": "id",
  "labelField": "name",
  // 值在 { row } 作用域求值：必须是模板，写字面量会原样入库
  "autoFill": {
    "customerName": "${row.name}",
    "customerCode": "${row.code}",
  },
  "pickerPopup": { "type": "dialog", "title": "选择客户" },
  "pickerSchema": {
    "type": "crud",
    "loadAction": {
      "action": "ajax",
      "dependsOn": ["__init_load__"],
      "args": {
        "url": "@query:ErpMdPartner__findPage",
        "selection": "total,page,items{id,name,code}",
      },
    },
    "columns": [
      { "name": "code", "label": "编码" },
      { "name": "name", "label": "名称" },
    ],
    "selection": { "type": "radio", "toggleOnRowClick": true },
  },
}
```

### 已存值的 label 解析

显示优先级（源码 `picker-renderer.tsx`）：① 字段值本身是对象/对象数组时直接取 `labelField`；② `labelTpl` 求值结果；③ `labelResolveAction` 解析结果缓存；④ 原始值字符串。编辑表单回显「已存 ID 显示名称」配 `labelResolveAction`：动作收到 `value`（多选为数组）/`values`，返回行数据（数组或 `{items}` 等包裹），picker 用 `labelField` 取标签并缓存，外部 value 变化时对未缓存值增量解析。

### 内嵌模式

`embed: true` 时 `pickerSchema` 直接内联渲染（无触发按钮、无弹层、无确认按钮），内容仍走两条提交通道；适合表单内常驻的筛选式选择。`pickerPopup` 与 `embed` 二选一。

## Transfer（`transfer`）

> 源码：`packages/flux-renderers-form-advanced/src/transfer-renderer.tsx` · 契约：`packages/flux-renderers-form-advanced/src/composite-field/composite-schemas.ts`

双栏穿梭字段：左栏候选集、右栏已选集，中间穿梭按钮搬运勾选项。候选项经 `options` 提供，已选值写入表单字段。

### 最小示例

```jsonc
{
  "type": "transfer",
  "name": "members",
  "label": "项目成员",
  "valueKey": "id",
  "labelKey": "name",
  "options": [
    { "id": "u1", "name": "Alice" },
    { "id": "u2", "name": "Bob" },
  ],
}
```

### Props

`name`/`readOnly`/`required` 等表单通用属性见 `../README.md#5-跨组件共性`；校验值类型为 array。

| 属性                | 类型      | 默认值               | 说明                                                                   |
| ------------------- | --------- | -------------------- | ---------------------------------------------------------------------- |
| `options`           | 选项数组  | `[]`                 | 候选集；归一化规则见下                                                 |
| `multiple`          | `boolean` | `true`               | `false` 时单选（搬运即写单值）                                         |
| `valueKey`          | `string`  | —                    | 选项记录上作为值的字段；缺省依次回退 `value` → `id`                    |
| `labelKey`          | `string`  | —                    | 选项记录上作为标签的字段；缺省依次回退 `label` → `name` → value 字符串 |
| `searchable`        | `boolean` | `false`              | 双栏本地搜索框（按 label 子串过滤）                                    |
| `searchOnly`        | `boolean` | —                    | `true` 时无条件开启搜索（等价强制 `searchable: true`）                 |
| `searchPlaceholder` | `string`  | `Search`（i18n）     | 搜索框占位符                                                           |
| `checkAll`          | `boolean` | `true`               | 左栏标题栏全选开关                                                     |
| `checkAllLabel`     | `string`  | `Select all`（i18n） | 全选控件 aria-label                                                    |
| `clearable`         | `boolean` | `true`               | 右栏标题栏「清空已选」                                                 |
| `selectTitle`       | `string`  | `Candidates`（i18n） | 左栏标题                                                               |
| `resultTitle`       | `string`  | `Selected`（i18n）   | 右栏标题                                                               |

**options 归一化**（`option-normalize.ts`）：`valueKey`/`labelKey` 显式映射优先；已是 `{label, value}` 形状的记录直通；否则回退 `value ← value ?? id`、`label ← label ?? name ?? value`；字符串/数字/布尔原始值转为 `{label: String(v), value: v}`；记录上 `disabled: true` 的候选禁用勾选。

### 事件

| 事件          | payload | 说明                               |
| ------------- | ------- | ---------------------------------- |
| `onAdd`       | 无      | 勾选项搬入已选集后派发             |
| `onRemove`    | 无      | 勾选项移出已选集后派发             |
| `onChange`    | 无      | 字段值发生任何写入（含清空）后派发 |
| `onSelectAll` | 无      | 左栏全选后派发                     |

### 进阶

- 候选栏不显示已在已选集中的项（按 value 集合过滤）；右栏对不在候选集中的残留值直接显示值字符串。
- 值只能是 `string | number | boolean`；数组、对象等会被过滤掉。
- 每栏超过 200 条时启用虚拟滚动（内部常量 `TRANSFER_PANE_VIRTUAL_THRESHOLD`，非 schema 属性）。
- 注意与 picker 字段名不一致：transfer 用 `valueKey`/`labelKey`，picker 用 `valueField`/`labelField`。

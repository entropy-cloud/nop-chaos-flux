# Combo & InputTable 可编辑集合

> `combo`（卡片式重复表单组）与 `input-table`（表格化行编辑）编辑**对象数组**值（`Array<object>`），值归属父表单字段系统，每行在投影行 scope 内渲染。两者共享同一套行操作（增/删/排序）、`itemKey` 行身份、`removeWhen` 删除门控与 `addItem`/`removeItem`/`moveItem` 组件方法。纯展示表格用 `table.md`；标量数组用 `array-editor`（见 `form-advanced-fields.md`）。

通用属性（`name`/`label`/`readOnly`/`required`/`minItems` 校验提示等）见 `../README.md#5-跨组件共性`；动作写法见 `../04-action-system.md`。

---

## Combo 可重复表单组

> 源码：`packages/flux-renderers-form-advanced/src/combo-renderer.tsx` · 契约：`packages/flux-renderers-form-advanced/src/composite-field/composite-schemas.ts`

每行渲染为一个卡片（`items` region），行内控件用相对字段名写回行对象。

```jsonc
{
  "type": "combo",
  "name": "contacts",
  "label": "联系人",
  "minItems": 1,
  "maxItems": 10,
  "items": [
    { "type": "input-text", "name": "name", "label": "姓名", "required": true },
    { "type": "input-text", "name": "phone", "label": "电话" },
    { "type": "input-email", "name": "email", "label": "邮箱" },
  ],
  "onAdd": { "action": "showToast", "args": { "message": "已添加" } },
}
```

### Props

| 属性                               | 类型                             | 默认值 | 说明                                                                                   |
| ---------------------------------- | -------------------------------- | ------ | -------------------------------------------------------------------------------------- |
| `items`                            | `SchemaInput`                    | 必填   | 每行模板（region，参数 `index`/`value`，经 `$slot.index`/`$slot.value` 访问）          |
| `columnCount`                      | `number`                         | -      | 行内字段网格列数；>1 时卡片内改为 N 列网格布局（默认纵向堆叠）                         |
| `addable`                          | `boolean`                        | `true` | 显示「添加」按钮；到达 `maxItems` 后按钮禁用并提示                                     |
| `removable`                        | `boolean`                        | `true` | 显示行「移除」按钮；剩余行数 ≤ `minItems` 时按钮禁用                                   |
| `reorderable`                      | `boolean`                        | `true` | 显示行「上移/下移」按钮                                                                |
| `minItems` / `maxItems`            | `number`                         | `0`/-  | 数量限制；同时注册为 `minItems`/`maxItems` 校验规则                                    |
| `itemKey`                          | `string`                         | -      | 行身份字段（稳定 React key / 实例路径）；缺省用兼容索引身份，重复值告警并回退索引      |
| `removeWhen`                       | `string`                         | -      | 删除门控：声明后行**仅当表达式为真**才可移除，否则移除按钮禁用（求值错误按可移除处理） |
| `onAdd` / `onRemove` / `onReorder` | `ActionSchema \| ActionSchema[]` | -      | 添加/移除/排序后触发                                                                   |

`removeWhen` 为惰性求值属性，表达式在行 scope 求值：裸名 `value`（整行对象）、`index` 与 `$slot.record`（整行对象）均可用。

### 事件

| 事件        | payload | 说明                                                                        |
| ----------- | ------- | --------------------------------------------------------------------------- |
| `onAdd`     | -       | 追加一行；已达 `maxItems` 时静默跳过（返回 `skipped`）（新行为 `{}`）后触发 |
| `onRemove`  | -       | 移除行后触发                                                                |
| `onReorder` | -       | 上移/下移后触发                                                             |

### 插槽

| 插槽    | 作用域参数                   | 说明                                    |
| ------- | ---------------------------- | --------------------------------------- |
| `items` | `$slot.index`、`$slot.value` | 每行模板；行字段同时展开到行 scope 顶层 |

### 组件方法

| `component:<id>` | 参数                           | 返回   | 说明                                                                                          |
| ---------------- | ------------------------------ | ------ | --------------------------------------------------------------------------------------------- |
| `addItem`        | `{ value?: unknown }`          | `void` | 追加一行；已达 `maxItems` 时静默跳过（返回 `skipped`）（默认 `{}`，传入对象则浅拷贝为初始值） |
| `removeItem`     | `{ index: number }`            | `void` | 移除指定行；行数 ≤ `minItems` 时静默跳过（返回 `skipped`）                                    |
| `moveItem`       | `{ from: number, to: number }` | `void` | 行移动                                                                                        |

### 进阶

- 行内控件直接写裸字段名（`${qty}`、`${qty * price}`）：行 scope 把 `contacts.0` 的字段展开到顶层，表达式随行数据重算，无需 `record.` 前缀。
- 值为 `Array<object>`，行值写回父表单字段路径 `contacts.0.name`；行级校验在行 scope 内进行，随表单提交递归。
- `removeWhen` 表达式读行数据（裸名 `value`），为真才允许删除该行，如 `"${value.locked !== 'true'}"`（`locked` 行禁删，其余可删）。

---

## InputTable 可编辑表格

> 源码：`packages/flux-renderers-form-advanced/src/input-table-renderer.tsx` · 契约：`packages/flux-renderers-form-advanced/src/composite-field/composite-schemas.ts`

表格化行编辑：`columns` 提供表头，`item` region 提供每行单元格控件（与非 computed 列按位置一一对应）。

```jsonc
{
  "type": "input-table",
  "name": "orderLines",
  "label": "订单明细",
  "columns": [
    { "label": "产品", "width": 200 },
    { "label": "数量", "width": 100 },
    { "label": "单价", "width": 100 },
    { "label": "小计", "width": 120, "computed": "qty * price" },
    { "label": "数量合计", "aggregate": "sum", "name": "qty" },
  ],
  "item": [
    { "type": "select", "name": "product", "placeholder": "选择产品" },
    { "type": "input-number", "name": "qty", "placeholder": "数量", "min": 1 },
    { "type": "input-number", "name": "price", "placeholder": "单价" },
  ],
  "addable": true,
  "removable": true,
  "summaryBinding": { "field": "totalQty", "column": "qty", "agg": "sum" },
}
```

### Props

| 属性                                    | 类型                             | 默认值  | 说明                                                                        |
| --------------------------------------- | -------------------------------- | ------- | --------------------------------------------------------------------------- |
| `columns`                               | `InputTableColumn[]`             | `[]`    | 列定义，见下表；缺省时表头显示单列「值」                                    |
| `item`                                  | `SchemaInput`                    | 必填    | 每行模板（region，参数 `index`/`value`）；模板节点按位置填充非 computed 列  |
| `itemKey`                               | `string`                         | -       | 行身份字段，同 combo                                                        |
| `addable` / `removable` / `reorderable` | `boolean`                        | `true`  | 行操作；编辑态在表格右侧追加「行操作」列                                    |
| `minItems` / `maxItems`                 | `number`                         | `0`/-   | 数量限制；注册为校验规则                                                    |
| `removeWhen`                            | `string`                         | -       | 删除门控，同 combo（行 scope 裸名 `value`/`index`/`$slot.record`）          |
| `footer`                                | `SchemaInput \| string`          | -       | 表格底部插槽（合计行、统计说明）；内容非空才渲染                            |
| `summaryVisible`                        | `boolean`                        | `false` | 强制渲染合计行（无列声明 `aggregate` 时默认不渲染）                         |
| `summaryBinding`                        | `{ field, column, agg }`         | -       | 行变化时把列聚合值写入父表单字段 `field`；`agg` ∈ `sum`/`count`/`avg`       |
| `onAdd` / `onRemove` / `onReorder`      | `ActionSchema \| ActionSchema[]` | -       | 同 combo                                                                    |
| `onRowChange`                           | `ActionSchema \| ActionSchema[]` | -       | 行字段编辑后触发（增删/排序不触发，由 `onAdd`/`onRemove`/`onReorder` 负责） |

列定义（`InputTableColumn`）：

| 字段        | 类型                                    | 说明                                                                                                     |
| ----------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `label`     | `string`                                | 表头文字                                                                                                 |
| `width`     | `string \| number`                      | 列宽（同时作为 `width` 与 `min-width` 应用；不写时仅 `min-width: 100`）                                  |
| `name`      | `string`                                | 聚合列对应的行字段名（`aggregate` 标量聚合必需）                                                         |
| `aggregate` | `'sum' \| 'avg' \| 'count' \| { expr }` | 合计行聚合：标量聚合跳过非数值单元格（全空时单元格留空）；`{ expr }` 在 `rows` 绑定行数组的 scope 中求值 |
| `computed`  | `string`                                | 计算列：行 scope 表达式，渲染为只读单元格，**不消耗** `item` 模板节点                                    |

### 事件

| 事件                               | payload                                                          | 说明                                                                                                    |
| ---------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `onAdd` / `onRemove` / `onReorder` | -                                                                | 同 combo                                                                                                |
| `onRowChange`                      | `{ type: 'input-table:row-change', record, index, name, value }` | 首个被编辑行：行对象、行号、变更字段名与新值；payload 同时作为表达式求值绑定（args 里可直接写裸字段名） |

### 插槽

| 插槽     | 作用域参数                   | 说明                                          |
| -------- | ---------------------------- | --------------------------------------------- |
| `item`   | `$slot.index`、`$slot.value` | 每行单元格模板；行字段展开到行 scope 顶层     |
| `footer` | -                            | 表格底部内容；支持字符串简写（valueFallback） |

### 组件方法

| `component:<id>` | 参数                           | 返回   | 说明                                                       |
| ---------------- | ------------------------------ | ------ | ---------------------------------------------------------- |
| `addItem`        | `{ value?: unknown }`          | `void` | 追加一行；已达 `maxItems` 时静默跳过（返回 `skipped`）     |
| `removeItem`     | `{ index: number }`            | `void` | 移除指定行；行数 ≤ `minItems` 时静默跳过（返回 `skipped`） |
| `moveItem`       | `{ from: number, to: number }` | `void` | 行移动                                                     |

### 进阶

- **派生/只读列**有两种：`computed` 列（列级表达式，只读、随行数据重算）与行内只读控件（`item` 里放 `{ "type": "text", "text": "${qty * price}", "readOnly": true }`）；无 `name` 的展示控件不写回表单值。
- **合计行**：任一列声明 `aggregate` 即自动渲染 `<tfoot>` 合计行（首个非聚合列显示「合计」标签）；`summaryVisible: true` 可强制渲染空聚合表。`summaryBinding` 适合 ERP 主单合计联动——每次行编辑重算并 `setValue` 到父表单字段，全部行删除/清空时 `sum` 重置为 `0`、`avg` 重置为空。
- 行编辑用 `onRowChange`（payload 含变更字段名），行数变化用 `onAdd`/`onRemove`；footer 里可用表达式直接算统计，如 `"共 ${orderLines.length} 行"`。

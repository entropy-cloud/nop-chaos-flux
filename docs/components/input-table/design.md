# Input Table 组件设计

## 1. 组件定位

- `input-table` 是表格式对象数组字段 renderer。
- 它把表格展示和字段编辑结合在一起，但值 owner 仍然是表单字段体系。
- **边界裁定（W4c 收敛）**：`input-table` 是**字段编辑器**（值 owner = 表单字段体系，行列内为可编辑 field，复用 array-field staged owner + canonical composite handle）；通用 `table` 是**数据展示** renderer（数据来自 scope/data-source，非字段 owner）。input-table 复用 array-field staged owner 内核 + 列定义模型，不复制通用 table 的展示协议；与 `array-editor`（标量项编辑器）边界清晰。

## 2. 与 AMIS 或既有产品的能力对照

- 对应 AMIS `input-table`。
- Flux 应优先复用 `table` 的列/行语义和 composite-field 的值/验证语义，而不是重新做一套混合大组件协议。

## 3. Flux 中的 renderer/type 定义

- 目标 `type: 'input-table'`
- 归属 `@nop-chaos/flux-renderers-form-advanced`（roadmap 权威；本节早期写作 `flux-renderers-form` 为 drift，W4c 收敛）。随 `registerFormAdvancedRenderers` 注册。

## 4. schema 设计

- 正式字段为 `name`、`label`、`columns`、`itemKey`、`addable`、`removable`、`reorderable`、`minItems`、`maxItems`、`removeWhen`、`required`、`readOnly`、`summaryVisible`、`summaryBinding`、`onRowChange`。
- `removeWhen`（可选）：相对当前行求值的布尔表达式字符串（`${...}` 形式）。声明后，某行仅在表达式对该行求值为真时允许删除；求值为假的行删除按钮禁用。未声明时所有行在 `minItems` 地板之上均可删除。求值出错 fail-open。与 combo/array-field 的 per-row 删除门控语义一致（`docs/architecture/array-field.md` _Per-Row Delete Gating_）。
- **列级增强（plan 785）**：`InputTableColumn` 在 `label`/`width` 之外支持：
  - `name`（可选）：该列映射的行对象字段名（aggregate/summaryBinding 引用列时必填）。
  - `aggregate`（可选）：`'sum' | 'avg' | 'count' | { expr }`——在表格 tfoot 合计行（`data-slot="input-table-summary"`）输出与列对齐的聚合值。`count` 统计全部行 `items.length`（`skipped: 0`，不读取单元格）；仅 `sum`/`avg` 跳过非数值与非有限单元格并计入 `skipped`、`console.warn`，不阻塞编辑；`expr` 形式在以 `rows` 绑定行数组的子作用域求值一次。详见 §13。
  - `computed`（可选）：行作用域表达式字符串，输出只读派生单元格（`data-slot="input-table-computed-cell"`），依赖行字段变化时同 tick 重算。**优先级裁定**：computed 列不消耗 `item` region 模板节点——模板节点按位置映射到非 computed 列，因此 computed 与 region 自定义单元格不会同时占用同一列。
- `summaryVisible`（可选）：无 aggregate 列时强制渲染空合计行。
- `summaryBinding`（可选）：`{ field, column, agg: 'sum'|'count'|'avg' }`——把某列聚合值回写父表单字段（ERP 主单合计联动），行内容变化时刷新。写回口径与合计行一致：`count` 统计全部行；`sum`/`avg` 跳过非数值与非有限单元格（部分和照常写回）；零数值单元格时不是暂停写回，而是 `sum → 0`、`avg → null` 清除陈旧值（P1-MA1.4-006）。值变化写回以 `${field}:${column}:${agg}:${items.length}` 加末次值去重后调用 `parentForm.setValue`。详见 §13。
- `onRowChange`（可选）：行内任一字段编辑后派发的 schema 事件；payload `{ record, index, name, value }` 经 `evaluationBindings` 以裸名在 action args 模板中解析（Event Passthrough Contract）。行增删不派发（归 `onAdd`/`onRemove`），纯重排（行对象引用集合不变、仅顺序变化）也不派发（归 `onReorder`）。变更检测按行对象引用 diff（snapshot-replace 纪律）；单次提交多字段变更时 `name`/`value` 取第一个差异键。

## 5. 字段分类

- `label`: `value-or-region`
- `name`、`columns`、`itemKey`、`addable`、`removable`、`reorderable`、`minItems`、`maxItems`、`removeWhen`、`required`、`readOnly`、`summaryVisible`、`summaryBinding`: `value`
- `item`: `region`（regionKey `item`，参数 `index`/`value`）
- `onAdd`、`onRemove`、`onReorder`、`onRowChange`: `event`

## 6. regions 与 slot 约定

- 列内容应优先走标准列定义与受控 region key，而不是任意函数型 cell renderer。

## 7. 运行期状态归属

- 字段值与验证归 composite-field owner。
- 表格选择、展开等交互如果需要，应明确是否属于 `input-table` 自己的局部交互态。

## 8. 事件、动作与组件句柄能力

- 推荐句柄为 `component:addItem`、`component:removeItem`、`component:moveItem`（canonical composite handle，method-locked）。design 早期写作 `addRow`/`removeRow`/`moveRow` 为**概念别名**，映射到 canonical `addItem`/`removeItem`/`moveItem` 方法名；不扩展/泛化句柄工厂。
- `removeItem` 受 `minItems` field-global 地板与 per-row `removeWhen` 门控叠加约束（取并集禁用）；详见 §4 与 `docs/architecture/array-field.md` 的 _Per-Row Delete Gating_。

## 9. 数据源、表达式、导入能力接入点

- 行数据来自字段值本身，不由组件再引入第二条请求协议。

## 10. 样式与 DOM marker 约定

- 根节点输出 `nop-input-table` marker；每行输出 `data-slot="input-table-row"` + `data-row-index`（早期 BEM `nop-input-table__row` 已于 C-06 移除，稳定契约为 data-slot 标记）。
- 合计行输出 `data-slot="input-table-summary"` / `data-slot="input-table-summary-row"`，单元格 `data-slot="input-table-summary-cell"`；computed 单元格 `data-slot="input-table-computed-cell"`。
- 根节点被 FieldFrame 包裹：`data-slot="field-control"` 由 FieldFrame 输出，根节点不再重复。

## 11. 实现拆分建议

- field owner bridge、table projection、row editing bridge 分开实现。

## 12. 风险、取舍与后续阶段

- 最大风险是和通用 `table` 及 `array-editor` 两边都重复建模——已通过复用 array-field staged owner 内核 + 通用 `table` 视觉（ui Table 组件族）+ canonical composite handle 收敛，边界见 §1。列拖拽/列宽自定义/合并单元格为首版 Non-Goal。

## 13. 数值合计精度契约与已知限制

### 聚合语义（`aggregateColumn`）

- `count`：直接返回 `{ value: items.length, skipped: 0 }`，统计**全部行**（包括非数值/空单元格），不调用 `toNumericCell`。
- `sum` / `avg`：逐行读取 `column` 对应单元格，`toNumericCell` 接受有限 `number` 与非空、可解析为有限数的字符串；非数值（空、非数值字符串、对象等）与非有限数（`NaN`/`±Infinity`）跳过并计入 `skipped`。累加用原生 `sum += numeric`；`avg` 再 `sum / numericCount`。零数值单元格返回 `value: null`（不是 0）。
- 合计行：`formatAggregateValue` 对 `null` 返回空字符串 `''`，否则 `String(value)`；没有 precision/舍入参数，显示的是原生 number 的字符串化结果（如 `0.30000000000000004`）。`skipped > 0` 时仅 `console.warn`，不阻塞编辑。
- `expr` aggregate 独立求值，不走上述数值聚合。

### `summaryBinding` 写回

- 与合计行同源：用同一 `aggregateColumn(items, column, agg)` 结果写回父表单字段 `parentForm.setValue(field, nextValue)`。
- `value !== null` 写回该 raw number（不经过 `precision` 舍入）；`value === null`（零数值单元格）时 **`sum` 写 `0`、`avg` 写 `null`** 以清除陈旧合计（P1-MA1.4-006），不是跳过写回。
- 去重键为 `${field}:${column}:${agg}:${items.length}`，并与末次写入值比较；键与值都相同才跳过 `setValue`。

### 已知限制与裁定

- `sum`/`avg` 与 input-number 同源的 IEEE-754 binary64 累加误差：`0.1 + 0.2` 输出 `0.30000000000000004`；合计行与写回值都可能带该误差。
- 无 precision/舍入参数、无 Decimal/BigInt、无 range guard；超过 `Number.MAX_SAFE_INTEGER` 的整数或小数运算可能丢精度/溢出。需精确金额的宿主应用整数最小单位、服务端计算或自行在展示层舍入（写回值仍为原生 number）。
- 仓库唯一的 `Number.isSafeInteger` 安全范围守卫在 `amountInWords`（`packages/flux-core/src/utils/amount-in-words.ts:44-52`，分超过安全整数时返回 `''`）；这是局部金额大写转换保护，不是通用 Decimal/精度方案，input-table 合计没有等价守卫。
- 本 WI 不引入 Decimal，也不新增 schema 字段；未来若引入 Decimal 值类型，须先 supersede plan 509 并走人工裁定。

# Spreadsheet 电子表格

> DAT-08 · 数据 · 平台 W（M: adapted） · kind data · valueKind dataset · a11y `grid`
> 继承：BaseProps、DataProps、A11yProps

## 用途

单元格网格与公式编辑：财务模型、预算、数据清洗、批量录入、报表底稿。它不是简单表格（`Table`）或可编辑行列表（`Table.editMode`）。

## 值模型

`Cell[][]` 或 `Record<string, Cell>`：

```ts
interface Cell {
  value: string | number | Decimal | boolean | null;
  formula?: string;
  display?: string;
  error?: string;
  style?: CellStyle;
  readonly?: boolean;
}
```

## 属性

### 继承

- `DataProps`：`dataSource`、`loading`、`error`、`permissions`、`export`。

### 专有

| 属性                    | 类型                                       | 默认     | 说明             |
| ----------------------- | ------------------------------------------ | -------- | ---------------- |
| `data`                  | `Cell[][]`                                 | `*`      | 单元格数据。     |
| `rows`                  | `number`                                   | 数据决定 | 行数。           |
| `columns`               | `number \| ColumnDef[]`                    | 数据决定 | 列数/列定义。    |
| `columnWidths`          | `Record<string, number>`                   | 默认     | 列宽。           |
| `rowHeights`            | `Record<number, number>`                   | 默认     | 行高。           |
| `headerRow`             | `boolean`                                  | `true`   | 列头。           |
| `headerColumn`          | `boolean`                                  | `true`   | 行头。           |
| `frozenRows`            | `number`                                   | `0`      | 冻结行。         |
| `frozenColumns`         | `number`                                   | `0`      | 冻结列。         |
| `mergedCells`           | `{ row; col; rowSpan; colSpan }[]`         | `[]`     | 合并单元格。     |
| `editable`              | `boolean`                                  | `true`   | 可编辑。         |
| `formula`               | `boolean`                                  | `true`   | 启用公式。       |
| `onFormula`             | `(cell: string, formula: string) => Cell`  | 内建     | 自定义公式。     |
| `onCellChange`          | `(cell: CellAddress, value: Cell) => void` | —        | 单元格变化。     |
| `onRangeChange`         | `(range: CellRange) => void`               | —        | 选区变化。       |
| `activeCell`            | `CellAddress`                              | —        | 当前单元格。     |
| `selection`             | `CellRange \| CellRange[]`                 | —        | 选区。           |
| `onPaste`               | `(range, data: string[][]) => void`        | 内建     | 粘贴。           |
| `clipboard`             | `boolean`                                  | `true`   | 复制/剪切/粘贴。 |
| `undo` / `redo`         | `boolean`                                  | `true`   | 撤销/重做。      |
| `validation`            | `CellValidation[]`                         | `[]`     | 数据校验。       |
| `conditionalFormatting` | `ConditionalFormat[]`                      | `[]`     | 条件格式。       |
| `height`                | `number \| string`                         | `480`    | 高度。           |
| `readOnly`              | `boolean`                                  | `false`  | 只读。           |

## 事件

`onCellChange`、`onRangeChange`、`onActiveCellChange`、`onPaste`、`onUndo`、`onRedo`、`onImport`、`onExport`、`onFormulaError`。

## 插槽

`toolbar`、`formulaBar`、`cell`、`headerCell`、`statusBar`、`contextMenu`。

## 状态与变体

`editable`、`readonly`、`formulaEditing`、`selecting`、`pasting`、`error`、`loading`。

## 键盘与可访问性

- `grid` 语义；每个单元格有行/列索引与坐标（如 `B3`），`aria-rowindex`/`aria-colindex`。
- 方向键移动，Tab 下一格，Enter 下一行，F2/Enter 编辑，Esc 取消，Ctrl+C/V/X，Ctrl+Z/Y。
- 公式栏是可访问的输入，显示当前单元格公式。
- 读屏播报坐标、值、公式结果、错误；编辑时进入 textbox。
- 合并单元格有 `aria-rowspan`/`aria-colspan`。
- 必须提供导出为普通表格的路径。

## 平台适配

- Mobile：`adapted`。横向滚动、固定行头列头、公式栏吸顶、单元格编辑用底部输入条。
- 触控目标：单元格可小于 44，但编辑入口与工具栏必须 ≥ 44。
- 大量数据虚拟化。

## 组合与相关控件

- 普通表格 → `Table`。
- 透视 → `PivotTable`。
- 报表设计 → `ReportDesigner`。
- 导入 → `DataImportWizard`。

## 反例与边界

- 不用电子表格做长表单。
- 不在前端做最终财务计算；公式引擎与服务端必须一致。
- 不丢失粘贴的原始文本。
- 不把公式错误当空值。

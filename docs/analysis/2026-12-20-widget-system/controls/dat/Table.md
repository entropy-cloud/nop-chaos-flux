# Table 表格

> DAT-01 · 数据 · 平台 W/M · kind data · valueKind dataset · a11y `grid`
> 继承：BaseProps、DataProps、LayoutProps、PermissionProps、A11yProps

## 用途

唯一的数据网格：列表、主从表、树表、可编辑表、虚拟大表、聚合表、导出。`TreeTable` 是 `treeMode`，`EditableTable` 是 `editMode`，不是新控件。

## 值模型

- 展示：`T[]`（由 `DataSource` 提供）。
- 行选择：`selection.keys: Key[]`。
- 编辑：编辑中的行值由 `Form` 或 `editMode` 的草稿缓冲管理，提交时通过 `onSave(rows)` 上报。

## 属性

### 继承

- `DataProps`：`dataSource`、`columns`、`rowKey`、`pagination`、`selection`、`sorters`、`filters`、`virtual`、`loading`、`error`、`permissions`、`toolbar`、`title`、`footer`。
- `LayoutProps`、`PermissionProps`。

### 专有

| 属性                  | 类型                                                                                                           | 默认           | 说明                            |
| --------------------- | -------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------- |
| `treeMode`            | `false \| { childrenField?: string; defaultExpandAll?: boolean; indentSize?: number; expandIcon?: ReactNode }` | `false`        | 树形行。                        |
| `editMode`            | `false \| 'cell' \| 'row' \| 'form'`                                                                           | `false`        | 编辑模式。                      |
| `editTriggers`        | `('click' \| 'dblclick' \| 'enter')[]`                                                                         | `['dblclick']` | 进入编辑的触发。                |
| `onSave`              | `(rows: T[], changes: ChangeSet<T>) => void \| Promise<void>`                                                  | —              | 保存。                          |
| `onCancel`            | `(rows: T[]) => void`                                                                                          | —              | 取消。                          |
| `expandable`          | `false \| ExpandableConfig<T>`                                                                                 | `false`        | 展开行。                        |
| `rowGroupBy`          | `string[]`                                                                                                     | —              | 行分组。                        |
| `aggregations`        | `Record<string, Aggregation>`                                                                                  | —              | 汇总。                          |
| `summary`             | `ReactNode \| ((rows: T[]) => ReactNode)`                                                                      | —              | 页脚汇总。                      |
| `columnState`         | `ColumnState`                                                                                                  | —              | 列可见/顺序/宽度/固定。         |
| `onColumnStateChange` | `(state: ColumnState) => void`                                                                                 | —              | 列状态变化。                    |
| `columnChooser`       | `boolean`                                                                                                      | `true`         | 列设置入口。                    |
| `stickyHeader`        | `boolean`                                                                                                      | `true`         | 表头固定。                      |
| `bordered`            | `boolean`                                                                                                      | `false`        | 边框。                          |
| `striped`             | `boolean`                                                                                                      | `false`        | 斑马纹。                        |
| `density`             | `'compact' \| 'default' \| 'comfortable'`                                                                      | `'default'`    | 密度。                          |
| `rowHeight`           | `number`                                                                                                       | 密度决定       | 虚拟化行高。                    |
| `maxHeight`           | `number \| string`                                                                                             | —              | 滚动高度。                      |
| `scroll`              | `{ x?: number \| string; y?: number \| string }`                                                               | —              | 滚动区域。                      |
| `rowActions`          | `ActionConfig[] \| ((row) => ActionConfig[])`                                                                  | —              | 行操作。                        |
| `onRowClick`          | `(row, index, event) => void`                                                                                  | —              | 行点击。                        |
| `onRowDoubleClick`    | 同上                                                                                                           | —              | 行双击。                        |
| `onRowContextMenu`    | `(row, index, event) => void`                                                                                  | —              | 行右键/长按。                   |
| `highlightRow`        | `Key`                                                                                                          | —              | 高亮行。                        |
| `scrollToRow`         | `Key`                                                                                                          | —              | 滚动到行。                      |
| `emptyText`           | `ReactNode`                                                                                                    | i18n           | 空态。                          |
| `onRetry`             | `() => void`                                                                                                   | —              | 错误重试。                      |
| `cardMode`            | `boolean \| { titleField; subtitleField; fields: string[] }`                                                   | 移动端自动     | 移动端卡片化。                  |
| `export`              | `TableExportConfig`                                                                                            | —              | 导出（继承 DataProps.export）。 |

```ts
interface Column<T> {
  key: string;
  title: ReactNode;
  dataIndex?: keyof T | string;
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  fixed?: 'left' | 'right';
  align?: 'start' | 'center' | 'end';
  ellipsis?: boolean | { tooltip?: boolean };
  sortable?: boolean;
  filter?: FilterConfig;
  render?: (value, row, index) => ReactNode;
  editRender?: (value, row, index) => ReactNode;
  cellType?: 'text' | 'number' | 'date' | 'tag' | 'badge' | 'link' | 'money' | 'sensitive';
  colSpan?: number | ((row, index) => number);
  rowSpan?: number | ((row, index) => number);
  hidden?: boolean;
  permission?: PermissionDecision;
  exportable?: boolean;
  aggregate?: 'sum' | 'avg' | 'min' | 'max' | 'count';
}
```

## 事件

`onChange`（排序/筛选/分页/选择变化的统一集合）、`onRowClick`、`onRowDoubleClick`、`onRowContextMenu`、`onExpand`、`onEditStart`、`onEditChange`、`onSave`、`onCancel`、`onColumnStateChange`、`onExport`、`onRetry`。

## 插槽

`header`、`toolbar`、`body`、`footer`、`empty`、`loading`、`error`、`row`、`cell`、`expandedRow`、`summary`、`columnChooser`。

## 状态与变体

`idle`、`loading`、`error`、`empty`、`partial`（部分行失败）、`editing`、`dirty`、`saving`、`selected`、`expanded`、`grouped`、`virtual`。

## 键盘与可访问性

- `role="grid"`；行 `row`，表头 `columnheader`，单元格 `gridcell`；`aria-rowcount`/`aria-colcount`、`aria-rowindex`/`aria-colindex`、`aria-sort`、`aria-selected`、`aria-expanded`。
- 方向键在单元格间移动；Home/End 行首尾；Ctrl+Home/End 表格首尾；PageUp/PageDown 翻页；Enter 进入编辑；Esc 取消；Space 选择行。
- 编辑时 Tab 在单元格间移动并提交；错误单元格 `aria-invalid` + 错误消息。
- 列头排序按钮可聚焦，`aria-sort` 正确。
- 表格有标题（caption 或 aria-label）。
- 虚拟化时保持 DOM 可访问性索引正确。

## 平台适配

- Mobile：`adapted`。默认卡片模式（标题 + 2–3 个关键字段 + 行操作），或横向滚动 + 首列固定；列优先级由 `cardMode.fields` 决定。
- 触控目标 ≥ 44×44；行操作用滑动或常显，不依赖 hover。
- 编辑在移动端默认 `form` 模式（弹层编辑），不是单元格编辑。
- 横屏可恢复多列。
- 支持等级：`full`（桌面）、`adapted`（移动）。

## 组合与相关控件

- 可编辑表 → `EditableTable` 模式（`editMode` + `Form`）。
- 树表 → `treeMode`。
- 透视 → `PivotTable`（不同聚合引擎）。
- 卡片列表 → `List`。
- 导出 → `DataSource.export`。

## 反例与边界

- 不在 Table 外再建一套选择/虚拟化状态。
- 不把百万行放进前端内存；服务端游标 + 虚拟化。
- 不用下标作 `rowKey`。
- 不隐藏错误行；提供失败汇总与重试。
- 不在移动端强行保持 15 列。

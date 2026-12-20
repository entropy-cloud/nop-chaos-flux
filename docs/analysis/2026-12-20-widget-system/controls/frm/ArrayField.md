# ArrayField 数组字段

> FRM-04 · 表单 · 平台 W/M · kind composite · valueKind array · a11y `group + list`
> 继承：BaseProps、FieldProps、LayoutProps、A11yProps

## 用途

动态数组：联系人、订单行、附件说明、多地址、规则列表。它负责增删、排序、嵌套与逐项错误，不负责具体条目 UI。

## 值模型

`T[]`。空值 `[]`。每项必须有稳定 key（`id` 或 `key`），不按下标。

## 属性

### 继承

- `FieldProps`、`LayoutProps`。

### 专有

| 属性          | 类型                                                      | 默认             | 说明           |
| ------------- | --------------------------------------------------------- | ---------------- | -------------- |
| `name`        | `string`                                                  | `*`              | 数组路径。     |
| `items`       | `T[]`                                                     | 表单值           | 当前项。       |
| `renderItem`  | `(item, index, ctx) => ReactNode`                         | `*`              | 条目渲染。     |
| `defaultItem` | `T \| (() => T)`                                          | `{}`             | 新增项默认值。 |
| `addText`     | `ReactNode`                                               | i18n“添加”       | 新增按钮。     |
| `removeText`  | `ReactNode`                                               | i18n“删除”       | 删除按钮。     |
| `min` / `max` | `number`                                                  | `0` / `Infinity` | 条目数限制。   |
| `sortable`    | `boolean`                                                 | `false`          | 可排序。       |
| `onAdd`       | `(index: number) => void`                                 | —                | 新增。         |
| `onRemove`    | `(index: number, item: T) => boolean \| Promise<boolean>` | —                | 删除前确认。   |
| `onMove`      | `(from: number, to: number) => void`                      | —                | 移动。         |
| `itemHeader`  | `(item, index) => ReactNode`                              | `第 n 项`        | 条目标题。     |
| `collapsible` | `boolean`                                                 | `false`          | 条目可折叠。   |
| `copyable`    | `boolean`                                                 | `false`          | 可复制条目。   |
| `empty`       | `ReactNode`                                               | i18n             | 空态。         |
| `errors`      | `Record<number, FieldError[]>`                            | 表单             | 逐项错误。     |

## 事件

`onAdd`、`onRemove`、`onMove`、`onCopy`、`onItemChange(index, value, context)`。

## 插槽

`item`、`itemHeader`、`itemActions`、`add`、`empty`、`error`。

## 状态与变体

`empty`、`filled`、`sorting`、`dirty`、`error`、`disabled`、`readOnly`、`maxReached`、`minReached`。

## 键盘与可访问性

- 容器 `group` + 列表语义；每项有“第 n 项，共 m 项”的可访问名。
- 添加/删除/上移/下移按钮可聚焦；排序有键盘等价（Alt+↑↓ 或菜单）。
- 删除后焦点移到相邻项或添加按钮；新增后焦点进入新项第一个字段。
- 增删与排序用 `aria-live` 播报。
- 错误逐项显示并汇总到字段。

## 平台适配

- 移动端条目卡片化，动作放底部 sheet；拖拽长按拾起。
- 触控目标 ≥ 44×44。
- 大量条目虚拟化或分页。

## 组合与相关控件

- 表格形态 → `Table.editMode`（不是 ArrayField 重写表格）。
- 子对象 → `SubForm`。
- 键值对 → ArrayField + TextInput 对。
- 条件规则 → `ConditionBuilder`。

## 反例与边界

- 不用下标作 key。
- 不在删除时静默丢失未保存内容。
- 不在数组字段内部再建一套表单 store。
- 不把数组值序列化成字符串。

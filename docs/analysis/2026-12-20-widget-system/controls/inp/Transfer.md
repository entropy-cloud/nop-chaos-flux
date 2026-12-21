# Transfer 穿梭框

> INP-17 · 输入 · 平台 W/M · kind input · valueKind array · a11y `two listboxes + toolbar`
> 继承：BaseProps、FieldProps、OptionProps、LayoutProps、A11yProps

## 用途

在两栏集合之间迁移条目：已选/未选、授权/未授权、字段选择、收件人。它是有序集合的批量选择，不是普通多选。

## 值模型

`T[]`，表示目标栏中的条目。空值 `[]`。`normalize`：按 `keyField` 去重，保持源数据顺序或目标顺序（`orderMode`）。

## 属性

### 继承

- `FieldProps`、`OptionProps`、`LayoutProps`。

### 专有

| 属性           | 类型                              | 默认       | 说明             |
| -------------- | --------------------------------- | ---------- | ---------------- |
| `dataSource`   | `Option<T>[] \| OptionsSource<T>` | `[]`       | 全部候选。       |
| `keyField`     | `string`                          | `'value'`  | 条目标识字段。   |
| `titles`       | `[ReactNode, ReactNode]`          | i18n       | 两栏标题。       |
| `operations`   | `[ReactNode, ReactNode]`          | 箭头图标   | 迁移按钮内容。   |
| `showSearch`   | `boolean`                         | `false`    | 两栏搜索。       |
| `filterOption` | `(input, item, side) => boolean`  | 包含匹配   | 本地过滤。       |
| `oneWay`       | `boolean`                         | `false`    | 只允许从左到右。 |
| `pagination`   | `boolean \| PaginationConfig`     | `false`    | 栏内分页。       |
| `virtual`      | `boolean`                         | 大列表自动 | 虚拟滚动。       |
| `listHeight`   | `number`                          | `320`      | 栏高。           |
| `renderItem`   | `(item, side) => ReactNode`       | `label`    | 条目渲染。       |
| `renderList`   | `(items, side) => ReactNode`      | —          | 整栏渲染。       |
| `selectAll`    | `boolean`                         | `true`     | 栏内全选。       |
| `onScroll`     | `(side, event) => void`           | —          | 滚动。           |

## 事件

`onChange(targetValues: T[], context: { direction: 'left' \| 'right'; moved: T[] })`、`onSearch(side, keyword)`、`onScroll(side, event)`。

## 插槽

`leftTitle`、`rightTitle`、`operations`、`item`、`empty`、`footer`。

## 状态与变体

`idle`、`loading`、`disabled`、`readOnly`、`error`；每栏有 `selectedKeys` 与过滤态。

## 键盘与可访问性

- 两栏各是一个 `listbox`（`aria-multiselectable`），迁移按钮在中间。
- Tab 顺序：左栏 → 左栏全选 → 迁移按钮 → 右栏。
- Space 选择条目，↑↓ 移动，Ctrl+A 全选；迁移按钮有“移动 n 项”的可访问名。
- 迁移结果用 `aria-live` 播报。

## 平台适配

- 移动端上下堆叠，迁移按钮变成“加入/移除”动作；或改为全屏选择 sheet。
- 触控目标 ≥ 44×44；支持滑动批量选择（可选）。

## 组合与相关控件

- 普通多选 → `Select multiple`。
- 权限分配 → `PermissionTree` 或 `Transfer`。
- 字段选择 → `Transfer` + 拖拽排序（键盘等价）。

## 反例与边界

- 不在两栏数据量差异巨大时仍用本地全量；使用异步分页。
- 不丢失目标栏顺序；`orderMode` 明确。
- 不用 `Transfer` 做树形迁移；用 `Tree` + 操作。

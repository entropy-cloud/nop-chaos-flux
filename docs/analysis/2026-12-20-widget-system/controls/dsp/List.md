# List 列表

> DSP-15 · 展示 · 平台 W/M · kind display · valueKind dataset · a11y `list` / `listbox`
> 继承：BaseProps、CollectionProps、LayoutProps

## 用途

通用条目列表：消息、日志、文件、联系人、指标明细。它也是 `IndexList`、`ConversationList`、`NotificationCenter` 的基座。它不是表格（无列语义），也不是菜单（无命令语义）。

## 值模型

`T[]`。做选择时，选中值是 `keys: Key[]`，由 `selection` 管理；列表本身不把选中集合并入 `data`。

## 属性

### 继承

- `CollectionProps`：`items`、`getKey`、`renderItem`、`empty`、`header`、`footer`、`virtual`、`itemHeight`、`hasMore`、`onLoadMore`。
- `LayoutProps`：`gap`、`padding` 等。

### 专有

| 属性                  | 类型                                                  | 默认           | 说明         |
| --------------------- | ----------------------------------------------------- | -------------- | ------------ |
| `bordered`            | `boolean`                                             | `false`        | 外边框。     |
| `divided`             | `boolean`                                             | `false`        | 条目分隔线。 |
| `size`                | `'sm' \| 'md' \| 'lg'`                                | `'md'`         | 密度。       |
| `itemLayout`          | `'horizontal' \| 'vertical'`                          | `'horizontal'` | 条目布局。   |
| `selection`           | `false \| 'single' \| 'multiple'`                     | `false`        | 选择模式。   |
| `selectedKeys`        | `Key[]`                                               | `[]`           | 受控选中。   |
| `defaultSelectedKeys` | `Key[]`                                               | `[]`           | 非受控选中。 |
| `onSelectionChange`   | `(keys: Key[], items: T[]) => void`                   | —              | 选择变化。   |
| `grid`                | `{ columns?: number \| Responsive; gutter?: number }` | —              | 网格化列表。 |
| `loading`             | `boolean`                                             | `false`        | 加载。       |
| `pagination`          | `false \| PaginationConfig`                           | `false`        | 分页。       |
| `renderItem`          | `(item, index, state) => ReactNode`                   | 必填           | 条目渲染。   |

## 事件

`onSelectionChange`、`onItemClick`、`onItemDoubleClick`、`onLoadMore`、`onReachEnd`、`onRefresh`。

## 插槽

`header`、`footer`、`item`、`empty`、`loading`、`loadMore`。

## 状态与变体

`default`、`bordered`、`divided`、`selectable`、`grid`、`loading`、`empty`、`error`。选中状态有 `aria-selected` 与视觉双重表达。

## 键盘与可访问性

- 纯展示：`ul/li`。
- 可选择：`listbox` + `option`；↑↓ 移动，Space/Enter 选择，Ctrl+A 全选（多选），Home/End。
- 焦点管理：单选 roving tabindex；多选每项可聚焦或 roving + 选择键，文档需明确。
- 加载更多有状态播报；空态有说明。

## 平台适配

- 移动端虚拟化 + 无限滚动 + 下拉刷新；条目命中区 ≥ 44×44。
- 滑动操作交给 `SwipeCell` 包裹，不在 `List` 内私建手势。
- 分组列表可与 `Sticky` 组合。

## 组合与相关控件

- 表格 → `Table`。
- 菜单 → `Menu`。
- 移动索引 → `IndexList` 模式。
- 会话列表 → `ConversationList` 模式。

## 反例与边界

- 不用 `List` 承载多列数据。
- 不把 `selectedKeys` 塞进 `items`。
- 不在条目内嵌套另一个可聚焦的大区域。

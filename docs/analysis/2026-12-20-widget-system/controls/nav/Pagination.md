# Pagination 分页

> NAV-05 · 导航 · 平台 W/M · kind primitive · valueKind scalar · a11y `navigation`
> 继承：BaseProps、A11yProps

## 用途

在分页数据集中定位：页码、每页条数、快速跳转、总数。移动端可退化为“加载更多”。

## 值模型

`number`（当前页，从 1 开始）。每页条数是独立受控状态，通过 `onShowSizeChange` 上报。

## 属性

| 属性               | 类型                                       | 默认                | 说明                               |
| ------------------ | ------------------------------------------ | ------------------- | ---------------------------------- |
| `total`            | `number`                                   | `0`                 | 总条数。                           |
| `page`             | `number`                                   | `1`                 | 受控页码。                         |
| `defaultPage`      | `number`                                   | `1`                 | 非受控。                           |
| `pageSize`         | `number`                                   | `10`                | 每页条数。                         |
| `pageSizeOptions`  | `number[]`                                 | `[10, 20, 50, 100]` | 可选项。                           |
| `onChange`         | `(page: number, pageSize: number) => void` | —                   | 页码变化。                         |
| `onShowSizeChange` | `(page: number, pageSize: number) => void` | —                   | 每页条数变化。                     |
| `showSizeChanger`  | `boolean`                                  | `false`             | 显示每页条数。                     |
| `showQuickJumper`  | `boolean`                                  | `false`             | 快速跳转。                         |
| `showTotal`        | `boolean \| ((total, range) => ReactNode)` | `false`             | 总数展示。                         |
| `simple`           | `boolean`                                  | `false`             | 简洁模式。                         |
| `size`             | `'sm' \| 'md' \| 'lg'`                     | `'md'`              | 尺寸。                             |
| `disabled`         | `boolean`                                  | `false`             | 禁用。                             |
| `siblingCount`     | `number`                                   | `1`                 | 当前页两侧页码数。                 |
| `hideOnSinglePage` | `boolean`                                  | `false`             | 单页隐藏。                         |
| `mode`             | `'pages' \| 'loadMore' \| 'cursor'`        | `'pages'`           | 移动端/游标模式。                  |
| `hasMore`          | `boolean`                                  | `false`             | `loadMore`/`cursor` 是否还有更多。 |
| `loading`          | `boolean`                                  | `false`             | 加载更多中。                       |
| `itemRender`       | `(page, type, element) => ReactNode`       | —                   | 自定义项。                         |
| `align`            | `'start' \| 'center' \| 'end'`             | `'end'`             | 对齐。                             |

## 事件

`onChange`、`onShowSizeChange`、`onLoadMore`。

## 插槽

`prev`、`next`、`item`、`total`、`sizeChanger`、`quickJumper`、`loadMore`。

## 状态与变体

`pages`、`simple`、`loadMore`、`cursor`；`disabled`、`loading`、`singlePage`。

## 键盘与可访问性

- `nav` + `aria-label="分页"`；页码列表；当前页 `aria-current="page"`。
- 上一页/下一页按钮有可访问名；禁用时 `aria-disabled`。
- 每页条数是 `combobox` 或原生 select；快速跳转是数字输入，Enter 生效。
- 加载更多是按钮，带 `aria-busy`。

## 平台适配

- 移动端默认 `loadMore` 或简洁页码；触控目标 ≥ 44×44。
- 页码过多时省略号折叠。

## 组合与相关控件

- 表格 → `Table.pagination`。
- 无限滚动 → `InfiniteScroll`。
- 游标分页 → `DataSource.mode = server` + `cursor`。

## 反例与边界

- 不用分页组件承载非分页数据。
- 不在页码变化时丢失筛选条件。
- 不显示负数或 0 页。

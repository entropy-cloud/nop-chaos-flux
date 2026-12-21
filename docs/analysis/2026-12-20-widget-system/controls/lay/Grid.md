# Grid 网格

> LAY-04 · 布局 · 平台 W/M · kind layout · valueKind none · a11y 无（默认 `div`）
> 继承：BaseProps、LayoutProps

## 用途

二维布局：仪表盘、表单栅格、卡片墙、详情页。它负责列与跨度，不负责内容。

## 值模型

无值。

```ts
interface GridItem {
  key: string;
  span?: number | Responsive;
  offset?: number | Responsive;
  order?: number;
  content: ReactNode;
}
```

## 属性

### 继承

- `LayoutProps`。

### 专有

| 属性                   | 类型                                        | 默认        | 说明                         |
| ---------------------- | ------------------------------------------- | ----------- | ---------------------------- |
| `columns`              | `number \| Responsive`                      | `12`        | 列数。                       |
| `items`                | `GridItem[]`                                | —           | 网格项；与 children 二选一。 |
| `gap`                  | `number \| string \| [number, number]`      | `16`        | 行/列间距。                  |
| `rowGap` / `columnGap` | `number \| string`                          | —           | 单独间距。                   |
| `align`                | `'start' \| 'center' \| 'end' \| 'stretch'` | `'stretch'` | 块轴对齐。                   |
| `justify`              | `'start' \| 'center' \| 'end' \| 'between'` | `'start'`   | 行内对齐。                   |
| `autoFit`              | `boolean`                                   | `false`     | 自动填充。                   |
| `minItemWidth`         | `number \| string`                          | `240`       | `autoFit` 的最小列宽。       |
| `dense`                | `boolean`                                   | `false`     | 密集排列。                   |
| `as`                   | `ElementType`                               | `'div'`     | 语义元素。                   |

## 事件

无。

## 插槽

`default`、`item`。

## 状态与变体

固定列、响应式列、自动填充、密集。移动端默认 1–2 列。

## 键盘与可访问性

- 纯布局；DOM 顺序即阅读顺序，`order` 只用于视觉微调。
- 不要用 `Grid` 模拟表格数据（用 `Table`）。
- 卡片墙中每张卡片的标题层级连续。

## 平台适配

- 断点 `sm/md/lg/xl/2xl`；移动优先。
- 仪表盘在移动端降为 1 列，图表保持可读高度。

## 组合与相关控件

- 一维 → `Flex`。
- 表单栅格 → `Form` 内建 `Grid`。
- 仪表盘 → `Dashboard` 模式。

## 反例与边界

- 不用 `span` 制造错位而不考虑 DOM 顺序。
- 不在网格中塞入不同语义的交互区而不分组。

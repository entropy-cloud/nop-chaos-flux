# Divider 分割线

> DSP-13 · 展示 · 平台 W/M · kind display · valueKind none · a11y `separator` 或装饰
> 继承：BaseProps

## 用途

分隔内容区域：水平/垂直、带文字、带间距。它是布局辅助，不是列表项。

## 值模型

无值。

## 属性

| 属性            | 类型                           | 默认           | 说明                         |
| --------------- | ------------------------------ | -------------- | ---------------------------- |
| `orientation`   | `'horizontal' \| 'vertical'`   | `'horizontal'` | 方向。                       |
| `text`          | `ReactNode`                    | —              | 中间文字（仅水平）。         |
| `textPlacement` | `'start' \| 'center' \| 'end'` | `'center'`     | 文字位置。                   |
| `dashed`        | `boolean`                      | `false`        | 虚线。                       |
| `thickness`     | `number`                       | `1`            | 线宽。                       |
| `tone`          | `Tone`                         | `'neutral'`    | 颜色。                       |
| `inset`         | `boolean \| number`            | `false`        | 内缩。                       |
| `decorative`    | `boolean`                      | `false`        | 纯装饰（不进入可访问性树）。 |

## 事件

无。

## 插槽

`text`。

## 状态与变体

水平/垂直、实线/虚线、带文字/不带文字。

## 键盘与可访问性

- 语义分隔用 `role="separator"`（垂直时带 `aria-orientation`）。
- 纯视觉间隔设 `decorative`，避免读屏朗读无意义的分隔。

## 平台适配

- 垂直分割线需要父容器有明确高度。
- 移动端默认水平，间距由布局 token 控制。

## 组合与相关控件

- 菜单分组 → `Menu` 内建分组，不手动插线。
- 工具栏分组 → `Toolbar` 的 `divider` item。

## 反例与边界

- 不用分割线代替布局间距。
- 不在每个列表项之间都放分割线；用列表的 `divided` 属性。

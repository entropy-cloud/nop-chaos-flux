# Progress 进度

> DSP-11 · 展示 · 平台 W/M · kind display · valueKind none · a11y `progressbar`
> 继承：BaseProps

## 用途

展示确定或不确定的进度：上传、导入、任务、配额、流程完成度。它不是可拖动的滑块。

## 值模型

无表单值。`value` 是 `0–100` 的百分比（或由 `max` 归一）。

## 属性

| 属性            | 类型                                                | 默认          | 说明                  |
| --------------- | --------------------------------------------------- | ------------- | --------------------- |
| `value`         | `number`                                            | `0`           | 当前进度。            |
| `max`           | `number`                                            | `100`         | 最大值。              |
| `type`          | `'line' \| 'circle' \| 'dashboard'`                 | `'line'`      | 形态。                |
| `status`        | `'normal' \| 'success' \| 'exception' \| 'warning'` | `'normal'`    | 语义状态。            |
| `tone`          | `Tone`                                              | 状态决定      | 颜色。                |
| `size`          | `'sm' \| 'md' \| 'lg'`                              | `'md'`        | 尺寸。                |
| `strokeWidth`   | `number`                                            | 控件决定      | 线宽。                |
| `showInfo`      | `boolean`                                           | `true`        | 显示百分比/状态图标。 |
| `format`        | `(value) => ReactNode`                              | `value + '%'` | 信息格式化。          |
| `indeterminate` | `boolean`                                           | `false`       | 不确定进度。          |
| `segments`      | `{ value: number; tone: Tone; label?: string }[]`   | —             | 分段进度。            |
| `trailColor`    | `string`                                            | 主题          | 底轨颜色。            |

## 事件

无。`onComplete` 可选。

## 插槽

`info`、`label`、`description`。

## 状态与变体

`normal`、`success`、`exception`、`warning`、`indeterminate`、`segments`。状态有图标或文本，不只靠颜色。

## 键盘与可访问性

- `role="progressbar"`；`aria-valuenow`、`aria-valuemin`、`aria-valuemax`、`aria-valuetext`。
- 不确定进度不设 `aria-valuenow`，用 `aria-busy` 与可访问名。
- 频繁更新时节流播报；不要在 100% 前逐百分播报。
- 进度条不是交互元素，不可聚焦（除非有操作）。

## 平台适配

- 移动端环形进度用于配额，线形用于上传；触控不适用。
- 长任务提供取消按钮（在容器层，不在进度条内）。

## 组合与相关控件

- 上传 → `Upload` 内建进度。
- 加载占位 → `StateView`。
- 配额 → `UsageMeter` 模式。
- 滑块 → `Slider`。

## 反例与边界

- 不用 `Progress` 输入值。
- 不用假进度掩盖未知状态；用 `indeterminate`。
- 不让进度回退造成闪烁；必要时显示“处理中”。

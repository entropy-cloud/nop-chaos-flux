# StateView 状态视图

> DSP-12 · 展示 · 平台 W/M · kind display · valueKind none · a11y `status` / `alert`
> 继承：BaseProps

## 用途

统一表达空、加载、骨架、错误、离线、无权限、未找到、维护中、成功等占位状态。它替代零散的 `Empty`、`Skeleton`、`Spin`、`ErrorState`。

## 值模型

无值。`state` 决定内容。

## 属性

| 属性              | 类型                                                                                                                    | 默认          | 说明                             |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------- | -------------------------------- |
| `state`           | `'empty' \| 'loading' \| 'skeleton' \| 'error' \| 'offline' \| 'forbidden' \| 'notFound' \| 'maintenance' \| 'success'` | `'empty'`     | 状态。                           |
| `title`           | `ReactNode`                                                                                                             | i18n          | 标题。                           |
| `description`     | `ReactNode`                                                                                                             | i18n          | 说明。                           |
| `icon` / `image`  | `ReactNode`                                                                                                             | 状态图标      | 图形。                           |
| `action`          | `ActionConfig \| ReactNode`                                                                                             | —             | 主操作（重试、返回、申请权限）。 |
| `secondaryAction` | `ActionConfig \| ReactNode`                                                                                             | —             | 次操作。                         |
| `onRetry`         | `() => void`                                                                                                            | —             | 错误重试。                       |
| `skeleton`        | `{ rows?: number; avatar?: boolean; paragraph?: boolean }`                                                              | `{ rows: 3 }` | 骨架配置。                       |
| `size`            | `'sm' \| 'md' \| 'lg'`                                                                                                  | `'md'`        | 尺寸。                           |
| `inline`          | `boolean`                                                                                                               | `false`       | 行内/嵌入式。                    |
| `fullscreen`      | `boolean`                                                                                                               | `false`       | 全页状态。                       |

## 事件

`onRetry`、`onAction`。

## 插槽

`icon`、`title`、`description`、`actions`、`skeleton`。

## 状态与变体

`inline`（表格内）、`block`（卡片内）、`fullscreen`（页面级）。错误与无权限必须提供下一步动作。

## 键盘与可访问性

- `loading`：`role="status"` + `aria-busy`；`skeleton` 对读屏隐藏，用“正在加载”文本。
- `error`：`role="alert"`；错误信息与重试按钮可聚焦。
- `empty`/`forbidden`/`notFound`：普通内容，标题层级正确。
- 不自动抢焦点，除非整页状态且没有其他内容。

## 平台适配

- 移动端全页状态垂直居中，动作按钮全宽或大命中区。
- 骨架屏尊重 `reduceMotion`。

## 组合与相关控件

- 页面终态 → `Result`。
- 表格空态 → `StateView.inline`。
- 加载浮层 → `Overlay` + `StateView`。

## 反例与边界

- 不用错误状态吞掉原错误信息。
- 不在有旧数据时整块替换为 loading；用覆盖层或局部状态。
- 不把无权限伪装成空数据。

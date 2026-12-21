# Badge 徽标

> DSP-02 · 展示 · 平台 W/M · kind display · valueKind none · a11y `status`
> 继承：BaseProps

## 用途

短状态、计数、状态点：未读数、在线状态、告警级别、流程状态。它是“状态标记”，不是可关闭的分类标签（用 `Tag`）。

## 值模型

无值。`count` 或 `content` 是展示数据。

## 属性

| 属性        | 类型                                                             | 默认           | 说明                                     |
| ----------- | ---------------------------------------------------------------- | -------------- | ---------------------------------------- |
| `content`   | `ReactNode`                                                      | —              | 徽标内容；与 `count` 二选一。            |
| `count`     | `number`                                                         | —              | 计数；超过 `maxCount` 显示 `maxCount+`。 |
| `maxCount`  | `number`                                                         | `99`           | 计数上限。                               |
| `showZero`  | `boolean`                                                        | `false`        | 计数为 0 是否显示。                      |
| `dot`       | `boolean`                                                        | `false`        | 小圆点；必须提供可访问名。               |
| `status`    | `'default' \| 'processing' \| 'success' \| 'warning' \| 'error'` | `'default'`    | 状态语义。                               |
| `tone`      | `Tone`                                                           | 状态决定       | 语义色。                                 |
| `placement` | `'standalone' \| 'overlay'`                                      | `'standalone'` | 独立或叠加在子元素角上。                 |
| `offset`    | `[number, number]`                                               | `[0, 0]`       | 叠加偏移。                               |
| `size`      | `'sm' \| 'md' \| 'lg'`                                           | `'md'`         | 尺寸。                                   |

## 事件

无。叠加徽标不拦截子元素交互。

## 插槽

`default`（被叠加内容）、`content`。

## 状态与变体

`dot`、`count`、`status`、`overlay` 可组合；颜色不是唯一编码，状态必须同时有文本或可访问名。

## 键盘与可访问性

- 独立徽标：状态文本进入可访问名（“3 条未读”）。
- 叠加徽标：`aria-describedby` 关联到子元素，不单独成为焦点。
- `dot` 必须有 `ariaLabel`；纯装饰时 `aria-hidden`。

## 平台适配

- 叠加徽标在触控目标上不扩大命中区。
- 移动端计数最多两位，超出用 `99+`。

## 组合与相关控件

- 分类标签 → `Tag`。
- 状态页 → `StateView` / `Result`。
- 通知 → `NotificationCenter` 模式。

## 反例与边界

- 不用颜色点表示唯一状态。
- 不把徽标当按钮；需要点击时外面包 `Button`。

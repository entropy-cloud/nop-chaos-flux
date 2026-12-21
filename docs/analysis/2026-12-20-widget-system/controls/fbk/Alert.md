# Alert 提示条

> FBK-01 · 反馈 · 平台 W/M · kind feedback · valueKind none · a11y `alert` / `status`
> 继承：BaseProps、A11yProps

## 用途

内联、持久的系统提示：错误摘要、警告、成功说明、维护通知。它不是短暂提示（`Toast`），也不是阻塞确认（`Overlay`）。

## 值模型

无值。

## 属性

| 属性          | 类型                             | 默认      | 说明                 |
| ------------- | -------------------------------- | --------- | -------------------- |
| `tone`        | `Tone`                           | `'info'`  | 语义色。             |
| `variant`     | `'soft' \| 'outline' \| 'solid'` | `'soft'`  | 外观。               |
| `title`       | `ReactNode`                      | —         | 标题。               |
| `description` | `ReactNode`                      | —         | 说明。               |
| `icon`        | `ReactNode \| false`             | 状态图标  | 图标；`false` 隐藏。 |
| `closable`    | `boolean`                        | `false`   | 可关闭。             |
| `onClose`     | `() => void`                     | —         | 关闭。               |
| `action`      | `ReactNode`                      | —         | 主操作。             |
| `banner`      | `boolean`                        | `false`   | 页面顶部通栏。       |
| `role`        | `'alert' \| 'status' \| 'none'`  | tone 决定 | 读屏角色。           |

## 事件

`onClose`、`onAction`。

## 插槽

`icon`、`title`、`description`、`action`、`close`。

## 状态与变体

`info`、`success`、`warning`、`danger`、`critical`；`soft`、`outline`、`solid`；`banner`、`closable`、`withAction`。

## 键盘与可访问性

- 错误/紧急：`role="alert"`；一般信息：`role="status"`。
- 关闭按钮有可访问名；关闭后不丢失错误信息（可保留摘要）。
- 图标是装饰时 `aria-hidden`；语义由文本表达。
- 不自动消失；需要短暂提示时用 `Toast`。

## 平台适配

- 移动端通栏贴边，消费安全区；长文本可展开。
- 触控目标：关闭/操作按钮 ≥ 44×44。

## 组合与相关控件

- 表单错误摘要 → `Alert` + `ErrorSummary`。
- 短暂反馈 → `Toast`。
- 阻塞确认 → `Overlay` / `Popconfirm`。
- 页面终态 → `Result`。

## 反例与边界

- 不用 `Alert` 做需要用户确认的危险操作。
- 不用颜色作为唯一语义。
- 不把关键错误只放在可关闭的提示里。

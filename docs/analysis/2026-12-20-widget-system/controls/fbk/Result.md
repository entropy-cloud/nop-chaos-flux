# Result 结果页

> FBK-07 · 反馈 · 平台 W/M · kind feedback · valueKind none · a11y `status` / `alert`
> 继承：BaseProps、A11yProps

## 用途

流程终态或页面级状态：支付成功、提交失败、无权限、404、500、维护中。它比 `StateView` 更“终局”，通常带后续动作。

## 值模型

无值。

## 属性

| 属性         | 类型                                                                                      | 默认     | 说明                             |
| ------------ | ----------------------------------------------------------------------------------------- | -------- | -------------------------------- |
| `status`     | `'success' \| 'error' \| 'warning' \| 'info' \| '404' \| '403' \| '500' \| 'maintenance'` | `'info'` | 状态预设。                       |
| `title`      | `ReactNode`                                                                               | 状态文案 | 标题。                           |
| `subtitle`   | `ReactNode`                                                                               | —        | 说明。                           |
| `icon`       | `ReactNode`                                                                               | 状态图标 | 自定义图标。                     |
| `extra`      | `ReactNode`                                                                               | —        | 操作区。                         |
| `children`   | `ReactNode`                                                                               | —        | 附加内容（错误详情、订单信息）。 |
| `size`       | `'sm' \| 'md' \| 'lg'`                                                                    | `'md'`   | 尺寸。                           |
| `fullscreen` | `boolean`                                                                                 | `false`  | 全页。                           |

## 事件

`onAction(action)`（`extra` 中的动作）。

## 插槽

`icon`、`title`、`subtitle`、`extra`、`default`。

## 状态与变体

`success`、`error`、`warning`、`info`、`404`、`403`、`500`、`maintenance`；`inline`、`fullscreen`。

## 键盘与可访问性

- 成功/信息：`role="status"`；错误：`role="alert"`。
- 标题为 heading；主操作可聚焦且在 DOM 中紧随说明。
- 图标装饰性隐藏；状态由文本表达。
- 不自动抢焦点，除非整页且无其他内容。

## 平台适配

- 移动端全页居中，按钮全宽；消费安全区。
- 错误详情可折叠，避免吓人的堆栈直面用户。

## 组合与相关控件

- 行内占位 → `StateView`。
- 操作结果 → `Toast`。
- 错误详情 → `Alert` + `Collapsible`。
- 支付结果 → `Result` + `Descriptions`。

## 反例与边界

- 不用 `Result` 替代表单错误。
- 不在成功页放危险操作。
- 不隐藏“返回/重试”等出口。

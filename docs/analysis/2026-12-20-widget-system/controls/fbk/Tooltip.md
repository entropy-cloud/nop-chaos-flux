# Tooltip 文字提示

> FBK-06 · 反馈 · 平台 W/M · kind feedback · valueKind none · a11y `tooltip`
> 继承：BaseProps、PopupProps、A11yProps

## 用途

为图标、截断文本、陌生术语提供简短说明。它是不可交互的补充信息，不是错误提示，也不是帮助面板。

## 值模型

无值。

## 属性

### 继承

- `PopupProps`：`open`、`defaultOpen`、`onOpenChange`、`placement`、`offset`、`dismissOnEsc`。

### 专有

| 属性            | 类型                             | 默认          | 说明                 |
| --------------- | -------------------------------- | ------------- | -------------------- |
| `content`       | `ReactNode`                      | `*`           | 提示内容；保持简短。 |
| `trigger`       | `'hover' \| 'focus' \| 'manual'` | `'hover'`     | 触发；聚焦始终生效。 |
| `delay`         | `number`                         | `300`         | 显示延迟。           |
| `hideDelay`     | `number`                         | `100`         | 隐藏延迟。           |
| `arrow`         | `boolean`                        | `true`        | 箭头。               |
| `maxWidth`      | `number \| string`               | `240`         | 最大宽度。           |
| `disabled`      | `boolean`                        | `false`       | 禁用。               |
| `touchFallback` | `'tap' \| 'longPress' \| 'none'` | `'longPress'` | 触屏等价方式。       |
| `tone`          | `'default' \| 'inverse'`         | `'inverse'`   | 外观。               |

## 事件

`onOpenChange`。

## 插槽

`content`、`trigger`、`arrow`。

## 状态与变体

`closed`、`open`、`disabled`；触屏 `tap`/`longPress`。

## 键盘与可访问性

- `role="tooltip"`；触发器用 `aria-describedby` 指向提示。
- 聚焦触发器时显示（不能只 hover）；Esc 关闭。
- 提示不可聚焦、不可交互、不可包含链接或按钮。
- 不要用它承载必填错误或唯一说明；错误用字段错误，说明用 `description`。
- 触屏点击或长按；若内容较多，改用 `Popover`。

## 平台适配

- 移动端长按显示，tap 触发元素执行原动作；不能吞掉原动作。
- 触控提示避免遮挡目标；自动翻转。

## 组合与相关控件

- 可交互内容 → `Popover`。
- 确认 → `Popconfirm`。
- 表单错误 → `Field.error`。
- 帮助长文 → `Popover` / `Overlay`。

## 反例与边界

- 不在 tooltip 放表单、按钮、链接。
- 不用 tooltip 作为可访问名的唯一来源。
- 不在移动端只依赖 hover。

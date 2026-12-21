# Popover 气泡卡片

> FBK-04 · 反馈 · 平台 W/M · kind feedback · valueKind none · a11y `dialog`（可交互时）
> 继承：BaseProps、PopupProps、A11yProps

## 用途

锚定在触发元素旁的非模态浮层，承载可交互内容：筛选项、快速表单、详情卡、颜色面板。它与 `Tooltip` 的区别是可交互、可持久；与 `Overlay` 的区别是不阻塞页面。

## 值模型

无表单值。`open` 是浮层状态。

## 属性

### 继承

- `PopupProps`。

### 专有

| 属性                       | 类型                                        | 默认          | 说明         |
| -------------------------- | ------------------------------------------- | ------------- | ------------ |
| `title`                    | `ReactNode`                                 | —             | 标题。       |
| `content`                  | `ReactNode`                                 | —             | 内容。       |
| `trigger`                  | `'click' \| 'hover' \| 'focus' \| 'manual'` | `'click'`     | 触发。       |
| `placement`                | `Placement`                                 | `'bottom'`    | 位置。       |
| `offset`                   | `number`                                    | `8`           | 距离。       |
| `arrow`                    | `boolean`                                   | `true`        | 箭头。       |
| `interactive`              | `boolean`                                   | `true`        | 内容可交互。 |
| `matchTriggerWidth`        | `boolean`                                   | `false`       | 等宽。       |
| `maxWidth`                 | `number \| string`                          | `320`         | 最大宽度。   |
| `openDelay` / `closeDelay` | `number`                                    | `100` / `100` | 悬停延迟。   |
| `closeOnOutside`           | `boolean`                                   | `true`        | 外部关闭。   |
| `closeOnEsc`               | `boolean`                                   | `true`        | Esc 关闭。   |
| `loading`                  | `boolean`                                   | `false`       | 加载。       |

## 事件

`onOpenChange`、`onOutsideClick`、`onContentClick`。

## 插槽

`trigger`、`title`、`content`、`footer`、`arrow`。

## 状态与变体

`closed`、`open`、`hover`、`focus`、`loading`、`disabled`。

## 键盘与可访问性

- 触发器有 `aria-expanded`、`aria-controls`；可交互内容用 `dialog` 语义（非模态），有标题。
- Esc 关闭并归还焦点；Tab 可进出内容；不能形成键盘陷阱。
- 悬停触发必须有聚焦等价物；触屏用点击。
- 内容不可交互时可用 `aria-describedby`，但复杂内容仍需标题。

## 平台适配

- 窄屏且内容复杂时自动改 `sheet`。
- 触控目标 ≥ 44×44；悬停延迟在触屏不适用。

## 组合与相关控件

- 纯文字提示 → `Tooltip`。
- 确认 → `Popconfirm`。
- 模态 → `Overlay`。
- 下拉菜单 → `DropdownMenu`。

## 反例与边界

- 不在 hover popover 中放需要输入的表单。
- 不把关键错误只放在 popover 中。
- 不让 popover 溢出视口；使用碰撞检测。

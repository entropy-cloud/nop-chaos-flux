# Tag 标签

> DSP-03 · 展示 · 平台 W/M · kind display · valueKind none · a11y 视情况 `listitem` / `button`
> 继承：BaseProps

## 用途

分类、状态、可关闭标记：订单状态、客户等级、筛选条件、权限标签。它是带内容语义的标记，不是计数徽标（`Badge`）。

## 值模型

无值。`content` 是展示内容；`closable` 触发 `onClose`，不改变值。

## 属性

| 属性       | 类型                             | 默认        | 说明                                    |
| ---------- | -------------------------------- | ----------- | --------------------------------------- |
| `content`  | `ReactNode`                      | —           | 标签内容。                              |
| `tone`     | `Tone`                           | `'neutral'` | 语义色。                                |
| `variant`  | `'solid' \| 'soft' \| 'outline'` | `'soft'`    | 外观。                                  |
| `size`     | `Size`                           | `'md'`      | 尺寸。                                  |
| `icon`     | `ReactNode`                      | —           | 前置图标。                              |
| `closable` | `boolean`                        | `false`     | 显示关闭按钮。                          |
| `onClose`  | `(event) => void`                | —           | 关闭回调；需业务确认时用 `Popconfirm`。 |
| `round`    | `boolean`                        | `false`     | 圆角。                                  |
| `color`    | `string`                         | —           | 自定义颜色；需保证对比度。              |

## 事件

`onClose`、`onClick`（仅当外层提供交互时）。

## 插槽

`icon`、`default`、`close`。

## 状态与变体

`idle`、`hover`、`focus-visible`、`closable`、`disabled`。语义色 + 文本，不只靠颜色。

## 键盘与可访问性

- 纯展示：无 role 或 `listitem`（在列表中）。
- 可关闭：关闭按钮可聚焦，Enter/Space 触发，`aria-label="移除 X"`。
- 可点击：用 `Button variant="text"` 包装，而不是给 `span` 加 onClick。

## 平台适配

- 触控目标：关闭按钮 ≥ 44×44 命中区。
- 长文本截断并提供完整提示。

## 组合与相关控件

- 计数/状态点 → `Badge`。
- 可选择标签 → `CheckboxGroup.variant='chips'`。
- 可输入标签 → `TagInput`。

## 反例与边界

- 不用 `Tag` 承载可编辑值。
- 不用颜色作为唯一状态。
- 不在标签里放复杂交互。

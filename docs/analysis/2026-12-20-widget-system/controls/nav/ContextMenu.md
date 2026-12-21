# ContextMenu 上下文菜单

> NAV-03 · 导航 · 平台 W/M · kind primitive · valueKind none · a11y `menu`
> 继承：BaseProps、PopupProps、A11yProps

## 用途

在目标区域上通过右键（Web）或长按（Mobile）打开的菜单：表格行、文件、画布节点、聊天消息。它与 `DropdownMenu` 共享菜单项模型，但触发契约不同。

## 值模型

无表单值。`onAction(key, item, target)` 上报命令。

## 属性

### 继承

- `PopupProps`：`open`、`onOpenChange`、`placement`、`dismissOnEsc`、`dismissOnOutside`、`returnFocus`。

### 专有

| 属性             | 类型                                     | 默认     | 说明                             |
| ---------------- | ---------------------------------------- | -------- | -------------------------------- |
| `items`          | `MenuItem[] \| ((target) => MenuItem[])` | `*`      | 菜单项；可按目标动态生成。       |
| `target`         | `ReactNode \| Ref`                       | `*`      | 触发区域。                       |
| `onAction`       | `(key, item, target) => void`            | —        | 命令。                           |
| `trigger`        | `'contextMenu' \| 'longPress' \| 'both'` | `'both'` | 触发方式；Web 右键，移动端长按。 |
| `longPressDelay` | `number`                                 | `500`    | 长按阈值。                       |
| `selectedKeys`   | `string[]`                               | `[]`     | 可勾选项。                       |
| `checkable`      | `boolean`                                | `false`  | 可勾选。                         |
| `anchorPoint`    | `{ x: number; y: number }`               | 事件位置 | 手动锚点。                       |

## 事件

`onAction`、`onOpenChange`、`onBeforeOpen(target, event)`（可阻止）。

## 插槽

`target`、`item`、`empty`、`footer`。

## 状态与变体

`closed`、`open`、`disabled`、`dynamic`。

## 键盘与可访问性

- 键盘等价：目标聚焦时按 Shift+F10 或菜单键打开；菜单语义与键盘模型同 `DropdownMenu`。
- 菜单打开后焦点进入菜单，关闭后回到目标。
- 目标必须有可聚焦元素；纯 `div` 需 `tabindex="0"` 与可访问名。
- 长按触发要抑制后续 click，并给触觉反馈。

## 平台适配

- Web：右键；同时保留键盘入口。
- Mobile：长按；在可滑动区域避免与 `SwipeCell` 冲突（手势仲裁）。
- 触控目标 ≥ 44×44。

## 组合与相关控件

- 行操作 → `Table` + `ContextMenu`。
- 画布节点 → `FlowDesigner` + `ContextMenu`。
- 通用动作 → `DropdownMenu`。

## 反例与边界

- 不把主操作只放在右键菜单里。
- 不在无焦点的画布上用右键作为唯一入口。
- 不覆盖浏览器原生菜单而不提供等价功能。

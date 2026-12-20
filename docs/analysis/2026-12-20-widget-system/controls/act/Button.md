# Button 按钮

> ACT-01 · 操作 · 平台 W/M · kind primitive · valueKind none · a11y `button`
> 继承：BaseProps、ActionProps、A11yProps

## 用途

触发一次性动作。它是动作语义的默认载体，不是导航语义的载体（导航用 `Link`），也不是状态载体（状态用 `Switch`、`Checkbox`、`RadioGroup`）。

## 值模型

无值。点击通过 `onClick` 或 `action` 上报，不产生 `value`。

## 属性

### 继承

- `ActionProps`：`onClick`、`action`、`confirm`、`loading`、`icon`、`iconPosition`、`tooltip`、`type`。
- `BaseProps`：`id`、`disabled`、`visibleOn`、`testId`、`permission` 等。

### 专有

| 属性      | 类型                                                               | 默认        | 说明                                                                   |
| --------- | ------------------------------------------------------------------ | ----------- | ---------------------------------------------------------------------- |
| `variant` | `'default' \| 'solid' \| 'outline' \| 'ghost' \| 'text' \| 'link'` | `'default'` | 视觉变体；不改变语义。                                                 |
| `tone`    | `Tone`                                                             | `'neutral'` | 语义色；危险动作用 `danger` 或 `critical`。                            |
| `size`    | `Size`                                                             | `'md'`      | 尺寸。                                                                 |
| `shape`   | `'default' \| 'square' \| 'round' \| 'circle' \| 'icon'`           | `'default'` | `icon` 表示只有图标；此时必须有可访问名。                              |
| `block`   | `boolean`                                                          | `false`     | 撑满父容器宽度。                                                       |
| `menu`    | `MenuItem[] \| MenuConfig`                                         | —           | 附带下拉动作；展开由 `Popup` 协议管理。                                |
| `pressed` | `boolean`                                                          | —           | 仅用于切换型按钮的视觉状态；不产生值，业务应优先用 `Switch` 或选择组。 |
| `href`    | `string`                                                           | —           | 不推荐；需要导航时用 `Link`。                                          |

## 事件

| 事件           | 载荷                               | 说明                                |
| -------------- | ---------------------------------- | ----------------------------------- |
| `onClick`      | `(event)`                          | 主点击；异步处理时自动 loading。    |
| `onMenuAction` | `(action: string, item: MenuItem)` | `menu` 中的动作。                   |
| `onLongPress`  | `(event)`                          | 移动端长按；500ms，触发后抑制点击。 |

## 插槽

`icon`、`loading`、`default`（标签）、`menu`（自定义菜单内容）。

## 状态与变体

- 状态：`idle`、`hover`、`active`、`focus-visible`、`loading`、`disabled`。
- `loading` 时保留宽度、显示进度、阻止重复点击，并设置 `aria-busy`。
- `disabled` 时不可点击；需要读屏可发现时用 `focusableWhenDisabled`。
- `variant` 与 `tone` 正交；同一页面主操作不超过一个 `solid + primary`。

## 键盘与可访问性

- 原生 `button`；Enter/Space 触发。
- 图标按钮必须有 `ariaLabel` 或 `tooltip` + 可访问名；`tooltip` 不能替代可访问名。
- `menu` 存在时设置 `aria-haspopup="menu"` 与 `aria-expanded`；菜单键盘遵循 `menu` 模式。
- `confirm` 打开 `AlertDialog` 语义，焦点进入确认框，取消后回到按钮。
- 加载中保留可访问名，播报“正在处理”。

## 平台适配

- Web：支持键盘、右键、悬停。
- Mobile：最小命中区 44×44；`shape = 'icon'` 时视觉可小但命中区不可小；`menu` 在窄屏呈现为底部 `ActionSheet`。
- `fab` 形态由 `shape` + `position: fixed` 的组合表达；安全区由容器消费。

## 组合与相关控件

- 导航 → `Link`。
- 二元状态 → `Switch`、`Checkbox`。
- 多动作集合 → `Toolbar`。
- 危险确认 → `Button.confirm` 或 `Popconfirm`。
- 悬浮主操作 → `Button shape="icon"` + 布局定位。

## 反例与边界

- 不用 `Button` 包裹整页导航；不用 `Link` 触发命令。
- 不在按钮内放复杂表单或可聚焦子控件。
- 不用 `pressed` 模拟多选；用 `CheckboxGroup` 或 `RadioGroup`。
- 同一区域不堆叠多个同权重主按钮。

# DropdownMenu 下拉菜单

> NAV-02 · 导航 · 平台 W/M · kind primitive · valueKind none · a11y `menu`
> 继承：BaseProps、PopupProps、A11yProps

## 用途

临时动作或选项菜单：行操作、更多操作、排序/视图切换、用户菜单。它是命令菜单，不是页面导航（`Menu`）。

## 值模型

无表单值。`open` 是浮层状态；`onAction(key, item)` 上报命令。可勾选菜单项用 `selectedKeys` 表达，但仍通过 `onAction` 提交。

## 属性

### 继承

- `PopupProps`：`open`、`defaultOpen`、`onOpenChange`、`trigger`、`placement`、`anchor`、`dismissOnEsc`、`returnFocus` 等。

### 专有

| 属性                | 类型                                    | 默认    | 说明                    |
| ------------------- | --------------------------------------- | ------- | ----------------------- |
| `items`             | `MenuItem[]`                            | `*`     | 菜单项，结构同 `Menu`。 |
| `onAction`          | `(key: string, item: MenuItem) => void` | —       | 命令。                  |
| `selectedKeys`      | `string[]`                              | `[]`    | 可勾选项状态。          |
| `checkable`         | `boolean`                               | `false` | 菜单项可勾选。          |
| `closeOnSelect`     | `boolean`                               | `true`  | 选择后关闭。            |
| `arrow`             | `boolean`                               | `false` | 显示箭头。              |
| `offset`            | `number`                                | `4`     | 与锚点距离。            |
| `matchTriggerWidth` | `boolean`                               | `false` | 与触发器等宽。          |
| `loading`           | `boolean`                               | `false` | 加载菜单项。            |
| `emptyText`         | `ReactNode`                             | i18n    | 空菜单。                |

## 事件

`onAction`、`onOpenChange`、`onSelect`（仅旁路通知，不替代 `onAction`）。

## 插槽

`trigger`、`item`、`empty`、`loading`、`footer`。

## 状态与变体

`closed`、`open`、`loading`、`empty`、`disabled`；支持子菜单与分组。

## 键盘与可访问性

- 触发器 `aria-haspopup="menu"` + `aria-expanded`。
- 打开后焦点进入第一个菜单项；↑↓ 移动，→ 子菜单，← 返回，Enter/Space 执行，Esc 关闭并归还焦点，字符键 typeahead。
- 菜单项有 `menuitem`/`menuitemcheckbox` 语义；危险项有文本而非只有红色。
- 触屏长按可作为右键的等价物（见 `ContextMenu`）。

## 平台适配

- 移动端长菜单改为 `ActionSheet`；短菜单保留 popover。
- 触控目标 ≥ 44×44。
- 软键盘弹起时避让。

## 组合与相关控件

- 导航菜单 → `Menu`。
- 右键菜单 → `ContextMenu`。
- 工具栏溢出 → `Toolbar.overflow`。
- 行操作 → `Table` 的行操作列。

## 反例与边界

- 不用下拉菜单承载需要长期可见的主操作。
- 不在菜单项里放复杂表单。
- 不依赖 hover 作为唯一触发。

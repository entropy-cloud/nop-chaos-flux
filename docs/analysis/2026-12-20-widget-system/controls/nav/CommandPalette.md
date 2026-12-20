# CommandPalette 命令面板

> NAV-07 · 导航 · 平台 W/M · kind primitive · valueKind scalar · a11y `dialog + combobox + listbox`
> 继承：BaseProps、PopupProps、A11yProps

## 用途

全局命令与快速跳转：搜索页面、执行动作、打开实体、切换设置。它是键盘优先的入口，不是普通下拉选择。

## 值模型

`string`，当前查询词。命令执行通过 `onAction(key, item)` 上报。

## 属性

### 继承

- `PopupProps`：`open`、`onOpenChange`、`dismissOnEsc`、`returnFocus`。

### 专有

| 属性            | 类型                                       | 默认       | 说明               |
| --------------- | ------------------------------------------ | ---------- | ------------------ |
| `items`         | `CommandItem[] \| CommandGroup[]`          | `*`        | 命令或分组。       |
| `query`         | `string`                                   | —          | 受控查询。         |
| `defaultQuery`  | `string`                                   | `''`       | 非受控。           |
| `onQueryChange` | `(query: string) => void`                  | —          | 查询变化。         |
| `onSearch`      | `(query: string) => void`                  | —          | 远程搜索（防抖）。 |
| `onAction`      | `(key: string, item: CommandItem) => void` | —          | 执行命令。         |
| `filter`        | `(query, item) => boolean`                 | 关键词匹配 | 本地过滤。         |
| `maxResults`    | `number`                                   | `50`       | 最大结果数。       |
| `loading`       | `boolean`                                  | `false`    | 搜索中。           |
| `recent`        | `CommandItem[]`                            | `[]`       | 最近使用。         |
| `hotkey`        | `string \| string[]`                       | `'mod+k'`  | 全局快捷键。       |
| `placeholder`   | `string`                                   | i18n       | 输入提示。         |
| `emptyText`     | `ReactNode`                                | i18n       | 空结果。           |
| `virtual`       | `boolean`                                  | 大列表自动 | 虚拟滚动。         |
| `footer`        | `ReactNode`                                | —          | 快捷键提示。       |

```ts
interface CommandItem {
  key: string;
  label: ReactNode;
  icon?: ReactNode;
  shortcut?: string;
  keywords?: string[];
  group?: string;
  disabled?: boolean;
  action?: string;
}
```

## 事件

`onQueryChange`、`onSearch`、`onAction`、`onOpenChange`。

## 插槽

`header`、`item`、`group`、`empty`、`loading`、`footer`。

## 状态与变体

`closed`、`open`、`searching`、`loading`、`empty`、`disabled`。

## 键盘与可访问性

- `dialog` + `combobox` + `listbox`；打开时焦点进入输入框。
- ↑↓ 移动，Enter 执行，Esc 关闭并归还焦点，Tab 不离开对话框（焦点陷阱）。
- 结果数用 `aria-live` 播报；分组有 `group` 语义。
- 快捷键不可用时（移动端）必须有点击入口。

## 平台适配

- 移动端全屏 sheet；输入框自动聚焦但避免键盘遮挡结果。
- 触控目标 ≥ 44×44。

## 组合与相关控件

- 全局搜索 → `GlobalSearch` 模式。
- 页面跳转 → `Menu` / 路由。
- 实体检索 → `EntityPicker`。

## 反例与边界

- 不把命令面板当表单。
- 不在输入时每次按键请求远程；用防抖。
- 不隐藏关闭入口。

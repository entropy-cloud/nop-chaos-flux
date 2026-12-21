# Menu 菜单

> NAV-01 · 导航 · 平台 W/M · kind primitive · valueKind scalar/array · a11y `menu` / `menubar`
> 继承：BaseProps、A11yProps

## 用途

层级导航或选项集合：侧边导航、顶部导航、抽屉菜单、操作分组。它是导航结构，不是内容切换（`Tabs`）或流程步骤（`Steps`）。

## 值模型

`string | string[] | null`：选中的 key。`multiple` 时为数组。空值 `null` 或 `[]`。`openKeys` 是展开状态，不是值。

## 属性

| 属性                   | 类型                                                 | 默认         | 说明             |
| ---------------------- | ---------------------------------------------------- | ------------ | ---------------- |
| `items`                | `MenuItem[]`                                         | `*`          | 菜单结构。       |
| `selectedKeys`         | `string[]`                                           | —            | 受控选中。       |
| `defaultSelectedKeys`  | `string[]`                                           | `[]`         | 非受控。         |
| `onChange`             | `(keys: string[], context) => void`                  | —            | 选中变化。       |
| `openKeys`             | `string[]`                                           | —            | 受控展开。       |
| `defaultOpenKeys`      | `string[]`                                           | `[]`         | 非受控。         |
| `onOpenChange`         | `(keys: string[]) => void`                           | —            | 展开变化。       |
| `mode`                 | `'vertical' \| 'horizontal' \| 'inline' \| 'drawer'` | `'vertical'` | 布局模式。       |
| `multiple`             | `boolean`                                            | `false`      | 多选。           |
| `accordion`            | `boolean`                                            | `false`      | 同级只展开一个。 |
| `triggerSubMenuAction` | `'hover' \| 'click'`                                 | `'click'`    | 子菜单触发。     |
| `collapsed`            | `boolean`                                            | `false`      | 收起为图标。     |
| `onCollapse`           | `(collapsed: boolean) => void`                       | —            | 收起变化。       |
| `inlineIndent`         | `number`                                             | `16`         | 缩进。           |
| `width`                | `number \| string`                                   | `240`        | 宽度（侧栏）。   |
| `theme`                | `'light' \| 'dark'`                                  | `'light'`    | 主题。           |
| `overflowedIndicator`  | `ReactNode`                                          | `…`          | 横向溢出入口。   |

```ts
type MenuItem =
  | {
      type?: 'item';
      key: string;
      label: ReactNode;
      icon?: ReactNode;
      disabled?: boolean;
      danger?: boolean;
      badge?: ReactNode;
      extra?: ReactNode;
    }
  | {
      type: 'submenu';
      key: string;
      label: ReactNode;
      icon?: ReactNode;
      children: MenuItem[];
      disabled?: boolean;
    }
  | { type: 'group'; key: string; label?: ReactNode; children: MenuItem[] }
  | { type: 'divider'; key: string };
```

## 事件

`onChange`、`onOpenChange`、`onItemClick(key, item)`、`onCollapse`。

## 插槽

`item`、`submenuTitle`、`icon`、`extra`、`overflowedIndicator`。

## 状态与变体

`vertical`、`horizontal`、`inline`、`drawer`；`selected`、`open`、`disabled`、`danger`、`collapsed`。

## 键盘与可访问性

- `menu`/`menubar` 语义；roving tabindex。
- ↑↓ 移动，→ 进入子菜单，← 返回，Home/End 首尾，Enter/Space 激活，Esc 关闭子菜单，字符键 typeahead。
- `aria-current="page"` 用于导航项；`aria-expanded` 用于子菜单。
- 横向溢出菜单必须可键盘到达。

## 平台适配

- 移动端 `drawer` 模式：`Overlay` + 菜单；焦点陷阱与归还。
- 触控目标 ≥ 44×44；子菜单改点击展开。
- 横向模式在窄屏自动转抽屉。

## 组合与相关控件

- 内容切换 → `Tabs`。
- 动作菜单 → `DropdownMenu`。
- 底部导航 → `TabBar`。
- 面包屑 → `Breadcrumb`。

## 反例与边界

- 不用菜单承载表单。
- 不把 `openKeys` 当成选中值。
- 不在移动端依赖 hover 展开子菜单。

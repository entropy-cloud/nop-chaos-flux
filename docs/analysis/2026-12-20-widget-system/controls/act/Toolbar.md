# Toolbar 工具栏

> ACT-03 · 操作 · 平台 W/M · kind layout · valueKind none · a11y `toolbar`
> 继承：BaseProps、LayoutProps、A11yProps

## 用途

把一组动作、筛选器、视图切换组织成一行（或一列），并负责溢出、分组与键盘漫游。它是动作的容器，不是动作本身。

## 值模型

无值。动作通过 `onAction(action, item)` 上报。

## 属性

### 继承

- `LayoutProps`：`direction`、`gap`、`align`、`justify`、`wrap`、`responsive`。
- `BaseProps`。

### 专有

| 属性          | 类型                                | 默认           | 说明                                 |
| ------------- | ----------------------------------- | -------------- | ------------------------------------ |
| `items`       | `ToolbarItem[]`                     | `[]`           | 动作、分隔线、自定义节点、分组。     |
| `overflow`    | `'collapse' \| 'scroll' \| 'wrap'`  | `'collapse'`   | 空间不足时的策略。                   |
| `maxVisible`  | `number`                            | 自动           | 折叠前最多显示的动作数。             |
| `orientation` | `'horizontal' \| 'vertical'`        | `'horizontal'` | 主轴方向。                           |
| `size`        | `Size`                              | `'md'`         | 子动作默认尺寸。                     |
| `variant`     | `'default' \| 'ghost' \| 'outline'` | `'default'`    | 外观。                               |
| `sticky`      | `boolean`                           | `false`        | 滚动时吸顶；安全区由容器消费。       |
| `ariaLabel`   | `string`                            | i18n           | 工具栏可访问名；有多个工具栏时必填。 |

`ToolbarItem`：`{ type: 'action'; action: ActionConfig } | { type: 'divider' } | { type: 'group'; key; items: ToolbarItem[] } | { type: 'custom'; render: ReactNode }`。

## 事件

| 事件       | 载荷                                  | 说明           |
| ---------- | ------------------------------------- | -------------- |
| `onAction` | `(action: string, item: ToolbarItem)` | 任一动作触发。 |

## 插槽

`start`、`center`、`end`、`overflow`、`item`。

## 状态与变体

- 溢出菜单使用 `DropdownMenu`；窄屏可切换为横向滚动。
- 分组之间用 `Divider`，不用空白模拟。
- `sticky` 与 `Page` 的头部互斥，避免双层吸顶。

## 键盘与可访问性

- `role="toolbar"`；`aria-orientation`。
- roving tabindex：Tab 进入一次，方向键在动作间移动，Home/End 到首尾。
- 溢出按钮必须是最后可聚焦项，并展开为菜单。
- 图标动作必须有可访问名。

## 平台适配

- Mobile：默认横向滚动；`overflow = 'collapse'` 时保留 2–3 个主操作，其余进 `ActionSheet`。
- 触控目标 ≥ 44×44；工具栏本身不缩小命中区。
- `sticky` 需要消费顶部安全区。

## 组合与相关控件

- 表格工具区 → `Table.toolbar`。
- 页面操作区 → `Page` 的 actions 槽。
- 批量操作条 → `Toolbar` + `Alert` + 选择计数。

## 反例与边界

- 不放表单字段（筛选器用 `SearchForm`）。
- 不在同一工具栏混用过多权重；主操作与次操作要分组。
- 超过 7 个动作必须溢出，不靠缩小字号。

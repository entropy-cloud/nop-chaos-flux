# Tabs 标签页

> LAY-06 · 布局 · 平台 W/M · kind layout · valueKind scalar · a11y `tablist`
> 继承：BaseProps、PlatformProps、A11yProps

## 用途

在同一上下文中切换同级内容：详情分区、设置分组、工作台视图。它不是导航（用 `Menu`），也不是流程进度（用 `Steps`）。

## 值模型

`string`，当前激活的 tab key。空值 `null`（全部收起，可选）。不自动选择第一个，除非 `defaultActiveKey` 显式给出。

## 属性

| 属性               | 类型                                                 | 默认          | 说明                 |
| ------------------ | ---------------------------------------------------- | ------------- | -------------------- |
| `items`            | `TabItem[]`                                          | `*`           | 标签与内容。         |
| `activeKey`        | `string`                                             | —             | 受控激活项。         |
| `defaultActiveKey` | `string`                                             | 第一项        | 非受控。             |
| `onChange`         | `(key: string) => void`                              | —             | 切换。               |
| `type`             | `'line' \| 'card' \| 'segmented' \| 'editable'`      | `'line'`      | 外观。               |
| `position`         | `'top' \| 'bottom' \| 'left' \| 'right'`             | `'top'`       | 标签位置。           |
| `lazy`             | `boolean`                                            | `true`        | 首次激活才渲染。     |
| `keepMounted`      | `boolean`                                            | `false`       | 切换后保留 DOM。     |
| `destroyOnHidden`  | `boolean`                                            | `true`        | 隐藏时销毁。         |
| `animated`         | `boolean \| { inkBar?: boolean; tabPane?: boolean }` | `true`        | 动画；尊重减少动效。 |
| `swipeable`        | `boolean`                                            | 移动端 `true` | 手势切换面板。       |
| `overflow`         | `'more' \| 'scroll' \| 'wrap'`                       | `'more'`      | 标签溢出策略。       |
| `addable`          | `boolean`                                            | `false`       | 可新增。             |
| `closable`         | `boolean`                                            | `false`       | 可关闭。             |
| `onEdit`           | `(key, action: 'add' \| 'remove') => void`           | —             | 增删。               |
| `reorderable`      | `boolean`                                            | `false`       | 可拖拽排序。         |
| `onReorder`        | `(keys: string[]) => void`                           | —             | 排序结果。           |
| `size`             | `'sm' \| 'md' \| 'lg'`                               | `'md'`        | 尺寸。               |
| `sticky`           | `boolean`                                            | `false`       | 吸顶。               |

```ts
interface TabItem {
  key: string;
  label: ReactNode;
  icon?: ReactNode;
  badge?: ReactNode;
  disabled?: boolean;
  closable?: boolean;
  content?: ReactNode;
}
```

## 事件

`onChange`、`onEdit`、`onReorder`、`onTabClick`。

## 插槽

`tab`、`content`、`extra`、`addIcon`、`moreIcon`。

## 状态与变体

`line`、`card`、`segmented`、`editable`；`active`、`hover`、`disabled`、`closable`。移动端标签可横向滚动。

## 键盘与可访问性

- `tablist` + `tab` + `tabpanel`；`aria-selected`、`aria-controls`、`aria-labelledby`。
- ←→ 移动，Home/End 到首尾，Enter/Space 激活（`activation = 'manual'` 时）；默认自动激活。
- 关闭按钮有“关闭 X”的可访问名；关闭后焦点移到相邻标签。
- 面板可用时 `tabindex="0"`，便于读屏进入。

## 平台适配

- 移动端标签横向滚动、吸顶、滑动手势；底部主导航用 `TabBar`，不用 `Tabs`。
- 软键盘弹起时保持激活标签可见。

## 组合与相关控件

- 导航 → `Menu`。
- 步骤 → `Steps`。
- 手风琴 → `Collapsible` 组。
- 底部导航 → `TabBar`。

## 反例与边界

- 不用标签页承载不同业务对象（用路由/菜单）。
- 不在标签内再套同方向标签。
- 不默认渲染全部重型面板；用 `lazy`。

# Sticky 吸顶

> LAY-10 · 布局 · 平台 W/M · kind layout · valueKind none · a11y 无（不改变语义）
> 继承：BaseProps、PlatformProps

## 用途

让子内容在滚动时固定在视口边缘：表头、工具栏、页面标题、移动端导航。它是定位行为，不是导航控件。

## 值模型

无值。

## 属性

| 属性             | 类型                       | 默认         | 说明                                    |
| ---------------- | -------------------------- | ------------ | --------------------------------------- |
| `top`            | `number \| string`         | `0`          | 顶部偏移。                              |
| `bottom`         | `number \| string`         | —            | 底部偏移。                              |
| `left` / `right` | `number \| string`         | —            | 水平偏移。                              |
| `container`      | `Ref`                      | 最近滚动容器 | 边界容器；吸顶只在容器内生效。          |
| `disabled`       | `boolean`                  | `false`      | 关闭。                                  |
| `onChange`       | `(stuck: boolean) => void` | —            | 吸顶状态变化。                          |
| `zIndex`         | `number`                   | 主题层级     | 层级；由 layer stack 分配，避免魔法数。 |
| `safeArea`       | `boolean`                  | `true`       | 移动端消费顶部安全区。                  |
| `offset`         | `number`                   | `0`          | 额外偏移。                              |

## 事件

`onChange(stuck)`。

## 插槽

`default`。

## 状态与变体

`stuck`、`unstuck`、`disabled`。可组合 `Page.stickyHeader`、`Toolbar.sticky`、`Table` 固定表头。

## 键盘与可访问性

- 不改变 DOM 顺序；读屏顺序保持原样。
- 吸顶区域不应遮挡锚点或聚焦元素：给目标设置 `scroll-margin-top`。
- 吸顶内容不能成为键盘陷阱。

## 平台适配

- 移动端消费顶部/底部安全区；软键盘弹起时临时取消吸顶或上移。
- 与 `Navbar`/`TabBar` 共存时明确堆叠顺序，最多两层。

## 组合与相关控件

- 页面头部 → `Page.stickyHeader`。
- 工具栏 → `Toolbar.sticky`。
- 表格表头 → `Table` 内建固定。
- 索引列表 → `IndexList` 模式。

## 反例与边界

- 不同时吸顶三层以上。
- 不用 `position: fixed` 手写替代。
- 不在吸顶区放必须随内容滚走的主操作。

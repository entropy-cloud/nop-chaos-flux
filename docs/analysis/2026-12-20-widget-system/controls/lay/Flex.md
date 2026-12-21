# Flex 弹性布局

> LAY-03 · 布局 · 平台 W/M · kind layout · valueKind none · a11y 无（默认 `div`）
> 继承：BaseProps、LayoutProps

## 用途

一维布局引擎：行/列、换行、对齐、间距、响应式方向。它是最常用的布局原语。

## 值模型

无值。

## 属性

### 继承

- `LayoutProps`：`direction`、`gap`、`align`、`justify`、`wrap`、`padding`、`responsive`。

### 专有

| 属性         | 类型               | 默认    | 说明                          |
| ------------ | ------------------ | ------- | ----------------------------- |
| `inline`     | `boolean`          | `false` | `inline-flex` 而不是 `flex`。 |
| `as`         | `ElementType`      | `'div'` | 语义元素。                    |
| `fullWidth`  | `boolean`          | `false` | 宽度 100%。                   |
| `fullHeight` | `boolean`          | `false` | 高度 100%。                   |
| `inlineGap`  | `number \| string` | `gap`   | 行内间距（与行间距不同）。    |

## 事件

无（除非 `as` 是交互元素）。

## 插槽

`default`。

## 状态与变体

`row`、`column`、`row-reverse`、`column-reverse`、`wrap`、`inline`、`responsive`。

## 键盘与可访问性

- 纯布局元素无语义；不要为了布局设置 `role`。
- DOM 顺序必须是阅读顺序；`row-reverse`/`column-reverse` 只改视觉，不改语义，读屏仍按 DOM。
- 作为导航/工具栏时应改用对应控件。

## 平台适配

- 移动端默认 `column` 的场景要显式设置，不依赖断点魔法。
- 响应式方向只影响布局属性，不影响行为。

## 组合与相关控件

- 二维 → `Grid`。
- 页面 → `Page`。
- 工具栏 → `Toolbar`。
- 卡片内部 → `Card`。

## 反例与边界

- 不用 `Flex` 模拟表格。
- 不用 `order` 打乱阅读顺序。
- 不嵌套五层以上无意义的 `Flex`；用 `Grid` 或 `Space` 语义。

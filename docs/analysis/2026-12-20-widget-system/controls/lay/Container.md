# Container 容器

> LAY-02 · 布局 · 平台 W/M · kind layout · valueKind none · a11y 取决于 `as`
> 继承：BaseProps、LayoutProps、PlatformProps

## 用途

通用块级容器：限制宽度、居中、内边距、背景、水印、安全区。它是布局的“盒子”，不是页面骨架（`Page`）或卡片表面（`Card`）。

## 值模型

无值。

## 属性

### 继承

- `LayoutProps`、`PlatformProps`。

### 专有

| 属性         | 类型                                                           | 默认     | 说明                                                                         |
| ------------ | -------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------- |
| `as`         | `ElementType`                                                  | `'div'`  | 语义元素：`section`、`article`、`aside`、`main`、`nav`、`header`、`footer`。 |
| `maxWidth`   | `number \| string \| 'prose' \| 'content' \| 'wide' \| 'full'` | `'full'` | 最大宽度预设。                                                               |
| `centered`   | `boolean`                                                      | `false`  | 水平居中。                                                                   |
| `padding`    | `number \| string \| Responsive`                               | 主题默认 | 内边距。                                                                     |
| `background` | `'none' \| 'surface' \| 'subtle' \| 'inverse' \| string`       | `'none'` | 背景。                                                                       |
| `watermark`  | `string \| WatermarkConfig`                                    | —        | 水印内容。                                                                   |
| `safeArea`   | `boolean \| ('top' \| 'right' \| 'bottom' \| 'left')[]`        | `false`  | 消费安全区。                                                                 |
| `fullHeight` | `boolean`                                                      | `false`  | 撑满可用高度。                                                               |

## 事件

无（除非 `as` 是交互元素）。

## 插槽

`default`、`watermark`。

## 状态与变体

`plain`、`surface`、`subtle`、`inverse`、`prose`、`centered`。语义由 `as` 决定。

## 键盘与可访问性

- `as` 决定语义；不要给 `div` 强加 `role="main"` 等。
- 水印是装饰，对读屏隐藏；不得影响文本对比度。
- 滚动容器需要可聚焦与标签（见 `ScrollArea`）。

## 平台适配

- `safeArea` 在移动端由容器统一注入，子控件不再手写 `env()`。
- 横竖屏切换保留滚动与表单状态。

## 组合与相关控件

- 页面骨架 → `Page`。
- 卡片 → `Card`。
- 滚动 → `ScrollArea`。
- 分栏 → `Splitter`。

## 反例与边界

- 不用 `Container` 承担路由与标题。
- 不嵌套多层 `maxWidth` 造成双重约束。
- 不把水印当安全措施；它只是威慑与溯源。

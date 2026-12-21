# Card 卡片

> LAY-05 · 布局 · 平台 W/M · kind layout · valueKind none · a11y `article` / `section`
> 继承：BaseProps、LayoutProps

## 用途

把相关内容分组为一个表面：标题、说明、操作、封面、内容、页脚。它是视觉与语义的分组，不是页面。

## 值模型

无值。

## 属性

### 继承

- `LayoutProps`。

### 专有

| 属性               | 类型                                              | 默认        | 说明                           |
| ------------------ | ------------------------------------------------- | ----------- | ------------------------------ |
| `title`            | `ReactNode`                                       | —           | 标题；有标题时产生 heading。   |
| `subtitle`         | `ReactNode`                                       | —           | 副标题。                       |
| `extra`            | `ReactNode`                                       | —           | 右上角操作。                   |
| `cover`            | `ReactNode`                                       | —           | 封面区。                       |
| `actions`          | `ReactNode`                                       | —           | 底部动作区。                   |
| `footer`           | `ReactNode`                                       | —           | 页脚。                         |
| `variant`          | `'default' \| 'outlined' \| 'elevated' \| 'flat'` | `'default'` | 外观。                         |
| `padding`          | `number \| string \| 'none'`                      | 主题默认    | 内边距。                       |
| `size`             | `'sm' \| 'md' \| 'lg'`                            | `'md'`      | 尺寸。                         |
| `collapsible`      | `boolean`                                         | `false`     | 可折叠。                       |
| `defaultCollapsed` | `boolean`                                         | `false`     | 默认折叠。                     |
| `onCollapseChange` | `(collapsed: boolean) => void`                    | —           | 折叠回调。                     |
| `hoverable`        | `boolean`                                         | `false`     | 悬停抬升。                     |
| `selected`         | `boolean`                                         | `false`     | 选中态。                       |
| `loading`          | `boolean`                                         | `false`     | 加载态。                       |
| `onClick`          | `(event) => void`                                 | —           | 整卡点击（卡片变为按钮语义）。 |

## 事件

`onClick`、`onCollapseChange`。

## 插槽

`header`、`title`、`extra`、`cover`、`default`、`actions`、`footer`。

## 状态与变体

`default`、`hoverable`、`selected`、`loading`、`collapsed`、`disabled`。

## 键盘与可访问性

- 有标题时用 `section` + `h2/h3`（层级由 `headingLevel` 决定）；无标题时用 `article` 或普通分组。
- 整卡可点击时必须是 `button` 语义或包含一个主链接；不要 `div onClick`。
- 折叠头是 disclosure 按钮，`aria-expanded`/`aria-controls`。
- 卡片内可聚焦元素不能嵌套在整卡按钮里。

## 平台适配

- 移动端横向卡片可滚动；纵向卡片全宽。
- `hoverable` 在触屏用按下态替代。

## 组合与相关控件

- 页面 → `Page`。
- 可折叠区域 → `Collapsible`。
- 指标 → `Statistic` + `Card`。
- 列表 → `List` 的条目容器。

## 反例与边界

- 不把整页塞进一张卡。
- 不在卡片里再套多层卡片（最多两层）。
- 不用卡片标题替代页面标题层级。

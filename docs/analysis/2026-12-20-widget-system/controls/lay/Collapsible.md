# Collapsible 折叠

> LAY-07 · 布局 · 平台 W/M · kind layout · valueKind scalar（boolean） · a11y `disclosure`
> 继承：BaseProps、A11yProps

## 用途

单一区域的展开/收起：高级选项、帮助、过滤器、详情分区。它是 disclosure 语义，不是手风琴组（多个 `Collapsible` 放在一起即手风琴）。

## 值模型

`boolean`。空值 `false`。

## 属性

| 属性            | 类型                           | 默认       | 说明                 |
| --------------- | ------------------------------ | ---------- | -------------------- |
| `open`          | `boolean`                      | —          | 受控。               |
| `defaultOpen`   | `boolean`                      | `false`    | 非受控。             |
| `onOpenChange`  | `(open: boolean) => void`      | —          | 变化。               |
| `header`        | `ReactNode`                    | `*`        | 触发区内容。         |
| `children`      | `ReactNode`                    | `*`        | 内容。               |
| `trigger`       | `'header' \| 'icon' \| 'none'` | `'header'` | 触发方式。           |
| `iconPosition`  | `'start' \| 'end'`             | `'end'`    | 图标位置。           |
| `disabled`      | `boolean`                      | `false`    | 禁用。               |
| `lazy`          | `boolean`                      | `true`     | 首次展开才渲染。     |
| `unmountOnExit` | `boolean`                      | `false`    | 收起时卸载。         |
| `animated`      | `boolean`                      | `true`     | 动画；尊重减少动效。 |
| `duration`      | `number`                       | `200`      | 动画时长，毫秒。     |
| `headingLevel`  | `1 \| 2 \| 3 \| 4 \| 5 \| 6`   | `3`        | 标题层级。           |
| `bordered`      | `boolean`                      | `false`    | 边框。               |

## 事件

`onOpenChange`、`onExpand`、`onCollapse`。

## 插槽

`header`、`icon`、`default`、`extra`。

## 状态与变体

`closed`、`open`、`disabled`、`bordered`、`animated`。

## 键盘与可访问性

- 触发按钮 `aria-expanded` + `aria-controls`；内容区 `region` + `aria-labelledby`。
- Enter/Space 切换；焦点留在触发按钮。
- 标题用 heading 包裹按钮，保持文档大纲。
- `trigger = 'none'` 时必须由外部 `open` 控制，并提供替代触发。

## 平台适配

- 移动端整行可点，命中区 ≥ 44×44。
- 动画高度使用 `ResizeObserver`，不写死高度。

## 组合与相关控件

- 多个互斥折叠 → `Accordion` 语义（同组 `Collapsible` + `accordion` 模式）。
- 标签切换 → `Tabs`。
- 弹层 → `Overlay`。

## 反例与边界

- 不用折叠承载必须始终可见的错误或主操作。
- 不嵌套三层以上折叠。
- 不在收起时卸载有未保存状态的表单，除非提示。
